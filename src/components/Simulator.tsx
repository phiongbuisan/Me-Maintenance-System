/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Wifi, 
  WifiOff, 
  Camera, 
  MapPin, 
  PenTool, 
  RefreshCcw, 
  CheckCircle, 
  AlertTriangle, 
  Trash2, 
  Plus, 
  User, 
  Signal, 
  Info,
  Layers,
  Database,
  Check
} from 'lucide-react';
import { companiesBranches, defaultAssets, genericAssets } from '../data/hierarchy';
import { MaintenanceTask, WebAppSettings } from '../types';

interface SimulatorProps {
  settings: WebAppSettings;
  onSettingsChange: (s: WebAppSettings) => void;
  onTaskAdded: (task: MaintenanceTask) => void;
  queuedTasksCount: number;
  triggerSync: () => Promise<number>;
}

export default function Simulator({ 
  settings, 
  onSettingsChange, 
  onTaskAdded, 
  queuedTasksCount, 
  triggerSync 
}: SimulatorProps) {
  
  // Technician State Login
  const staffMembers = ['Danang', 'Triyono', 'Rayana'];
  const [selectedStaff, setSelectedStaff] = useState<string>('Danang');

  // Form States
  const [selectedCompany, setSelectedCompany] = useState<string>('');
  const [selectedBranch, setSelectedBranch] = useState<string>('');
  const [branchOptions, setBranchOptions] = useState<string[]>([]);
  
  const [assetSearch, setAssetSearch] = useState<string>('');
  const [assetOptions, setAssetOptions] = useState<string[]>([]);
  const [showAssetSuggestions, setShowAssetSuggestions] = useState<boolean>(false);
  const [isManualAsset, setIsManualAsset] = useState<boolean>(false);

  const [latitude, setLatitude] = useState<number>(-6.1824);
  const [longitude, setLongitude] = useState<number>(106.8291);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [gpsSource, setGpsSource] = useState<'GPS Satelit' | 'Pancar Basement (Fallback)'>('Pancar Basement (Fallback)');

  const [notes, setNotes] = useState<string>('');
  
  // Photo & Canvas State
  const [rawPhoto, setRawPhoto] = useState<string | null>(null);
  const [watermarkedPhoto, setWatermarkedPhoto] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const watermarkCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Digital Signature Pad Canvas State
  const signatureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [hasSignature, setHasSignature] = useState<boolean>(false);

  // UI States
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'warning' | 'error' | null;
    text: string;
  }>({ type: null, text: '' });
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Dynamic Google Sheets integrated lists
  const [dbCompaniesBranches, setDbCompaniesBranches] = useState(companiesBranches);
  const [dbDefaultAssets, setDbDefaultAssets] = useState(defaultAssets);
  const [backendStatus, setBackendStatus] = useState<any>(null);

  // Load lists & credentials configuration status from Express API
  useEffect(() => {
    fetch('/api/status')
      .then(res => res.json())
      .then(data => setBackendStatus(data))
      .catch(e => console.warn("Could not retrieve backend status indicators:", e));

    fetch('/api/data')
      .then(res => res.json())
      .then(data => {
        if (data.companies_branches && data.companies_branches.length > 0) {
          setDbCompaniesBranches(data.companies_branches);
        }
        if (data.assets && data.assets.length > 0) {
          setDbDefaultAssets(data.assets);
        }
      })
      .catch(err => {
        console.warn("Failed to fetch Google Sheets database master data, using fallback lists:", err);
      });
  }, []);

  // Template Photos for fallback quick-injection
  const mockPhotoTemplates = [
    { name: 'Genset Cummins', url: 'https://images.unsplash.com/photo-1590483734724-388610441112?w=400&auto=format&fit=crop' },
    { name: 'Chiller Coldroom', url: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=400&auto=format&fit=crop' },
    { name: 'Coffee Roaster', url: 'https://images.unsplash.com/photo-1511537190424-bbbab87ac5eb?w=400&auto=format&fit=crop' },
    { name: 'Main Distribution Panel', url: 'https://images.unsplash.com/photo-1558346490-a72e53ae2d4f?w=400&auto=format&fit=crop' }
  ];

  // 1. Update Branch Dropdown when Company changes
  useEffect(() => {
    if (selectedCompany) {
      const match = dbCompaniesBranches.find(item => item.company === selectedCompany);
      if (match) {
        setBranchOptions(match.branches);
      } else {
        setBranchOptions([]);
      }
      setSelectedBranch('');
      setAssetSearch('');
      setAssetOptions([]);
    } else {
      setBranchOptions([]);
      setSelectedBranch('');
      setAssetSearch('');
    }
  }, [selectedCompany, dbCompaniesBranches]);

  // 2. Update recommended assets when Company + Branch changed
  useEffect(() => {
    if (selectedCompany && selectedBranch) {
      const matched = dbDefaultAssets.filter(
        item => item.company === selectedCompany && item.branch === selectedBranch
      );
      
      let items: string[] = [];
      if (matched.length > 0) {
        items = [...matched[0].assets];
      }
      // Merge with some generic assets recommendations
      items = [...items, ...genericAssets];
      setAssetOptions(items);
    } else {
      setAssetOptions([]);
    }
    setAssetSearch('');
  }, [selectedCompany, selectedBranch, dbDefaultAssets]);

  // Handle GPS location query
  const getCoordinates = () => {
    setIsLocating(true);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLatitude(parseFloat(position.coords.latitude.toFixed(6)));
          setLongitude(parseFloat(position.coords.longitude.toFixed(6)));
          setGpsSource('GPS Satelit');
          setIsLocating(false);
          triggerSnackbar('success', 'Koordinat GPS berhasil disinkronkan dari satelit perangkat!');
        },
        (error) => {
          console.log('GPS lookup failed, using basement fallback mode', error);
          // Standard Basement Fallback
          setLatitude(-6.589412);
          setLongitude(106.883705);
          setGpsSource('Pancar Basement (Fallback)');
          setIsLocating(false);
          triggerSnackbar('warning', 'Akses satelit terblockir (Simulasi Basement/No Sinyal). Menggunakan pemancar darurat!');
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    } else {
      setIsLocating(false);
      triggerSnackbar('error', 'Browser tidak mendukung GPS Geolocation.');
    }
  };

  // Quick preset simulation for basement
  const forceBasementCoordinates = () => {
    setLatitude(-6.208821);
    setLongitude(106.845610);
    setGpsSource('Pancar Basement (Fallback)');
    triggerSnackbar('warning', 'Peringatan: Simulasi Ruang Genset Basement Aktif. Sinyal GPS 0% - Menggunakan Pemancar Lokal.');
  };

  // Helper flash alerts
  const triggerSnackbar = (type: 'success' | 'warning' | 'error', text: string) => {
    setStatusMessage({ type, text });
    setTimeout(() => {
      setStatusMessage(prev => prev.text === text ? { type: null, text: '' } : prev);
    }, 4500);
  };

  // -------------------------------------------------------------
  // Camera WebRTC System
  // -------------------------------------------------------------
  const launchCamera = async () => {
    setCameraActive(true);
    setRawPhoto(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: 640, height: 480 },
        audio: false
      });
      setCameraStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (e) {
      console.warn("Could not start webcam stream. Using templates or file upload instead.", e);
      triggerSnackbar('warning', 'Gagal memanggil webcam fisik (Iframe sandboxed/Blockir). Gunakan Foto Template Cepetan di bawah!');
    }
  };

  const capturePhoto = () => {
    if (videoRef.current && cameraActive && cameraStream) {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, 640, 480);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        setRawPhoto(dataUrl);
        applyWatermark(dataUrl);
        stopCamera();
      }
    }
  };

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
    setCameraActive(false);
  };

  const handleTemplatePhotoSelect = async (imgUrl: string) => {
    stopCamera();
    try {
      // In a real application, direct loading works.
      // We will fetch and build canvas or draw mock representation of watermark.
      setRawPhoto(imgUrl);
      applyWatermark(imgUrl);
      triggerSnackbar('success', 'Foto template berhasil di-inject ke canvas pelaporan!');
    } catch (e) {
      console.error(e);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          const resultStr = event.target.result as string;
          setRawPhoto(resultStr);
          applyWatermark(resultStr);
          triggerSnackbar('success', 'Foto berhasil diunggah dari galeri perangkat!');
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Watermark overlay engine built right on canvas
  const applyWatermark = (imageUrl: string) => {
    const canvas = watermarkCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = imageUrl;
    
    img.onload = () => {
      // Configure Canvas Dimensions
      canvas.width = 640;
      canvas.height = 480;
      
      // Draw standard original image
      ctx.drawImage(img, 0, 0, 640, 480);

      // Gradient overlay banner on the bottom right for pristine readability
      const gradientHeight = 90;
      const gradient = ctx.createLinearGradient(0, canvas.height - gradientHeight, 0, canvas.height);
      gradient.addColorStop(0, 'rgba(15, 23, 42, 0)');
      gradient.addColorStop(1, 'rgba(15, 23, 42, 0.85)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, canvas.height - gradientHeight, canvas.width, gradientHeight);

      // Watermark Text Configuration
      ctx.font = 'bold 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      
      const stampText = `TIMESTAMP: ${new Date().toISOString().replace('T', ' ').slice(0, 19)} WIB (LIVE)`;
      const metaText = `COMPANY  : ${selectedCompany || 'PT BAHANA GENTA VIKTORY'} (${selectedBranch || 'HO'})`;
      const assetLabel = `ASSET    : ${assetSearch || 'Genset Perkins 150kVA'}`;
      const gpsLabel = `COORDS   : LAT: ${latitude}, LNG: ${longitude} (${gpsSource})`;

      // Draw background text blocks for heavy visibility
      ctx.shadowColor = 'black';
      ctx.shadowBlur = 4;
      ctx.fillStyle = '#10b981'; // EmeraldGreen Watermark text color
      ctx.fillText('ME MAINTENANCE ORIGINAL SYSTEM - CAPTURE VERIFIED', 20, canvas.height - 70);
      
      ctx.fillStyle = '#ffffff';
      ctx.fillText(stampText, 20, canvas.height - 52);
      ctx.fillText(metaText, 20, canvas.height - 37);
      ctx.fillText(assetLabel, 20, canvas.height - 22);
      ctx.fillText(gpsLabel, 20, canvas.height - 7);
      
      // Reset Shadow
      ctx.shadowBlur = 0;

      // Extract to final compressed Base64 string for sheets payload mapping
      const finalBase64 = canvas.toDataURL('image/jpeg', 0.82);
      setWatermarkedPhoto(finalBase64);
    };

    // If source loading fails (e.g. cross origin unsplash), generate an offscreen colored canvas box
    img.onerror = () => {
      canvas.width = 640;
      canvas.height = 480;
      ctx.fillStyle = '#334155'; // slate
      ctx.fillRect(0, 0, 640, 480);
      
      // Paint mock motor vector inside
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(320, 200, 70, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#475569';
      ctx.fill();

      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 14px "JetBrains Mono"';
      ctx.fillText('[SIMULATED MAINTENANCE LIVE ATTACHMENT]', 170, 200);

      // Text Layer
      ctx.font = 'bold 12px "JetBrains Mono"';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`TIMESTAMP : ${new Date().toISOString().slice(0, 19)} WIB`, 20, 400);
      ctx.fillText(`COMPANY   : ${selectedCompany || 'PT Bahana Genta Viktory'} (${selectedBranch || 'HO'})`, 20, 417);
      ctx.fillText(`ASSET     : ${assetSearch || 'Chiller Unit'}`, 20, 434);
      ctx.fillText(`COORDS    : LAT: ${latitude}, LNG: ${longitude} (${gpsSource})`, 20, 451);

      const finalBase64 = canvas.toDataURL('image/jpeg', 0.8);
      setWatermarkedPhoto(finalBase64);
    };
  };

  // Re-run watermark updating if latitude/longitude adjusts after a photo was already selected
  useEffect(() => {
    if (rawPhoto) {
      applyWatermark(rawPhoto);
    }
  }, [latitude, longitude, selectedCompany, selectedBranch, assetSearch]);

  // -------------------------------------------------------------
  // Digital Canvas Drawing Mouse/Touch Controls
  // -------------------------------------------------------------
  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.strokeStyle = '#F27D26'; // Brand orange pen
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const rect = canvas.getBoundingClientRect();
    let clientX = 0;
    let clientY = 0;

    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    ctx.beginPath();
    ctx.moveTo(clientX - rect.left, clientY - rect.top);
    setIsDrawing(true);
    setHasSignature(true);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    let clientX = 0;
    let clientY = 0;

    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
      // Prevent screen scrolling when drawing signatures on mobilish layout
      e.preventDefault();
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    ctx.lineTo(clientX - rect.left, clientY - rect.top);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearSignature = () => {
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  // Extract signature pad base64
  const getSignatureDataUrl = (): string => {
    const canvas = signatureCanvasRef.current;
    if (!canvas || !hasSignature) return '';
    return canvas.toDataURL('image/png');
  };

  // -------------------------------------------------------------
  // Form Submission & Offline Store Routing
  // -------------------------------------------------------------
  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedCompany) {
      triggerSnackbar('error', 'Silakan pilih Perusahaan terlebih dahulu.');
      return;
    }
    if (!selectedBranch) {
      triggerSnackbar('error', 'Silakan hubungi/pilih Cabang!');
      return;
    }
    if (!assetSearch.trim()) {
      triggerSnackbar('error', 'Silakan cari atau masukkan Nama Aset.');
      return;
    }
    if (!watermarkedPhoto) {
      triggerSnackbar('error', 'Bukti foto pemeliharaan ber-watermark wajib disertakan!');
      return;
    }
    if (!hasSignature) {
      triggerSnackbar('error', 'Tanda tangan digital (staff) diperlukan milik teknisi!');
      return;
    }

    setIsSubmitting(true);
    
    const signatureBase64 = getSignatureDataUrl();
    const currentTimestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);

    const payload: MaintenanceTask = {
      id: "MT-" + Math.floor(1000 + Math.random() * 9000), // temp ID
      timestamp: currentTimestamp,
      staffName: selectedStaff,
      companyName: selectedCompany,
      branchName: selectedBranch,
      assetName: assetSearch.trim(),
      status: 'Completed',
      latitude: latitude,
      longitude: longitude,
      imageBase64: watermarkedPhoto,
      signatureBase64: signatureBase64,
      notes: notes.trim(),
      isOfflineQueued: false
    };

    // Simulated latency
    await new Promise(resolve => setTimeout(resolve, 1500));

    // ROUTE TO: OFFLINE LOCAL QUEUE vs ACTUAL HTTP POST (DEPENDS ON CONNECTIVITY TOGGLE)
    if (settings.isSimulatedOffline) {
      // PROTEKSI OFFLINE-FIRST TRIGGERED!
      // Add immediately to local storage simulation
      payload.isOfflineQueued = true;
      payload.id = `LOCAL-Q-${Date.now()}`;
      
      onTaskAdded(payload);
      
      triggerSnackbar('warning', 'Sinyal Hilang! Laporan aman tertampung di Antrean Offline (Durable local queue).');
      resetReportingForm();
    } else {
      // ONLINE DIRECT SUBMISSION FLOW
      // Directly hit our NodeJS Express fullstack backend at /api/reports!
      try {
        const bodyPayload = {
          timestamp: payload.timestamp,
          staff_name: payload.staffName,
          company_name: payload.companyName,
          branch_name: payload.branchName,
          asset_name: payload.assetName,
          status: payload.status,
          latitude: payload.latitude,
          longitude: payload.longitude,
          image_base64: payload.imageBase64,
          signature_base64: payload.signatureBase64,
          notes: payload.notes,
          appsScriptUrl: settings.appsScriptUrl // Passed for server-side proxy fallback
        };

        const response = await fetch('/api/reports', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(bodyPayload)
        });

        const jsonResult = await response.json();

        if (response.ok && (jsonResult.status === 'success' || jsonResult.status === 'warning' || jsonResult.report_id)) {
          payload.isOfflineQueued = false;
          payload.syncedAt = currentTimestamp;
          payload.id = jsonResult.report_id || `REQ-${Math.floor(Math.random() * 90000)}`;
          onTaskAdded(payload);
          
          if (jsonResult.status === 'warning') {
            triggerSnackbar('warning', `Tersimpan secara lokal: ${jsonResult.message}`);
          } else {
            triggerSnackbar('success', `Berhasil! Laporan terunggah melalui server Node.js ke Google Sheets: ID ${payload.id}`);
          }
          resetReportingForm();
        } else {
          throw new Error(jsonResult.message || `Server HTTP Error ${response.status}`);
        }
      } catch (error: any) {
        console.error("Express backend actual post failed, defaulting to queue buffer", error);
        // Fallback to offline queue cache in case NodeJS is shut down or network fails! Extremely resilient.
        payload.isOfflineQueued = true;
        payload.id = `LOCAL-Q-${Date.now()}`;
        onTaskAdded(payload);
        triggerSnackbar('warning', `Koneksi gagal ke server (${error.message || 'Server Offline'}). Laporan diamankan di Antrean Offline!`);
        resetReportingForm();
      }
    }
    
    setIsSubmitting(false);
  };

  const resetReportingForm = () => {
    setAssetSearch('');
    setNotes('');
    setRawPhoto(null);
    setWatermarkedPhoto(null);
    clearSignature();
    // Re-locate
    getCoordinates();
  };

  // Sync control
  const handleManualSyncClick = async () => {
    if (queuedTasksCount === 0) {
      triggerSnackbar('warning', 'Tidak ada data laporan di dalam Antrean Offline.');
      return;
    }
    if (settings.isSimulatedOffline) {
      triggerSnackbar('error', 'Status koneksi masih OFFLINE. Aktifkan saklar "ONLINE SIMULATOR" terlebih dahulu sebelum menyinkronkan!');
      return;
    }

    setIsSubmitting(true);
    const count = await triggerSync();
    setIsSubmitting(false);

    if (count > 0) {
      triggerSnackbar('success', `Sinkronisasi berhasil! ${count} Laporan terkirim kumulatif ke Google Sheet database.`);
    } else {
      triggerSnackbar('error', 'Sinkronisasi gagal. Periksa integrasi Google Apps Script URL Anda.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8" id="simulator-container">
      {/* LEFT PANEL: Mobile device screen simulator (7 cols of visual representation) */}
      <div className="lg:col-span-7 flex flex-col items-center justify-start" id="simulator-phone-wrapper">
        <div className="w-full max-w-[420px] bg-[#121418] rounded-[48px] p-4 pt-5 pb-5 shrink-0 border-8 border-slate-800 shadow-2xl relative overflow-hidden" id="mobile-frame">
          {/* Speaker, camera notch mock */}
          <div className="absolute top-2 left-1/2 -translate-x-1/2 w-40 h-5 bg-slate-900 rounded-full flex items-center justify-center z-55 border-b border-white/5">
            <div className="w-16 h-1 bg-slate-700/60 rounded-full"></div>
            <div className="w-2.5 h-2.5 bg-blue-950/40 rounded-full ml-4"></div>
          </div>

          {/* INTERNAL SCREEN CONTAINER */}
          <div className="bg-[#0A0A0B] w-full min-h-[730px] max-h-[820px] rounded-[34px] flex flex-col overflow-hidden relative border text-slate-150 border-white/10" id="phone-screen">
            
            {/* 1. Phone Top Status Bar */}
            <div className="bg-[#111216] px-5 pt-3.5 pb-2 text-white flex items-center justify-between text-xs font-medium shrink-0 z-40 select-none border-b border-white/5">
              <span className="font-mono text-[11px] tracking-tight">{new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB</span>
              <div className="flex items-center gap-2">
                {/* Staff Signal Strength representation */}
                <div className="flex items-center gap-0.5" title="Kekuatan Sinyal">
                  <span className={`w-0.5 h-1.5 rounded-sm ${settings.isSimulatedOffline ? 'bg-white/20' : 'bg-[#F27D26]'}`}></span>
                  <span className={`w-0.5 h-2 rounded-sm ${settings.isSimulatedOffline ? 'bg-white/20' : 'bg-[#F27D26]'}`}></span>
                  <span className={`w-0.5 h-2.5 rounded-sm ${settings.isSimulatedOffline ? 'bg-white/20' : 'bg-[#F27D26]'}`}></span>
                  <span className={`w-0.5 h-3 rounded-sm ${settings.isSimulatedOffline ? 'bg-white/20' : 'bg-[#F27D26]'}`}></span>
                </div>
                
                {/* Network Connectivity state status badge */}
                {settings.isSimulatedOffline ? (
                  <div className="flex items-center gap-1 bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[9px] font-bold px-1.5 py-0.5 rounded-full select-none" id="network-offline-badge">
                    <WifiOff className="w-2.5 h-2.5" />
                    <span>OFFLINE</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-bold px-1.5 py-0.5 rounded-full select-none animate-pulse" id="network-online-badge">
                    <Wifi className="w-2.5 h-2.5" />
                    <span>ONLINE</span>
                  </div>
                )}

                {/* Queue count pill */}
                {queuedTasksCount > 0 && (
                  <span className="bg-[#F27D26] text-black text-[10px] font-extrabold px-1.5 rounded-full animate-bounce">
                    {queuedTasksCount} Sync
                  </span>
                )}
              </div>
            </div>

            {/* 2. Phone Application Bar */}
            <div className="bg-[#1E2025] text-white px-4 py-3 shadow-md flex items-center justify-between shrink-0 border-b border-white/5">
              <div className="flex items-center gap-2">
                <div className="bg-[#F27D26] text-black p-1.5 rounded-lg shadow-[0_0_10px_rgba(242,125,38,0.2)]">
                  <Layers className="w-4 h-4 text-black" />
                </div>
                <div>
                  <h1 className="font-mono text-xs font-extrabold leading-none tracking-wide text-[#F27D26]">ME MAINTENANCE</h1>
                  <span className="text-[10px] text-slate-400 font-medium tracking-tight">Formulir Pelaporan Lapangan</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button 
                  onClick={getCoordinates}
                  className="p-1 hover:bg-white/10 rounded-full text-[#F27D26] hover:text-[#ff8e3d] transition"
                  title="Refresh GPS"
                >
                  <RefreshCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 3. Phone Interface Content Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-slate-800">
              
              {/* Profile Bar Switcher */}
              <div className="bg-[#111216] p-3 rounded-2xl border border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-[#F27D26]/10 text-[#F27D26] border border-[#F27D26]/30 flex items-center justify-center font-bold text-sm">
                    {selectedStaff[0]}
                  </div>
                  <div>
                    <span className="text-[10px] text-[#F27D26] block font-extrabold leading-none">TEKNISI / STAFF</span>
                    <select
                      value={selectedStaff}
                      onChange={(e) => setSelectedStaff(e.target.value)}
                      className="text-xs font-bold text-white bg-transparent border-none p-0 focus:ring-0 cursor-pointer outline-none mt-1"
                    >
                      {staffMembers.map(staff => (
                        <option className="bg-[#111216] text-white" key={staff} value={staff}>{staff}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-lg px-2.5 py-1 text-right">
                  <span className="text-[9px] text-[#F27D26] block font-extrabold">STATUS</span>
                  <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    Ready
                  </span>
                </div>
              </div>

              {/* Status HUD notification (when queuing, connecting etc) */}
              {statusMessage.type && (
                <div className={`p-2.5 rounded-xl border text-xs flex gap-2 items-start ${
                  statusMessage.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' :
                  statusMessage.type === 'warning' ? 'bg-amber-500/10 border-amber-500/20 text-amber-300' :
                  'bg-rose-500/10 border-rose-500/20 text-rose-300'
                }`}>
                  {statusMessage.type === 'success' && <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />}
                  {statusMessage.type === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />}
                  {statusMessage.type === 'error' && <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />}
                  <p className="leading-snug">{statusMessage.text}</p>
                </div>
              )}

              {/* MAIN FORM */}
              <form onSubmit={handleReportSubmit} className="space-y-4">
                
                {/* FIELD 1: Company Selection */}
                <div className="bg-[#111216] p-3.5 rounded-2xl border border-white/15 shadow-md">
                  <label className="text-[11px] font-extrabold text-[#F27D26] uppercase block mb-1.5">Perusahaan (Company) *</label>
                  <select
                    value={selectedCompany}
                    onChange={(e) => setSelectedCompany(e.target.value)}
                    className="w-full text-xs font-semibold bg-[#0A0A0B] border border-white/10 rounded-xl px-3 py-2.5 text-white focus:outline-none focus:border-[#F27D26] transition"
                  >
                    <option className="bg-[#111216]" value="">-- Pilih Perusahaan --</option>
                    {companiesBranches.map(item => (
                      <option className="bg-[#111216]" key={item.company} value={item.company}>{item.company}</option>
                    ))}
                  </select>
                </div>

                {/* FIELD 2: Branch Selection (DEPENDING DROPDOWN) */}
                <div className="bg-[#111216] p-3.5 rounded-2xl border border-white/15 shadow-md">
                  <label className="text-[11px] font-extrabold text-[#F27D26] uppercase block mb-1.5">Cabang (Branch) *</label>
                  <select
                    value={selectedBranch}
                    onChange={(e) => setSelectedBranch(e.target.value)}
                    disabled={!selectedCompany}
                    className="w-full text-xs font-semibold bg-[#0A0A0B] border border-white/10 rounded-xl px-3 py-2.5 text-white disabled:opacity-30 disabled:cursor-not-allowed focus:outline-none focus:border-[#F27D26] transition"
                  >
                    <option className="bg-[#111216]" value="">-- Pilih Cabang --</option>
                    {branchOptions.map(branch => (
                      <option className="bg-[#111216]" key={branch} value={branch}>{branch}</option>
                    ))}
                  </select>
                </div>

                {/* FIELD 3: Dependent Auto-complete Asset Search/Custom Input */}
                <div className="bg-[#111216] p-3.5 rounded-2xl border border-white/15 shadow-md relative">
                  <label className="text-[11px] font-extrabold text-[#F27D26] uppercase block mb-1.5">Entri Nama Aset *</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={assetSearch}
                      onChange={(e) => {
                        setAssetSearch(e.target.value);
                        setShowAssetSuggestions(true);
                      }}
                      onFocus={() => setShowAssetSuggestions(true)}
                      disabled={!selectedBranch}
                      placeholder={selectedBranch ? "Tulis nama aset atau cari..." : "Pilih Perusahaan & Cabang dulu"}
                      className="w-full text-xs font-semibold bg-[#0A0A0B] border border-white/10 rounded-xl px-3 py-2.5 text-white placeholder:text-slate-650 focus:outline-none focus:border-[#F27D26] disabled:opacity-30 transition"
                    />
                    
                    {selectedBranch && assetSearch && (
                      <button 
                        type="button" 
                        onClick={() => setAssetSearch('')}
                        className="absolute right-3 top-2.5 text-slate-400 hover:text-white"
                      >
                        ×
                      </button>
                    )}
                  </div>

                  {/* Manual Type Tag indicator */}
                  {assetSearch && !assetOptions.includes(assetSearch) && (
                    <div className="mt-1.5 flex items-center gap-1.5 bg-amber-500/10 text-[10px] text-amber-300 px-2 py-1 rounded-lg border border-amber-500/20 select-none font-medium">
                      <Plus className="w-3.5 h-3.5 text-amber-400" />
                      <span>Masukan Manual (Aset Baru Belum Terdaftar)</span>
                    </div>
                  )}

                  {/* Autocomplete Dropdown List drawer */}
                  {showAssetSuggestions && selectedBranch && assetOptions.length > 0 && (
                    <div className="absolute left-1/2 -translate-x-1/2 w-full mt-1 bg-[#1E2025] border border-white/15 shadow-2xl rounded-xl max-h-40 overflow-y-auto z-50 text-xs">
                      {assetOptions
                        .filter(opt => opt.toLowerCase().includes(assetSearch.toLowerCase()))
                        .map((opt, idx) => (
                          <div
                            key={idx}
                            className="px-3.5 py-2.5 hover:bg-[#F27D26]/10 cursor-pointer font-medium border-b border-white/5 last:border-0 text-slate-200 flex items-center justify-between hover:text-[#F27D26]"
                            onClick={() => {
                              setAssetSearch(opt);
                              setShowAssetSuggestions(false);
                            }}
                          >
                            <span>{opt}</span>
                            {assetSearch === opt && <Check className="w-3.5 h-3.5 text-[#F27D26]" />}
                          </div>
                      ))}
                      {assetOptions.filter(opt => opt.toLowerCase().includes(assetSearch.toLowerCase())).length === 0 && (
                        <div className="px-3.5 py-2.5 text-slate-400 italic">
                          Aset tidak terdaftar dalam database branch. Tekan di luar untuk entry manual.
                        </div>
                      )}
                    </div>
                  )}
                  {showAssetSuggestions && selectedBranch && (
                    <div className="fixed inset-0 z-30 opacity-0" onClick={() => setShowAssetSuggestions(false)}></div>
                  )}
                </div>

                {/* FIELD 4: Geolocation Coordinates & Presets */}
                <div className="bg-[#111216] p-3.5 rounded-2xl border border-white/15 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-[#F27D26] uppercase">Deteksi Lokasi GPS</span>
                    <button
                      type="button"
                      onClick={getCoordinates}
                      disabled={isLocating}
                      className="text-[10px] font-extrabold text-[#F27D26] hover:text-[#ff8e3d] flex items-center gap-1 bg-[#F27D26]/10 px-2.5 py-1 rounded-full border border-[#F27D26]/30 border-dashed"
                    >
                      <MapPin className="w-3 h-3" />
                      {isLocating ? 'Mencari...' : 'Refresh GPS'}
                    </button>
                  </div>

                  <div className="bg-[#0A0A0B] rounded-xl p-3 border border-white/5">
                    <div className="grid grid-cols-2 gap-2 text-xs font-mono mb-2">
                      <div>
                        <span className="text-[10px] text-slate-500 block leading-none mb-0.5">LATITUDE</span>
                        <span className="font-bold text-slate-200">{latitude}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block leading-none mb-0.5 font-sans">LONGITUDE</span>
                        <span className="font-bold text-slate-200">{longitude}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${gpsSource === 'GPS Satelit' ? 'bg-[#F27D26]' : 'bg-amber-400'}`}></span>
                      <span className="text-[9px] font-mono text-slate-400">{gpsSource} SSID Verified</span>
                    </div>
                  </div>

                  {/* Basement button indicator */}
                  <button
                    type="button"
                    onClick={forceBasementCoordinates}
                    className="w-full py-1.5 bg-amber-500/10 hover:bg-amber-500/15 border border-amber-500/20 rounded-xl text-[10px] text-amber-300 font-bold flex items-center justify-center gap-1.5 transition"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Simpan Basement (Uji Kelemahan Sinyal / No GPS)</span>
                  </button>
                </div>

                {/* FIELD 5: Camera Image Capture & Watermarking */}
                <div className="bg-[#111216] p-3.5 rounded-2xl border border-white/15 space-y-2">
                  <label className="text-[11px] font-extrabold text-[#F27D26] uppercase block">Foto Bukti Pemeliharaan (Watermarked) *</label>
                  
                  {cameraActive ? (
                    <div className="relative rounded-xl overflow-hidden bg-black border border-white/10 aspect-video flex flex-col justify-end">
                      <video 
                        ref={videoRef} 
                        autoPlay 
                        playsInline 
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-[#111216]/20 backdrop-blur-[1px] pointer-events-none select-none">
                        <div className="border border-white/35 w-4/5 h-4/5 border-dashed rounded-lg text-white"></div>
                      </div>
                      <div className="absolute bottom-3 inset-x-0 flex justify-center gap-3 px-4">
                        <button
                          type="button"
                          onClick={capturePhoto}
                          className="bg-[#F27D26] text-black font-extrabold p-3 rounded-full shadow-lg active:scale-95 transition"
                          title="Ambil Foto"
                        >
                          <Camera className="w-5 h-5 text-black animate-pulse" />
                        </button>
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="bg-slate-800 hover:bg-slate-700 text-white font-bold px-4 py-2 rounded-xl text-xs"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  ) : watermarkedPhoto ? (
                    <div className="space-y-2">
                      <div className="relative rounded-xl overflow-hidden border border-white/15 bg-slate-900 aspect-video shadow-inner">
                        <img 
                          src={watermarkedPhoto} 
                          alt="Watermarked snapshot" 
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                        <button
                          type="button"
                          onClick={() => { setRawPhoto(null); setWatermarkedPhoto(null); }}
                          className="absolute top-2 right-2 bg-rose-500 hover:bg-rose-600 text-white p-1.5 rounded-lg shadow-md hover:scale-105 transition"
                          title="Hapus Foto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="border border-dashed border-white/15 rounded-xl p-4 text-center cursor-pointer hover:bg-white/5 transition space-y-3">
                      <div className="flex justify-center gap-3">
                        <button
                          type="button"
                          onClick={launchCamera}
                          className="px-4 py-2.5 bg-[#F27D26]/10 hover:bg-[#F27D26]/20 text-[#F27D26] border border-[#F27D26]/30 rounded-xl text-xs font-bold flex items-center gap-2 transition"
                        >
                          <Camera className="w-4 h-4 text-[#F27D26]" />
                          <span>Gunakan Kamera</span>
                        </button>
                        
                        <label className="px-4 py-2.5 bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition">
                          <Plus className="w-4 h-4 text-slate-400" />
                          <span>Upload File</span>
                          <input 
                            type="file" 
                            accept="image/*" 
                            onChange={handleImageUpload} 
                            className="hidden" 
                          />
                        </label>
                      </div>
                      
                      {/* Templates injection (quick trial option safely bypassing browser camera authorization blocks) */}
                      <div className="pt-2 border-t border-white/10">
                        <span className="text-[10px] font-extrabold text-slate-500 uppercase block mb-1.5">No Camera? Gunakan Template Simulasi Cepat:</span>
                        <div className="flex flex-wrap justify-center gap-1.5">
                          {mockPhotoTemplates.map(tmp => (
                            <button
                              key={tmp.name}
                              type="button"
                              onClick={() => handleTemplatePhotoSelect(tmp.url)}
                              className="px-2 py-1 bg-white/5 hover:bg-[#F27D26]/15 hover:text-[#F27D26] border border-white/10 hover:border-[#F27D26]/30 rounded-lg text-[9px] font-bold text-slate-400 transition"
                            >
                              {tmp.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Hidden Canvas used for watermark overlays rendering */}
                  <canvas ref={watermarkCanvasRef} className="hidden" />
                </div>

                {/* FIELD 6: Electronic Signature Touch drawing Board */}
                <div className="bg-[#111216] p-3.5 rounded-2xl border border-white/15 space-y-1">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-extrabold text-[#F27D26] uppercase block">Tanda Tangan Teknisi *</label>
                    {hasSignature && (
                      <button
                        type="button"
                        onClick={clearSignature}
                        className="text-[10px] font-bold text-rose-400 hover:text-rose-350"
                      >
                        Hapus Canvas
                      </button>
                    )}
                  </div>

                  <div className="bg-[#121418] border border-white/15 rounded-xl overflow-hidden relative">
                    <canvas
                      ref={signatureCanvasRef}
                      width={350}
                      height={120}
                      onMouseDown={startDrawing}
                      onMouseMove={draw}
                      onMouseUp={stopDrawing}
                      onMouseLeave={stopDrawing}
                      onTouchStart={startDrawing}
                      onTouchMove={draw}
                      onTouchEnd={stopDrawing}
                      className="w-full bg-[#121418] block touch-none cursor-crosshair h-[120px]"
                      title="Draft signature inside box"
                    />
                    {!hasSignature && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-500 pointer-events-none select-none text-center p-3 gap-0.5">
                        <PenTool className="w-5 h-5 text-slate-400" />
                        <span className="text-[10px] font-medium text-slate-400">Tanda tangani di sini dengan mouse/touchscreen</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* FIELD 7: Catatan Tindakan Pemeliharaan */}
                <div className="bg-[#111216] p-3.5 rounded-2xl border border-white/15 shadow-md">
                  <label className="text-[11px] font-extrabold text-[#F27D26] uppercase block mb-1.5 font-sans">Catatan Tambahan & Tindakan Pemeliharaan</label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={3}
                    placeholder="Contoh: Pembersihan saringan kondensor, pengecekan switch, penambahan grease, tes run (OK)..."
                    className="w-full text-xs font-semibold bg-[#0A0A0B] border border-white/10 rounded-xl px-3 py-2.5 text-white placeholder:text-slate-600 focus:outline-none focus:border-[#F27D26] resize-none transition"
                  />
                </div>

                {/* SYSTEM SUBMIT TRIGGER */}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-12 bg-[#F27D26] hover:bg-[#ff8e3d] text-black font-extrabold text-xs px-4 rounded-2xl shadow-[0_0_15px_rgba(242,125,38,0.25)] transition-all active:scale-98 select-none flex items-center justify-center gap-2 disabled:bg-slate-800 disabled:text-slate-500"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCcw className="w-4 h-4 animate-spin text-black" />
                      <span>Memproses Laporan...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4 text-black fill-transparent stroke-2" />
                      <span>SUBMIT LAPORAN ME (COMPLETED)</span>
                    </>
                  )}
                </button>

              </form>

            </div>

            {/* Simulated Phone Bottom Home Indicator */}
            <div className="bg-[#111216]/90 py-2.5 pb-3 flex justify-center border-t border-white/5 shrink-0">
              <div className="w-32 h-1 bg-slate-700 rounded-full"></div>
            </div>

          </div>
        </div>
      </div>

      {/* RIGHT PANEL: CONNECTIVITY INTERFACE & SYSTEM SETUPS (5 cols) */}
      <div className="lg:col-span-5 space-y-6" id="simulator-settings-panel">
        
        {/* Connection Toggle & Setup Card */}
        <div className="bg-[#111216] p-6 rounded-2xl border border-white/10 shadow-2xl space-y-4" id="network-toggle-card">
          <div className="flex items-center gap-3 pb-3 border-b border-white/15">
            <div className="bg-[#F27D26]/10 text-[#F27D26] p-2 rounded-xl">
              <Database className="w-5 h-5 text-[#F27D26]" />
            </div>
            <div>
              <h3 className="font-mono text-sm font-bold text-white">CONNECTIVITY GATEWAY</h3>
              <p className="text-[11px] text-slate-400">Manage API connectivity and simulated basement networks</p>
            </div>
          </div>

          {/* ACTIVE DISK CONNECTIVITY SWITCH SAKLAR CONTAINER */}
          <div className="bg-[#0A0A0B] p-4 rounded-2xl border border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-bold text-xs text-white block">Sinyal Jaringan (Wireless Mode)</span>
                <span className="text-[10px] text-slate-400">Putus koneksi untuk menguji proteksi offline-first</span>
              </div>
              
              <button
                onClick={() => {
                  onSettingsChange({
                    ...settings,
                    isSimulatedOffline: !settings.isSimulatedOffline
                  });
                  triggerSnackbar('warning', `Mode Jaringan disetel: ${!settings.isSimulatedOffline ? 'OFFLINE (Sinyal Putus)' : 'ONLINE (Terkoneksi)'}`);
                }}
                className={`w-20 h-9 rounded-full p-1 transition-all duration-300 relative shrink-0 ${
                  settings.isSimulatedOffline ? 'bg-rose-500' : 'bg-emerald-500'
                }`}
              >
                {/* Switch thumb */}
                <div className={`w-7 h-7 bg-white rounded-full shadow-md flex items-center justify-center font-mono text-[9px] font-black transition-all duration-300 transform ${
                  settings.isSimulatedOffline ? 'translate-x-11' : 'translate-x-0'
                }`}>
                  {settings.isSimulatedOffline ? 'OFF' : 'ON'}
                </div>
              </button>
            </div>

            <div className={`p-3 rounded-xl text-[11px] font-semibold ${
              settings.isSimulatedOffline 
                ? 'bg-rose-500/10 border border-rose-500/20 text-rose-400' 
                : 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
            }`}>
              {settings.isSimulatedOffline ? (
                <span>● PROTEKSI TERPICU: Seluruh laporan baru aman ditulis ke Cache Offline perangkat, siap untuk batch transfer massal jika sinyal pulih!</span>
              ) : (
                <span>● ONLINE ACTIVE: Server siap menerima aliran database langsung ke spreadsheet dan bucket drive.</span>
              )}
            </div>
          </div>

          {/* APPS SCRIPT ENDPOINT SETUP FORM */}
          <div className="space-y-2">
            <span className="font-mono text-[11px] font-bold text-slate-400 uppercase tracking-tight block">Google Apps Script Web App URL:</span>
            <input
              type="text"
              value={settings.appsScriptUrl}
              onChange={(e) => onSettingsChange({
                ...settings,
                appsScriptUrl: e.target.value
              })}
              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
              className="w-full text-xs font-mono border border-white/10 bg-[#0A0A0B] p-3 rounded-xl text-white focus:outline-none focus:border-[#F27D26]"
            />
            <div className="bg-[#F27D26]/5 text-slate-300 p-3 rounded-xl border border-[#F27D26]/20 flex gap-2 items-start text-[10px]">
              <Info className="w-4 h-4 text-[#F27D26] shrink-0 mt-0.5" />
              <div>
                <p className="leading-normal">
                  <strong>Punya Google Sheets Sendiri?</strong> Jalankan Apps Script di panel tab kanan atas, lalu paste URL-nya di sini! Aplikasi Flutter tiruan kami akan langsung menembak server fisik milik Anda (Cross-Origin bypass setup aman).
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Offline Queue list container card */}
        <div className="bg-[#111216] p-6 rounded-2xl border border-white/10 shadow-2xl space-y-4" id="offline-queue">
          <div className="flex items-center justify-between pb-3 border-b border-white/15">
            <div className="flex items-center gap-3">
              <div className="bg-amber-500/10 text-amber-500 p-2 rounded-xl">
                <Signal className="w-4 h-4 text-amber-500" />
              </div>
              <div>
                <h3 className="font-mono text-sm font-bold text-white">OFFLINE SYNC QUEUE</h3>
                <p className="text-[11px] text-slate-400">Total reports cache stored in Local Device</p>
              </div>
            </div>
            <span className="bg-[#0A0A0B] border border-white/10 font-mono text-xs font-black text-[#F27D26] px-2.5 py-1 rounded-lg">
              {queuedTasksCount} ITEM
            </span>
          </div>

          {queuedTasksCount > 0 ? (
            <div className="space-y-4 animate-fade-in" id="queue-active-wrapper">
              <div className="bg-amber-500/10 text-amber-400 p-3.5 rounded-xl border border-amber-500/20 flex gap-2 text-xs items-start">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <p className="leading-snug">
                  Ada <strong>{queuedTasksCount} laporan</strong> tertunda yang terjebak di basement. Pulihkan saklar jaringan ke <strong>ONLINE</strong> lalu click tombol sinkronisasi.
                </p>
              </div>

              {/* Action sync push */}
              <button
                type="button"
                onClick={handleManualSyncClick}
                disabled={isSubmitting}
                className="w-full h-11 bg-[#F27D26] hover:bg-[#ff8e3d] text-black font-extrabold text-xs rounded-xl active:scale-98 transition flex items-center justify-center gap-2 shadow-lg"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCcw className="w-4 h-4 animate-spin text-black" />
                    <span>Sinkronisasi sedang bekerja...</span>
                  </>
                ) : (
                  <>
                    <RefreshCcw className="w-4 h-4 text-black" />
                    <span>SINKRONKAN SEKARANG KE GOOGLE SHEET</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="py-6 text-center text-slate-500 text-xs flex flex-col items-center justify-center gap-2" id="queue-empty-badge">
              <CheckCircle className="w-8 h-8 text-emerald-500" />
              <span className="font-medium text-slate-450">Antrean Kosong. Seluruh laporan sinkron 100%!</span>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
