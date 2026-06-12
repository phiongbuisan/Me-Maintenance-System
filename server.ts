import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { google } from "googleapis";
import { Readable } from "stream";

// Load environment variables if available
import dotenv from "dotenv";
dotenv.config();

const app = express();
const PORT = 3000;

// Increase payload bounds for Base64 photo & signature attachments
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Path for local reports backup/simulation database
const REPORTS_FILE = path.join(process.cwd(), "reports_backup.json");

// Helper to ensure reports file exists and has valid JSON
function readLocalReports(): any[] {
  try {
    if (fs.existsSync(REPORTS_FILE)) {
      const data = fs.readFileSync(REPORTS_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (e) {
    console.error("Failed to read local reports backup file:", e);
  }
  return [];
}

function writeLocalReports(reports: any[]) {
  try {
    fs.writeFileSync(REPORTS_FILE, JSON.stringify(reports, null, 2), "utf-8");
  } catch (e) {
    console.error("Failed to write local reports backup file:", e);
  }
}

// Lazy initialization model for Google Sheets & Drive
let googleClients: {
  sheets: any;
  drive: any;
  initialized: boolean;
  spreadsheetId: string | null;
  driveFolderId: string | null;
  error?: string;
} | null = null;

function getGoogleClients() {
  if (googleClients) return googleClients;

  let email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "";
  let privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || "";
  const spreadsheetId = process.env.GOOGLE_SPREADSHEET_ID || "";
  const driveFolderId = process.env.GOOGLE_DRIVE_FOLDER_ID || "";

  // Auto-detect and parse in case the user pasted the entire Google service account JSON into either env variable
  const parseJsonConfig = (val: string) => {
    try {
      const trimmed = val.trim();
      if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
        return JSON.parse(trimmed);
      }
    } catch (e) {
      // not JSON
    }
    return null;
  };

  const emailJson = parseJsonConfig(email);
  const keyJson = parseJsonConfig(privateKey);
  const credentialsJson = emailJson || keyJson;

  if (credentialsJson) {
    if (credentialsJson.client_email) {
      email = credentialsJson.client_email;
    }
    if (credentialsJson.private_key) {
      privateKey = credentialsJson.private_key;
    }
  }

  if (!email || !privateKey || !spreadsheetId) {
    googleClients = {
      sheets: null,
      drive: null,
      initialized: false,
      spreadsheetId: spreadsheetId || null,
      driveFolderId: driveFolderId || null,
      error: "Google Service Account credentials or Spreadsheet ID not fully standard in environment."
    };
    return googleClients;
  }

  try {
    // Clean up surrounding quotes if the user pasted the private key with literal quotes
    let cleanKey = privateKey.trim();
    if (cleanKey.startsWith('"') && cleanKey.endsWith('"')) {
      cleanKey = cleanKey.slice(1, -1).trim();
    } else if (cleanKey.startsWith("'") && cleanKey.endsWith("'")) {
      cleanKey = cleanKey.slice(1, -1).trim();
    }

    // Process private key newlines correctly
    cleanKey = cleanKey.replace(/\\n/g, "\n");
    cleanKey = cleanKey.replace(/\\r/g, "\r");

    // Standardize PEM format: Node's OpenSSL decoder requires newlines to be correctly structured.
    // If it's a flat single-line key or contains messed-up spacing, reconstruct properly.
    const header = "-----BEGIN PRIVATE KEY-----";
    const footer = "-----END PRIVATE KEY-----";
    
    if (cleanKey.includes(header) && cleanKey.includes(footer)) {
      let body = cleanKey.replace(header, "").replace(footer, "").trim();
      // Remove any whitespace, newlines, carriage returns or formatting
      body = body.replace(/\s+/g, "");
      
      // Chunk body into standard 64-character lines
      const chunks = [];
      for (let i = 0; i < body.length; i += 64) {
        chunks.push(body.substring(i, i + 64));
      }
      cleanKey = `${header}\n${chunks.join("\n")}\n${footer}\n`;
    }
    
    const auth = new google.auth.JWT({
      email: email,
      key: cleanKey,
      scopes: [
        "https://www.googleapis.com/auth/spreadsheets",
        "https://www.googleapis.com/auth/drive"
      ]
    });

    const sheets = google.sheets({ version: "v4", auth });
    const drive = google.drive({ version: "v3", auth });

    googleClients = {
      sheets,
      drive,
      initialized: true,
      spreadsheetId,
      driveFolderId: driveFolderId || null
    };
    console.log("Successfully connected to Google Workspace Sheets & Drive Backend API");
    return googleClients;
  } catch (err: any) {
    console.error("Google APIs authorization failure:", err);
    googleClients = {
      sheets: null,
      drive: null,
      initialized: false,
      spreadsheetId: spreadsheetId || null,
      driveFolderId: driveFolderId || null,
      error: `Failed to initialize authorization JWT: ${err.message}`
    };
    return googleClients;
  }
}

// Convert Buffer to Stream for Google Drive Uploads
function bufferToStream(buffer: Buffer) {
  const stream = new Readable();
  stream.push(buffer);
  stream.push(null);
  return stream;
}

// Helper to upload base64 images to Google Drive
async function uploadBase64ToDrive(driveClient: any, base64Content: string, filename: string, mimeType: string, parentFolderId: string | null) {
  try {
    const rawBase64 = base64Content.split(",")[1] || base64Content;
    const buffer = Buffer.from(rawBase64, "base64");
    
    const fileMetadata: any = {
      name: filename
    };
    
    if (parentFolderId) {
      fileMetadata.parents = [parentFolderId];
    }
    
    const media = {
      mimeType: mimeType,
      body: bufferToStream(buffer)
    };
    
    const response = await driveClient.files.create({
      requestBody: fileMetadata,
      media: media,
      fields: "id, name, webViewLink, webContentLink"
    });

    const fileId = response.data.id;
    
    // Set file permission to readable by anyone with the absolute link
    try {
      await driveClient.permissions.create({
        fileId: fileId,
        requestBody: {
          role: "reader",
          type: "anyone"
        }
      });
    } catch (permErr) {
      console.warn("Failed to set public view permissions, continuing anyway.", permErr);
    }

    return response.data.webViewLink || `https://drive.google.com/file/d/${fileId}/view`;
  } catch (err: any) {
    console.error(`Google Drive upload error for ${filename}:`, err);
    throw new Error(`Google Drive fail: ${err.message}`);
  }
}

// API ROUTE 1: Server and Credentials Integrity Checks
app.get("/api/status", (req, res) => {
  const clients = getGoogleClients();
  const totalLocalBackup = readLocalReports().length;
  
  res.json({
    status: "online",
    localBackupCount: totalLocalBackup,
    googleIntegration: {
      initialized: clients.initialized,
      error: clients.error || null,
      spreadsheetId: clients.spreadsheetId ? `${clients.spreadsheetId.slice(0, 5)}...${clients.spreadsheetId.slice(-5)}` : null,
      driveFolderConfigured: !!clients.driveFolderId,
      usingAppsScriptFallbackProxy: !!(process.env.APPS_SCRIPT_URL_SECRET)
    }
  });
});

// API ROUTE 2: Fetch Active Maintenance Tasks List
app.get("/api/reports", (req, res) => {
  const clients = getGoogleClients();
  const localReports = readLocalReports();
  
  if (clients.initialized && clients.sheets && clients.spreadsheetId) {
    // Attempt to pull live reports from Google Spreadsheet first
    clients.sheets.spreadsheets.values.get({
      spreadsheetId: clients.spreadsheetId,
      range: "Maintenance_Tasks!A2:M"
    }, (err: any, response: any) => {
      if (err) {
        console.warn("Could not read Tasks sheet tab, falling back to local list:", err.message);
        return res.json({ source: "local_cache", reports: localReports });
      }
      
      const rows = response.data.values;
      if (!rows || rows.length === 0) {
        return res.json({ source: "google_sheets_empty", reports: localReports });
      }
      
      const liveReports = rows.map((row: any, idx: number) => ({
        id: row[0] || `REQ-${idx}`,
        timestamp: row[1] || "",
        staffName: row[3] || "Teknisi",
        companyName: row[4] || "",
        branchName: row[5] || "",
        assetName: row[6] || "",
        status: row[7] || "Completed",
        latitude: parseFloat(row[8]) || 0,
        longitude: parseFloat(row[9]) || 0,
        imageBase64: row[10] || "IMAGE_LINK", // represents link if written as link
        signatureBase64: row[11] || "SIGNATURE_LINK",
        notes: row[12] || "",
        syncedAt: row[2] || ""
      }));
      
      return res.json({ source: "google_sheets", reports: [...liveReports, ...localReports.filter(lr => !liveReports.find(live => live.id === lr.id))] });
    });
  } else {
    // No Service Account configured, return local JSON backup list
    return res.json({ source: "local_cache", reports: localReports });
  }
});

// API ROUTE 3: Retrieve Hierarchy Data (Companies, Branches & Registered Assets)
app.get("/api/data", (req, res) => {
  const clients = getGoogleClients();
  
  // Default Static Fallback Data
  const fallbackBranches = [
    { company: "PT Bahana Genta Viktory", branches: ["Bali", "Hasyim Ashari", "HO", "Sentul", "Surabaya", "Yogya"] },
    { company: "PT Bahana Gourmet Indonesia", branches: ["Bali", "Bitung", "Tanah Abang"] },
    { company: "PT Buana Kreasi Semesta", branches: ["Tanah Abang"] },
    { company: "PT Cipta Artha Victory", branches: ["Tanah Abang"] },
    { company: "PT Karsavicta Satya", branches: ["Bitung", "HO", "Sentul", "Surabaya"] },
    { company: "PT Tirta Anugerah Selamanya", branches: ["HO", "Sentul"] },
    { company: "PT UCC Coffee Indonesia", branches: ["HO", "Sentul"] }
  ];

  const fallbackAssets = [
    { company: "PT UCC Coffee Indonesia", branch: "Sentul", asset: "Roasting Machine Loring S35 - Roastery 1" },
    { company: "PT Bahana Genta Viktory", branch: "HO", asset: "Genset Perkins 150kVA - Ruang Genset Barat" }
  ];

  if (clients.initialized && clients.sheets && clients.spreadsheetId) {
    // Attempt parallel retrieval from Google Sheets
    Promise.all([
      clients.sheets.spreadsheets.values.get({ spreadsheetId: clients.spreadsheetId, range: "Companies_Branches!A2:B" }).catch(() => null),
      clients.sheets.spreadsheets.values.get({ spreadsheetId: clients.spreadsheetId, range: "Assets!A2:C" }).catch(() => null)
    ]).then(([branchesRes, assetsRes]) => {
      let companiesBranches = fallbackBranches;
      let assets = fallbackAssets;

      if (branchesRes && branchesRes.data.values) {
        const tempMap: { [key: string]: string[] } = {};
        branchesRes.data.values.forEach((row: any) => {
          const comp = row[0];
          const branch = row[1];
          if (comp && branch) {
            if (!tempMap[comp]) tempMap[comp] = [];
            if (!tempMap[comp].includes(branch)) tempMap[comp].push(branch);
          }
        });
        companiesBranches = Object.entries(tempMap).map(([company, branches]) => ({ company, branches }));
      }

      if (assetsRes && assetsRes.data.values) {
        assets = assetsRes.data.values.map((row: any) => ({
          company: row[0] || "",
          branch: row[1] || "",
          asset: row[2] || ""
        })).filter((item: any) => item.company && item.branch && item.asset);
      }

      res.json({
        companies_branches: companiesBranches,
        assets: assets
      });
    }).catch(err => {
      console.warn("Sheets reading process exception, throwing fallbacks:", err);
      res.json({ companies_branches: fallbackBranches, assets: fallbackAssets });
    });
  } else {
    // Return standard fallback configuration templates directly
    res.json({
      companies_branches: fallbackBranches,
      assets: fallbackAssets
    });
  }
});

// API ROUTE 4: POST Submit Report (Integrate Google Sheets & Drive)
app.post("/api/reports", async (req, res) => {
  const payload = req.body;
  const clients = getGoogleClients();
  const date = new Date();
  const serverTime = date.toISOString().replace("T", " ").slice(0, 19);
  
  // Create Report Entry Object
  const reportId = "ME-LP-" + Math.floor(100000 + Math.random() * 900000);
  const newReport = {
    id: reportId,
    timestamp: payload.timestamp || serverTime,
    staffName: payload.staff_name || "Teknisi",
    companyName: payload.company_name || "",
    branchName: payload.branch_name || "",
    assetName: payload.asset_name || "",
    status: payload.status || "Completed",
    latitude: payload.latitude || 0,
    longitude: payload.longitude || 0,
    imageBase64: payload.image_base64 ? "[Saved to Google Drive]" : "",
    signatureBase64: payload.signature_base64 ? "[Saved to Google Drive]" : "",
    notes: payload.notes || "",
    syncedAt: serverTime
  };

  // Safe recovery point: write copy to local backup JSON always
  const currentLocalList = readLocalReports();
  // Store full base64 locally in local database representation so they are recoverable!
  const localReportWithAttachments = { ...newReport, imageBase64: payload.image_base64 || "", signatureBase64: payload.signature_base64 || "" };
  writeLocalReports([localReportWithAttachments, ...currentLocalList]);

  // Proceed with direct Google API writing if initialized
  if (clients.initialized && clients.sheets && clients.drive && clients.spreadsheetId) {
    try {
      let imageUrl = "";
      let signatureUrl = "";
      const rootFolderId = clients.driveFolderId;
      
      const filePrefix = `${newReport.staffName}_${Date.now()}`;

      // Upload Asset Maintenance Photo
      if (payload.image_base64 && payload.image_base64.length > 50) {
        imageUrl = await uploadBase64ToDrive(clients.drive, payload.image_base64, `${filePrefix}_foto_asset.jpg`, "image/jpeg", rootFolderId);
      }

      // Upload Mechanic Electronic Signature Card
      if (payload.signature_base64 && payload.signature_base64.length > 50) {
        signatureUrl = await uploadBase64ToDrive(clients.drive, payload.signature_base64, `${filePrefix}_signature.png`, "image/png", rootFolderId);
      }

      // Update Report row paths
      newReport.imageBase64 = imageUrl;
      newReport.signatureBase64 = signatureUrl;

      // Append row directly into Google Sheets 'Maintenance_Tasks'
      // 13 columns match standard apps script headers
      const rowData = [
        newReport.id,
        newReport.timestamp,
        newReport.syncedAt,
        newReport.staffName,
        newReport.companyName,
        newReport.branchName,
        newReport.assetName,
        newReport.status,
        newReport.latitude,
        newReport.longitude,
        imageUrl,
        signatureUrl,
        newReport.notes
      ];

      await clients.sheets.spreadsheets.values.append({
        spreadsheetId: clients.spreadsheetId,
        range: "Maintenance_Tasks!A:M",
        valueInputOption: "RAW",
        requestBody: {
          values: [rowData]
        }
      });

      return res.json({
        status: "success",
        report_id: reportId,
        message: "Data maintenance berhasil disimpan langsung ke Google Sheets & Drive (Via Node.js Service Account Client)!",
        drive_photo_url: imageUrl,
        drive_signature_url: signatureUrl
      });

    } catch (apiErr: any) {
      console.error("Direct Google API execution stalled. Using locally backed status.", apiErr);
      return res.json({
        status: "warning",
        report_id: reportId,
        message: `Tersimpan secara lokal (Google API Error: ${apiErr.message}). Silakan hubungi admin.`
      });
    }
  }

  // Fallback 2: Check standard HTTP Google Apps Script Proxy option in secrets
  const fallbackUrl = process.env.APPS_SCRIPT_URL_SECRET || payload.appsScriptUrl;
  if (fallbackUrl && fallbackUrl.startsWith("http")) {
    try {
      const response = await fetch(fallbackUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      
      const resText = await response.text();
      let appsScriptResult;
      try {
        appsScriptResult = JSON.parse(resText);
      } catch (pe) {
        appsScriptResult = { status: "success" };
      }

      return res.json({
        status: "success",
        report_id: appsScriptResult.report_id || reportId,
        message: "Proxy OK: Terkirim aman ke Google Apps Script backend!",
        drive_photo_url: appsScriptResult.drive_photo_url || "",
        drive_signature_url: appsScriptResult.drive_signature_url || ""
      });
    } catch (proxyErr: any) {
      console.error("Secure Apps Script Backend Proxy error:", proxyErr.message);
    }
  }

  // Fallback 3: Return simulated local response (excellent offline resilience backup state)
  return res.json({
    status: "success",
    report_id: reportId,
    message: "Report disimpan aman ke database server Node.js lokal (reports_backup.json), Google Service Account belum dikonfigurasi."
  });
});

// Configure Vite or Serve SPA elements
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    // Mount Vite Dev Server for Hot Reloadings representation
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    // Production Assets routing
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`NodeJS Fullstack server running on http://localhost:${PORT}`);
  });
}

startServer();
