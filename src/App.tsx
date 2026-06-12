/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Layers, 
  Smartphone, 
  LayoutDashboard, 
  FileCode, 
  CloudLightning,
  AlertTriangle,
  Github,
  CheckCircle,
  Wifi,
  WifiOff,
  User,
  ExternalLink,
  BookOpen,
  Settings,
  Terminal,
  Database
} from 'lucide-react';

import { CompanyBranch, MaintenanceTask, WebAppSettings } from './types';
import { initialMockTasks } from './data/hierarchy';
import Simulator from './components/Simulator';
import ManagerDashboard from './components/ManagerDashboard';
import FlutterCodeCenter from './components/FlutterCodeCenter';
import { googleAppsScriptCode } from './google-apps-script'; // wait let's use the file we created

export default function App() {
  // Navigation State
  const [activeTab, setActiveTab] = useState<'simulator' | 'dashboard' | 'flutter' | 'script'>('simulator');

  // Web Settings state (URL, Offline simulation mode)
  const [settings, setSettings] = useState<WebAppSettings>(() => {
    const saved = localStorage.getItem('me_maint_settings');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // use default
      }
    }
    return {
      appsScriptUrl: '',
      isSimulatedOffline: false
    };
  });

  // Main task state memory (initialized with initial cached items, default mocks if empty)
  const [tasks, setTasks] = useState<MaintenanceTask[]>(() => {
    const saved = localStorage.getItem('me_maint_tasks');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // use default
      }
    }
    return initialMockTasks;
  });

  // Local Offline Queue State
  const [offlineQueue, setOfflineQueue] = useState<MaintenanceTask[]>(() => {
    const saved = localStorage.getItem('me_maint_offline_queue');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // use default
      }
    }
    return [];
  });

  // Persist settings to localStorage
  useEffect(() => {
    localStorage.setItem('me_maint_settings', JSON.stringify(settings));
  }, [settings]);

  // Persist global tasks to localStorage
  useEffect(() => {
    localStorage.setItem('me_maint_tasks', JSON.stringify(tasks));
  }, [tasks]);

  // Persist offline queue to localStorage
  useEffect(() => {
    localStorage.setItem('me_maint_offline_queue', JSON.stringify(offlineQueue));
  }, [offlineQueue]);

  // Dynamic reports pull on mount from fullstack Node.js server
  useEffect(() => {
    fetch('/api/reports')
      .then(res => res.json())
      .then(data => {
        if (data.reports && data.reports.length > 0) {
          setTasks(prev => {
            const merged = [...prev];
            data.reports.forEach((repo: MaintenanceTask) => {
              if (!merged.some(m => m.id === repo.id)) {
                // Prepend or add new items smoothly
                merged.unshift(repo);
              }
            });
            // Sort by status or date/id if useful, but we preserve chronological insertion order
            return merged;
          });
        }
      })
      .catch(err => {
        console.warn("Failed to synchronize task stream from Express server back-up, defaulting to local cache.", err);
      });
  }, []);

  // Toggle Network connection status
  const handleSettingsChange = (newSettings: WebAppSettings) => {
    setSettings(newSettings);
  };

  // Add reports - if item is marked as offline queued, goes to queue. Otherwise directly written to list.
  const handleTaskAdded = (newTask: MaintenanceTask) => {
    if (newTask.isOfflineQueued) {
      setOfflineQueue(prev => [...prev, newTask]);
    } else {
      setTasks(prev => [newTask, ...prev]);
    }
  };

  // Clear all database tasks
  const handleClearTasks = () => {
    if (window.confirm("Apakah Anda yakin ingin menghapus seluruh log laporan di panel monitor Pak Jupri?")) {
      setTasks([]);
    }
  };

  // Add simulated dummy task for monitoring test
  const handleAddDummyTask = () => {
    const names = ['Danang', 'Triyono', 'Rayana'];
    const selectedName = names[Math.floor(Math.random() * names.length)];
    const dummyId = "MT-LP-" + Math.floor(100000 + Math.random() * 900000);
    const dateStr = new Date().toISOString().replace('T', ' ').slice(0, 19);

    const dummy: MaintenanceTask = {
      id: dummyId,
      timestamp: dateStr,
      staffName: selectedName,
      companyName: "PT Tirta Anugerah Selamanya",
      branchName: "Sentul",
      assetName: "Water Bottling Line Controller Panel",
      status: "Completed",
      latitude: -6.5812,
      longitude: 106.8845,
      imageBase64: "MOCK_TEMPLATED_PHOTO",
      signatureBase64: "MOCK_SIGNATURE_STUB",
      notes: "Pengecekan rutin kebersihan panel kelistrikan, pengetatan terminal kabel kontaktor magnetik yang longgar, pengetesan fungsi selector switch (Auto/Manual). Hasil: Normal.",
      isOfflineQueued: false,
      syncedAt: dateStr
    };

    setTasks(prev => [dummy, ...prev]);
  };

  // Process and synchronize queued tasks to Google Web App API
  const handleOfflineSync = async (): Promise<number> => {
    if (offlineQueue.length === 0) return 0;

    let successfulSyncCount = 0;
    const currentTimestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
    
    // We will copy current queues to iterate and safely preserve them if some fails
    const queueToProcess = [...offlineQueue];
    const failedQueue: MaintenanceTask[] = [];
    const newlySyncedTasks: MaintenanceTask[] = [];

    for (let task of queueToProcess) {
      // 1. Send each task safely through our Node.js fullstack companion API
      try {
        const bodyPayload = {
          timestamp: task.timestamp,
          staff_name: task.staffName,
          company_name: task.companyName,
          branch_name: task.branchName,
          asset_name: task.assetName,
          status: task.status,
          latitude: task.latitude,
          longitude: task.longitude,
          image_base64: task.imageBase64,
          signature_base64: task.signatureBase64,
          notes: task.notes,
          appsScriptUrl: settings.appsScriptUrl // Passed for optional server-side proxy
        };

        const response = await fetch('/api/reports', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(bodyPayload)
        });

        if (response.ok) {
          const jsonResult = await response.json();

          task.isOfflineQueued = false;
          task.syncedAt = currentTimestamp;
          task.id = jsonResult.report_id || `LP-SNC-${Math.floor(Math.random() * 90000)}`;
          newlySyncedTasks.push(task);
          successfulSyncCount++;
        } else {
          failedQueue.push(task);
        }
      } catch (e) {
        console.error("Failed to sync queued task to Node backend. Preserving in offline queue.", e);
        failedQueue.push(task);
      }
    }

    // Update States safely
    setOfflineQueue(failedQueue);
    if (newlySyncedTasks.length > 0) {
      setTasks(prev => [...newlySyncedTasks, ...prev]);
    }

    return successfulSyncCount;
  };

  // Apps Script Source display
  const [copiedScript, setCopiedScript] = useState<boolean>(false);
  const handleCopyScript = () => {
    navigator.clipboard.writeText(googleAppsScriptCode);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#0A0A0B] flex flex-col text-slate-100 font-sans leading-normal">
      
      {/* 1. APP GRAND TOP PANEL HEADER */}
      <header className="bg-[#111216] border-b border-white/10 text-white shrink-0 shadow-xl relative overflow-hidden">
        {/* Decorative corner grid */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#F27D26]/5 rounded-full blur-3xl pointer-events-none"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 relative z-10">
          
          {/* Brand/System Metadata titles */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-[#F27D26] rounded-xl flex items-center justify-center font-bold text-black shadow-[0_0_15px_rgba(242,125,38,0.35)] transition-all">
              <Layers className="w-5 h-5 shrink-0 text-black" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[9px] text-[#F27D26] bg-[#F27D26]/10 border border-[#F27D26]/30 px-2 py-0.5 rounded font-extrabold tracking-wider select-none">
                  v2.4.0 // ARCHITECT MODE
                </span>
                {settings.isSimulatedOffline && (
                  <span className="bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[9px] font-extrabold px-2 py-0.5 rounded flex items-center gap-1">
                    <WifiOff className="w-2.5 h-2.5" />
                    Offline State
                  </span>
                )}
                {!settings.isSimulatedOffline && (
                  <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-extrabold px-2 py-0.5 rounded flex items-center gap-1 animate-pulse">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                    GAS API Connected
                  </span>
                )}
              </div>
              <h1 className="text-base font-bold tracking-tight text-white uppercase flex items-center gap-2 mt-0.5">
                ME Maintenance Management System
              </h1>
              <p className="text-[11px] text-slate-400">
                Uji Coba Hub, Simulator Input Mekanik (Offline-First Queue) & Pasi Integrasi Google Sheets API
              </p>
            </div>
          </div>

          {/* Social / Developer Meta */}
          <div className="flex items-center gap-3" id="dev-meta">
            <div className="hidden md:flex flex-col text-right">
              <span className="text-[10px] text-[#F27D26] uppercase font-bold tracking-wider block">Field Operations</span>
              <span className="text-xs text-slate-300 font-mono font-medium">Rayana (Staff Teknisi)</span>
            </div>
            <div className="w-10 h-10 rounded-full bg-slate-800 border border-white/10 flex items-center justify-center font-bold text-slate-300 shadow">
              RT
            </div>
          </div>

        </div>
      </header>

      {/* 2. TAB NAVIGATION TOOLBAR */}
      <nav className="bg-[#0F1014] border-b border-white/10 flex shrink-0 sticky top-0 z-50 shadow-md overflow-x-auto whitespace-nowrap scrollbar-none">
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 flex">
          
          <button
            onClick={() => setActiveTab('simulator')}
            className={`py-4 px-5 border-b-2 font-mono text-xs font-bold transition flex items-center gap-2 select-none cursor-pointer ${
              activeTab === 'simulator'
                ? 'border-[#F27D26] text-[#F27D26] font-extrabold bg-[#F27D26]/10'
                : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/5'
            }`}
            id="tab-sim"
          >
            <Smartphone className={`w-4 h-4 ${activeTab === 'simulator' ? 'text-[#F27D26]' : 'text-slate-400'}`} />
            <span>[M-1] LAPORAN LAPANGAN (SIMULATOR)</span>
          </button>

          <button
            onClick={() => setActiveTab('dashboard')}
            className={`py-4 px-5 border-b-2 font-mono text-xs font-bold transition flex items-center gap-2 select-none cursor-pointer ${
              activeTab === 'dashboard'
                ? 'border-[#F27D26] text-[#F27D26] font-extrabold bg-[#F27D26]/10'
                : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/5'
            }`}
            id="tab-dash"
          >
            <LayoutDashboard className={`w-4 h-4 ${activeTab === 'dashboard' ? 'text-[#F27D26]' : 'text-slate-400'}`} />
            <span>[M-2] MONITORING (PAK JUPRI'S SUITE)</span>
            {tasks.length > 0 && (
              <span className="bg-[#F27D26] text-black px-1.5 py-0.5 rounded-md text-[10px] font-black">
                {tasks.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('flutter')}
            className={`py-4 px-5 border-b-2 font-mono text-xs font-bold transition flex items-center gap-2 select-none cursor-pointer ${
              activeTab === 'flutter'
                ? 'border-[#F27D26] text-[#F27D26] font-extrabold bg-[#F27D26]/10'
                : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/5'
            }`}
            id="tab-flutter-code"
          >
            <FileCode className={`w-4 h-4 ${activeTab === 'flutter' ? 'text-[#F27D26]' : 'text-slate-400'}`} />
            <span>[M-3] FLUTTER MOBILE HARVEST</span>
          </button>

          <button
            onClick={() => setActiveTab('script')}
            className={`py-4 px-5 border-b-2 font-mono text-xs font-bold transition flex items-center gap-2 select-none cursor-pointer ${
              activeTab === 'script'
                ? 'border-[#F27D26] text-[#F27D26] font-extrabold bg-[#F27D26]/10'
                : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/5'
            }`}
            id="tab-script-code"
          >
            <Database className={`w-4 h-4 ${activeTab === 'script' ? 'text-[#F27D26]' : 'text-slate-400'}`} />
            <span>[M-4] APPS SCRIPT DATABASE API</span>
          </button>

        </div>
      </nav>

      {/* 3. CORE PRESENTATION SPACE CONTAINER */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 animate-fade-in">
        
        {/* INTERACTIVE SIMULATOR WRAPPER (TAP 1) */}
        {activeTab === 'simulator' && (
          <div className="space-y-6" id="view-simulator">
            <div className="bg-[#1A1C30]/45 rounded-2xl border border-white/10 p-5 flex flex-col md:flex-row items-start sm:items-center justify-between gap-4 shadow-xl" id="intro-tips">
              <div className="space-y-1">
                <span className="text-[10px] bg-[#F27D26] text-black font-extrabold px-2 py-0.5 rounded uppercase tracking-wider block w-fit shadow-md">
                  SOP TEKNIS LAPANGAN ME
                </span>
                <p className="text-xs text-slate-300 leading-normal font-medium">
                  <strong>Simulasi Basemen & Proteksi Offline-First:</strong> Cobalah matikan koneksi saklar jaringan di panel sebelah kanan simulator telepon untuk mencobai kekuatan antrean cache! Bila jaringan offline, laporan akan disimpan di local cache, dan setelah status koneksi dihidupkan kembali, Anda bisa memencet <strong>Sinkronkan Sekarang</strong> untuk mendorong beban laporan masuk ke list supervisor atau lembar Google Sheets Anda.
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <div className="bg-[#0F1014] text-slate-300 text-[11px] font-mono font-bold px-3 py-1.5 rounded-lg border border-white/10">
                  PT Bahana Genta Viktory - HO Active
                </div>
              </div>
            </div>

            <Simulator 
              settings={settings}
              onSettingsChange={handleSettingsChange}
              onTaskAdded={handleTaskAdded}
              queuedTasksCount={offlineQueue.length}
              triggerSync={handleOfflineSync}
            />
          </div>
        )}

        {/* MONITORING DASHBOARD FOR PAK JUPRI (TAP 2) */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6 animate-fade-in" id="view-dashboard">
            <div className="bg-[#0F1014] rounded-2xl p-5 border border-white/10 shadow-xl flex items-center justify-between flex-wrap gap-4">
              <div className="space-y-0.5">
                <h3 className="font-mono text-sm font-bold text-white flex items-center gap-1.5 uppercase">
                  <User className="w-4 h-4 text-[#F27D26]" />
                  KONSOL PEMANTAUAN MANAGER (PAK JUPRI)
                </h3>
                <p className="text-xs text-slate-400">Pengecekan dan audit seluruh aktivitas pemeliharaan mekanikal elektrikal cabang utama secara real-time.</p>
              </div>
              <div className="bg-[#F27D26]/10 text-[#F27D26] text-xs font-bold px-3 py-1 bg-clip-border rounded-lg border border-[#F27D26]/20">
                Pelepasan Data: Google Sheets Sync Enabled
              </div>
            </div>

            <ManagerDashboard 
              tasks={tasks}
              onClearTasks={handleClearTasks}
              onAddDummyTask={handleAddDummyTask}
            />
          </div>
        )}

        {/* FLUTTER SOURCE EXPORTER CODEBASE (TAP 3) */}
        {activeTab === 'flutter' && (
          <div className="space-y-6 animate-fade-in" id="view-flutter">
            <div className="bg-[#0F1014] p-5 rounded-2xl border border-white/5 shadow-xl space-y-2">
              <h3 className="font-mono text-sm font-black text-white uppercase flex items-center gap-2">
                <FileCode className="w-5 h-5 text-[#F27D26]" />
                MOBILE CODEBASE HARVEST CENTER
              </h3>
              <p className="text-xs text-slate-400 leading-normal">
                Gunakan file Dart modular ini di proyek aplikasi Flutter Anda. Struktur kode dirancang untuk ramah integrasi, minim package (mengutamakan unit parsing base64 native serta proteksi request HTTP agar tidak terjadi crash saat teknisi melakukan backup genset basement tanpa sinyal internet).
              </p>
            </div>

            <FlutterCodeCenter />
          </div>
        )}

        {/* GOOGLE APPS SCRIPT CODEBASE BACKEND (TAP 4) */}
        {activeTab === 'script' && (
          <div className="space-y-6 animate-fade-in" id="view-script">
            <div className="bg-[#0F1014] p-6 rounded-2xl border border-white/5 shadow-xl space-y-4" id="script-instruction-card">
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <h3 className="font-mono text-sm font-black text-white uppercase flex items-center gap-2">
                  <Database className="w-5 h-5 text-[#F27D26]" />
                  KABEL INTEGRASI GOOGLE APPS SCRIPT (Web App API)
                </h3>
                <button
                  onClick={handleCopyScript}
                  className="bg-[#F27D26] border border-transparent text-black text-xs font-bold px-4 py-2 rounded-xl hover:bg-[#ff8e3d] transition flex items-center gap-1.5 focus:outline-none"
                >
                  {copiedScript ? (
                    <>
                      <CheckCircle className="w-4 h-4 text-black" />
                      <span className="text-black">Tersalin!</span>
                    </>
                  ) : (
                    <>
                      <Layers className="w-4 h-4 text-black" />
                      <span>Salin Source .gs</span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 text-xs text-slate-300 leading-normal" id="script-steps">
                <div className="md:col-span-4 space-y-3">
                  <h4 className="font-bold text-[#F27D26] font-mono tracking-tight text-[11px] uppercase">Langkah Instalasi Database:</h4>
                  <ol className="list-decimal pl-4 space-y-2 font-medium">
                    <li>Buatlah file Google Sheet baru dan berikan nama <code className="bg-white/5 px-1 py-0.5 rounded border border-white/10 text-white">ME Maintenance Database</code>.</li>
                    <li>Buatlah 3 buah sub-tab baru di dalamnya:
                      <ul className="list-disc pl-4 mt-1 space-y-1 text-slate-400">
                        <li><code className="bg-white/5 text-[#F27D26] px-1 font-bold">Companies_Branches</code></li>
                        <li><code className="bg-white/5 text-[#F27D26] px-1 font-bold">Assets</code></li>
                        <li><code className="bg-white/5 text-[#F27D26] px-1 font-bold">Maintenance_Tasks</code></li>
                      </ul>
                    </li>
                    <li>Di dalam Sheet, klik menu <strong>Ekstensi &gt; Apps Script</strong>.</li>
                    <li>Hapus kode bawaan editor, lalu tempelkan seluruh source code di sebelah kanan ke dalam file <code className="bg-white/5 px-1 py-0.5 rounded border border-white/10 text-white font-mono">Code.gs</code>.</li>
                    <li>Lengkapi variabel <code className="bg-white/5 text-[#F27D26] px-1 font-mono">SPREADSHEET_ID</code> (dapatkan ID sheet dari URL file Anda) dan folder ID Drive Anda.</li>
                    <li>Klik tombol <strong>Terapkan (Deploy) &gt; Penerapan Baru</strong>.</li>
                    <li>Set jenis penerapan ke <strong>Aplikasi Web</strong>, dan set hak akses ke <strong>Siapa saja (Anyone / public)</strong>.</li>
                    <li>Salin URL Web App yang dihasilkan, lalu paste ke kotak konfigurasi input di tab simulator lapangan!</li>
                  </ol>
                </div>

                <div className="md:col-span-8 relative">
                  <div className="absolute right-4 top-4 bg-[#F27D26]/10 text-[#F27D26] text-[10px] font-extrabold px-2 py-1 rounded border border-[#F27D26]/30 select-none animate-pulse">
                    READY FOR PRODUCTION DEPLOY
                  </div>
                  <span className="text-[10px] font-sans font-bold text-slate-400 uppercase tracking-wider block mb-1">Source Code / Code.gs :</span>
                  <pre className="p-4 bg-slate-950 rounded-2xl overflow-x-auto max-h-[360px] overflow-y-auto font-mono text-[11px] text-slate-300 border border-white/5 scrollbar-thin scrollbar-thumb-slate-800 leading-relaxed">
                    <code>{googleAppsScriptCode}</code>
                  </pre>
                </div>
              </div>
            </div>
          </div>
        )}

      </main>

      {/* 4. APP FOOTER */}
      <footer className="h-10 bg-[#07080A] border-t border-white/5 flex items-center justify-between px-6 shrink-0 relative select-none" id="workspace-footer">
        <div className="flex gap-4">
          <span className="text-[10px] text-slate-600">Environment: <span className="text-slate-400">Production</span></span>
          <span className="text-[10px] text-slate-600">ME Maintenance v2.4.0</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>
          <span className="text-[10px] font-mono text-slate-500 uppercase tracking-tighter">Sheet_DB: Active / 200 OK</span>
        </div>
      </footer>

    </div>
  );
}
