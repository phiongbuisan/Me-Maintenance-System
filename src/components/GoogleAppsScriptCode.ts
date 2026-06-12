/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const googleAppsScriptCode = `/**
 * GOOGLE APPS SCRIPT WEB APP - SYSTEM DATABASE INTERFACE
 * ME Maintenance Management System
 * Place this code in your Google Apps Script editor (script.google.com).
 * Deploy it as a "Web App" accessible to "Anyone (even anonymous)".
 */

// Define your target SpreadSheet ID if not the active one
const SPREADSHEET_ID = "YOUR_SPREADSHEET_ID_HERE"; // Fill this, or leave empty to use ActiveSpreadsheet
const GOOGLE_DRIVE_FOLDER_ID = "YOUR_GOOGLE_DRIVE_FOLDER_ID_HERE"; // Destined Root Folder for Assets & Signatures

/**
 * doGet - Fetches Master Data Hierarchy for cache mobilization in Flutter
 * Responds to GET requests.
 */
function doGet(e) {
  try {
    const ss = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
    
    // 1. Fetch Companies & Branches
    const branchSheet = ss.getSheetByName("Companies_Branches");
    let branchesData = [];
    if (branchSheet) {
      const rows = branchSheet.getDataRange().getValues();
      // Assume Column A: Perusahaan, Column B: Cabang
      // Skip Header Rows (row 0)
      let tempMap = {};
      for (let i = 1; i < rows.length; i++) {
        const comp = rows[i][0];
        const branch = rows[i][1];
        if (comp && branch) {
          if (!tempMap[comp]) {
            tempMap[comp] = [];
          }
          if (tempMap[comp].indexOf(branch) === -1) {
            tempMap[comp].push(branch);
          }
        }
      }
      for (const [comp, branches] of Object.entries(tempMap)) {
        branchesData.push({ company: comp, branches: branches });
      }
    } else {
      // Fallback Default data if the sheet wasn't populated yet
      branchesData = getFallbackBranches();
    }

    // 2. Fetch Preregistered Assets
    const assetSheet = ss.getSheetByName("Assets");
    let assetsData = [];
    if (assetSheet) {
      const rows = assetSheet.getDataRange().getValues();
      // Column A: Perusahaan, Column B: Cabang, Column C: Nama Aset
      for (let i = 1; i < rows.length; i++) {
        const comp = rows[i][0];
        const branch = rows[i][1];
        const assetName = rows[i][2];
        if (comp && branch && assetName) {
          assetsData.push({
            company: comp,
            branch: branch,
            asset: assetName
          });
        }
      }
    } else {
      assetsData = getFallbackAssets();
    }

    return ContentService.createTextOutput(JSON.stringify({
      status: "success",
      companies_branches: branchesData,
      assets: assetsData
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * doPost - Appends report payload to 'Maintenance_Tasks' and saves images to Drive folder
 * Responds to POST requests.
 */
function doPost(e) {
  try {
    if (!e.postData || !e.postData.contents) {
      throw new Error("No payload received in postData");
    }
    
    const payload = JSON.parse(e.postData.contents);
    const ss = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
    
    // Get/Create target report table Sheet
    let taskSheet = ss.getSheetByName("Maintenance_Tasks");
    if (!taskSheet) {
      taskSheet = ss.insertSheet("Maintenance_Tasks");
      // Set headers
      taskSheet.appendRow([
        "ID Laporan",
        "Timestamp Device",
        "Timestamp Server",
        "Teknisi (Staff)",
        "Perusahaan (Company)",
        "Cabang (Branch)",
        "Nama Aset (Asset)",
        "Status",
        "Latitude",
        "Longitude",
        "Link Foto Aset (Google Drive)",
        "Link Tanda Tangan (Google Drive)",
        "Catatan Tambahan / Deskripsi"
      ]);
      taskSheet.getRange(1, 1, 1, 13).setFontWeight("bold").setBackground("#cfe2f3");
    }

    // Handle File Storage on Google Drive
    let finalImageUrl = "";
    let finalSignatureUrl = "";
    
    const rootFolder = GOOGLE_DRIVE_FOLDER_ID ? DriveApp.getFolderById(GOOGLE_DRIVE_FOLDER_ID) : DriveApp.getRootFolder();
    
    // Create nested directory dynamically to prevent heavy file cluster: /ME_Maintenance_Uploads/YYYY-MM/Company_Branch/
    const date = new Date();
    const yearMonth = date.getFullYear() + "-" + ("0" + (date.getMonth() + 1)).slice(-2);
    const subFolderLevel1 = getOrCreateFolder(rootFolder, "ME_Maintenance_Uploads");
    const subFolderLevel2 = getOrCreateFolder(subFolderLevel1, yearMonth);
    const cleanBranchDir = (payload.company_name + "_" + payload.branch_name).replace(/[^a-zA-Z0-9_]/g, "_");
    const targetFolder = getOrCreateFolder(subFolderLevel2, cleanBranchDir);

    const filePrefix = payload.staff_name + "_" + Date.now();

    // Decode and save maintenance photo image from Base64
    if (payload.image_base64 && payload.image_base64.length > 50) {
      const imageBytes = Utilities.base64Decode(cleanBase64(payload.image_base64));
      const imageBlob = Utilities.newBlob(imageBytes, "image/jpeg", filePrefix + "_foto_asset.jpg");
      const file = targetFolder.createFile(imageBlob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      finalImageUrl = file.getUrl();
    }

    // Decode and save digital signature from Base64
    if (payload.signature_base64 && payload.signature_base64.length > 50) {
      const sigBytes = Utilities.base64Decode(cleanBase64(payload.signature_base64));
      const sigBlob = Utilities.newBlob(sigBytes, "image/png", filePrefix + "_signature.png");
      const sigFile = targetFolder.createFile(sigBlob);
      sigFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      finalSignatureUrl = sigFile.getUrl();
    }

    // Create custom unique Report ID
    const reportId = "ME-LP-" + Math.floor(100000 + Math.random() * 900000);
    const serverTimestamp = Utilities.formatDate(date, "GMT+7", "yyyy-MM-dd HH:mm:ss");

    // Append standard row record
    taskSheet.appendRow([
      reportId,
      payload.timestamp || serverTimestamp,
      serverTimestamp,
      payload.staff_name,
      payload.company_name,
      payload.branch_name,
      payload.asset_name,
      payload.status || "Completed",
      payload.latitude,
      payload.longitude,
      finalImageUrl,
      finalSignatureUrl,
      payload.notes || ""
    ]);

    return ContentService.createTextOutput(JSON.stringify({
      status: "success",
      message: "Data maintenance berhasil disimpan ke Google Sheets & Drive",
      report_id: reportId,
      drive_photo_url: finalImageUrl,
      drive_signature_url: finalSignatureUrl
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

/** Helper function to navigate/create folders */
function getOrCreateFolder(parentFolder, folderName) {
  const folders = parentFolder.getFoldersByName(folderName);
  if (folders.hasNext()) {
    return folders.next();
  }
  return parentFolder.createFolder(folderName);
}

/** Clean up standard prepends of Base64 (e.g. data:image/jpeg;base64,...) */
function cleanBase64(rawBase64) {
  const parts = rawBase64.split(",");
  return parts.length > 1 ? parts[1] : parts[0];
}

/** Default static lists in case Sheets tab is not set up on Day 1 */
function getFallbackBranches() {
  return [
    { company: "PT Bahana Genta Viktory", branches: ["Bali", "Hasyim Ashari", "HO", "Sentul", "Surabaya", "Yogya"] },
    { company: "PT Bahana Gourmet Indonesia", branches: ["Bali", "Bitung", "Tanah Abang"] },
    { company: "PT Buana Kreasi Semesta", branches: ["Tanah Abang"] },
    { company: "PT Cipta Artha Victory", branches: ["Tanah Abang"] },
    { company: "PT Karsavicta Satya", branches: ["Bitung", "HO", "Sentul", "Surabaya"] },
    { company: "PT Tirta Anugerah Selamanya", branches: ["HO", "Sentul"] },
    { company: "PT UCC Coffee Indonesia", branches: ["HO", "Sentul"] }
  ];
}

function getFallbackAssets() {
  return [
    { company: "PT UCC Coffee Indonesia", branch: "Sentul", asset: "Roasting Machine Loring S35 - Roastery 1" },
    { company: "PT Bahana Genta Viktory", branch: "HO", asset: "Genset Perkins 150kVA - Ruang Genset Barat" }
  ];
}
`;
