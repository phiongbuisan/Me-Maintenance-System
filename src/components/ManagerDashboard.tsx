/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Building2, 
  MapPin, 
  User, 
  Calendar, 
  FileCheck, 
  Search, 
  Filter, 
  Eye, 
  Trash2, 
  FileText, 
  ExternalLink,
  ChevronRight,
  Sparkles,
  Inbox,
  Clock,
  Navigation
} from 'lucide-react';
import { MaintenanceTask } from '../types';

interface ManagerDashboardProps {
  tasks: MaintenanceTask[];
  onClearTasks: () => void;
  onAddDummyTask: () => void;
}

export default function ManagerDashboard({ tasks, onClearTasks, onAddDummyTask }: ManagerDashboardProps) {
  // Query Filters State
  const [selectedCompanyFilter, setSelectedCompanyFilter] = useState<string>('');
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('');
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Detailed modal inspector
  const [inspectedTask, setInspectedTask] = useState<MaintenanceTask | null>(null);

  // Derive unique dropdown fields for filter indexing
  const uniqueCompanies = Array.from(new Set(tasks.map(t => t.companyName)));
  const uniqueBranches = Array.from(new Set(
    tasks
      .filter(t => !selectedCompanyFilter || t.companyName === selectedCompanyFilter)
      .map(t => t.branchName)
  ));
  const uniqueStaff = Array.from(new Set(tasks.map(t => t.staffName)));

  // Filter Tasks list dynamically
  const filteredTasks = tasks.filter(task => {
    const matchesCompany = !selectedCompanyFilter || task.companyName === selectedCompanyFilter;
    const matchesBranch = !selectedBranchFilter || task.branchName === selectedBranchFilter;
    const matchesStaff = !selectedStaffFilter || task.staffName === selectedStaffFilter;
    
    const term = searchQuery.toLowerCase();
    const matchesSearch = !searchQuery || 
      task.id.toLowerCase().includes(term) ||
      task.assetName.toLowerCase().includes(term) ||
      (task.notes && task.notes.toLowerCase().includes(term)) ||
      task.staffName.toLowerCase().includes(term);

    return matchesCompany && matchesBranch && matchesStaff && matchesSearch;
  });

  // KPI Calculations
  const totalReports = tasks.length;
  const directSyncCount = tasks.filter(t => !t.isOfflineQueued).length;
  const offlineCacheCount = tasks.filter(t => t.isOfflineQueued).length;
  
  // Tasks breakdown by technician
  const technicianTally = tasks.reduce((acc, task) => {
    acc[task.staffName] = (acc[task.staffName] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className="space-y-6" id="manager-dashboard">
      
      {/* 1. TOP METRIC CARDS OVERVIEW (KPI BAR) */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4" id="kpi-grid">
        
        {/* KPI 1 */}
        <div className="bg-[#1E2025] p-5 rounded-2xl border border-white/10 text-white shadow-xl flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[10px] text-[#F27D26] font-extrabold tracking-wider uppercase block">TOTAL LAPORAN</span>
            <span className="text-3xl font-mono font-bold leading-none block">{totalReports}</span>
            <span className="text-[10px] text-slate-400 block">Sistem Monitoring ME</span>
          </div>
          <div className="bg-[#F27D26]/15 p-3 rounded-xl border border-[#F27D26]/20">
            <FileCheck className="w-5 h-5 text-[#F27D26]" />
          </div>
        </div>

        {/* KPI 2 */}
        <div className="bg-[#111216] p-5 rounded-2xl border border-white/10 text-white shadow-xl flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[10px] text-slate-400 font-extrabold tracking-wider uppercase block">DATABASE SINKRON</span>
            <span className="text-3xl font-mono font-bold text-emerald-400 leading-none block">{directSyncCount}</span>
            <span className="text-[10px] text-emerald-400 font-bold block">● Active Online Database</span>
          </div>
          <div className="bg-emerald-500/10 p-2.5 rounded-xl border border-emerald-500/20">
            <FileText className="w-5 h-5 text-emerald-400" />
          </div>
        </div>

        {/* KPI 3 */}
        <div className="bg-[#111216] p-5 rounded-2xl border border-white/10 text-white shadow-xl flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[10px] text-slate-400 font-extrabold tracking-wider uppercase block">ANTREAN BASEMENT</span>
            <span className={`text-3xl font-mono font-bold leading-none block ${offlineCacheCount > 0 ? 'text-[#F27D26]' : 'text-slate-300'}`}>{offlineCacheCount}</span>
            <span className="text-[10px] text-slate-550 block">Menunggu Sinyal / Sync</span>
          </div>
          <div className={`p-2.5 rounded-xl border ${offlineCacheCount > 0 ? 'bg-[#F27D26]/10 border-[#F27D26]/20 text-[#F27D26]' : 'bg-[#0A0A0B] border-white/5 text-slate-500'}`}>
            <Clock className={`w-5 h-5 ${offlineCacheCount > 0 ? 'animate-pulse text-amber-400' : 'text-slate-500'}`} />
          </div>
        </div>

        {/* KPI 4 */}
        <div className="bg-[#111216] p-5 rounded-2xl border border-white/10 text-white shadow-xl flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[10px] text-slate-400 font-extrabold tracking-wider uppercase block">AKTIVITAS STAF</span>
            <div className="flex gap-2.5 pt-1">
              {['Danang', 'Triyono', 'Rayana'].map(tech => (
                <div key={tech} className="text-center">
                  <span className="text-[#F27D26] font-mono font-bold text-sm block">
                    {technicianTally[tech] || 0}
                  </span>
                  <span className="text-[9px] text-slate-450 block tracking-tight font-medium">{tech}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="bg-white/5 p-2.5 rounded-xl border border-white/10 text-slate-300">
            <User className="w-5 h-5" />
          </div>
        </div>

      </div>

      {/* 2. DYNAMIC FILTERS TOOLBAR */}
      <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm space-y-4" id="filters-toolbar">
        <div className="flex items-center justify-between pb-3 border-b border-indigo-50">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-indigo-600" />
            <h4 className="font-mono text-xs font-bold text-slate-800 tracking-wider">FILTER MONITORING PAK JUPRI</h4>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onAddDummyTask}
              className="text-[10px] font-bold text-indigo-700 hover:text-white hover:bg-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg px-2.5 py-1.5 transition flex items-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3 h-3 text-indigo-600" />
              <span>Suntik Laporan Simulasi</span>
            </button>
            <button
              onClick={onClearTasks}
              className="text-[10px] font-bold text-rose-700 hover:text-white hover:bg-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 transition flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Bersihkan Monitor</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5" id="filter-selectors">
          {/* Company Filter Dropdown */}
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Perusahaan:</span>
            <select
              value={selectedCompanyFilter}
              onChange={(e) => {
                setSelectedCompanyFilter(e.target.value);
                setSelectedBranchFilter(''); // Reset branch dependent
              }}
              className="w-full text-xs font-medium border border-slate-200 bg-slate-50 hover:bg-white focus:bg-white px-3 py-2 rounded-xl text-slate-700 focus:outline-none focus:border-indigo-500"
            >
              <option value="">Semua Perusahaan</option>
              {uniqueCompanies.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* Branch Filter Dropdown (dependent) */}
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Cabang:</span>
            <select
              value={selectedBranchFilter}
              onChange={(e) => setSelectedBranchFilter(e.target.value)}
              className="w-full text-xs font-medium border border-slate-200 bg-slate-50 hover:bg-white focus:bg-white px-3 py-2 rounded-xl text-slate-700 focus:outline-none focus:border-indigo-500"
            >
              <option value="">Semua Cabang</option>
              {uniqueBranches.map(b => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>

          {/* Technician Staff filter */}
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Teknisi Lapangan:</span>
            <select
              value={selectedStaffFilter}
              onChange={(e) => setSelectedStaffFilter(e.target.value)}
              className="w-full text-xs font-medium border border-slate-200 bg-slate-50 hover:bg-white focus:bg-white px-3 py-2 rounded-xl text-slate-700 focus:outline-none focus:border-indigo-500"
            >
              <option value="">Semua Staff</option>
              {uniqueStaff.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {/* Text input search */}
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Cari Aset/Laporan ID:</span>
            <div className="relative">
              <input
                type="text"
                placeholder="Cari kata kunci..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full text-xs font-medium border border-slate-200 bg-slate-50 hover:bg-white focus:bg-white pl-8 pr-3 py-2 rounded-xl text-slate-700 focus:outline-none focus:border-indigo-500"
              />
              <Search className="w-3.5 h-3.5 text-slate-450 absolute left-2.5 top-2.5" />
            </div>
          </div>
        </div>
      </div>

      {/* 3. REPORT LIST TABLE FIELD FEED */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden" id="tasks-table-card">
        {filteredTasks.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold uppercase tracking-wider text-[10px] font-mono select-none">
                  <th className="py-3 px-4">ID / Waktu</th>
                  <th className="py-3 px-4">Teknisi</th>
                  <th className="py-3 px-4">Perusahaan & Cabang</th>
                  <th className="py-3 px-4">Nama Aset</th>
                  <th className="py-3 px-4">Status & Sinyal</th>
                  <th className="py-3 px-4 text-center">Buka Bukti</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredTasks.map((task) => (
                  <tr 
                    key={task.id} 
                    className="hover:bg-slate-50/75 transition duration-150"
                  >
                    {/* ID & Date Column */}
                    <td className="py-3.5 px-4 font-mono space-y-0.5">
                      <span className="font-bold text-indigo-700 flex items-center gap-1">
                        <FileText className="w-3.5 h-3.5" />
                        {task.id}
                      </span>
                      <span className="text-[10px] text-slate-400 flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-300" />
                        {task.timestamp}
                      </span>
                    </td>

                    {/* Staff technician Column */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-indigo-50 text-indigo-650 flex items-center justify-center font-bold font-mono text-[10px]">
                          {task.staffName[0]}
                        </div>
                        <span className="font-bold text-slate-800">{task.staffName}</span>
                      </div>
                    </td>

                    {/* Company Column */}
                    <td className="py-3.5 px-4 max-w-[200px] truncate space-y-0.5" title={`${task.companyName} (${task.branchName})`}>
                      <span className="font-bold text-slate-800 block text-[11px] truncate">{task.companyName}</span>
                      <span className="inline-flex items-center gap-1 text-[9px] bg-slate-100 px-1.5 py-0.5 rounded-full text-slate-500 font-extrabold font-mono">
                        <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                        {task.branchName}
                      </span>
                    </td>

                    {/* Asset Name text column */}
                    <td className="py-3.5 px-4 max-w-[220px] truncate font-medium text-slate-800" title={task.assetName}>
                      {task.assetName}
                    </td>

                    {/* Status & Signal Column */}
                    <td className="py-3.5 px-4 space-y-1">
                      <span className="inline-flex items-center bg-emerald-50 text-emerald-800 border border-emerald-150 rounded-full px-2 py-0.5 font-bold text-[9px] uppercase">
                        {task.status}
                      </span>
                      
                      {/* Sync tracking indicator */}
                      <div>
                        {task.isOfflineQueued ? (
                          <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-800 px-1.5 py-0.5 rounded-md text-[9px] font-bold border border-amber-200">
                            Ke-Cache Offline
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-900 px-1.5 py-0.5 rounded-md text-[9px] font-bold border border-indigo-150">
                            Sinkron Google Sheet
                          </span>
                        )}
                      </div>
                    </td>

                    {/* View Details clickable triggers */}
                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={() => setInspectedTask(task)}
                        className="p-1 px-3 bg-fuchsia-50 hover:bg-indigo-600 hover:text-white border border-fuchsia-100 rounded-lg text-indigo-650 font-bold transition text-[10px] inline-flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Detail</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2" id="dashboard-empty">
            <Inbox className="w-12 h-12 text-slate-200" id="inbox-icon" />
            <h5 className="font-bold text-sm text-slate-700">Tidak Ada Laporan Ditemukan</h5>
            <p className="text-xs max-w-sm">
              Cobalah sesuaikan filter penyaringan atau tambahkan laporan pemeliharaan baru dari simulator telepon di samping kiri!
            </p>
          </div>
        )}
      </div>

      {/* 4. DETAILS REPORT VERIFICATION PANEL (MODAL DETAIL INSPECTOR) */}
      {inspectedTask && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-100 animate-fade-in" id="inspected-modal">
          <div className="bg-white rounded-3xl overflow-hidden max-w-2xl w-full border border-slate-150 shadow-2xl flex flex-col max-h-[90vh]">
            
            {/* Modal Header bar */}
            <div className="bg-indigo-950 text-white p-5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="bg-indigo-850 p-2 rounded-xl border border-indigo-750">
                  <FileText className="text-amber-400 w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-mono text-sm font-black leading-none">LAPORAN DETAIL ID: {inspectedTask.id}</h3>
                  <span className="text-[10px] text-slate-300">Waktu Kunjungan: {inspectedTask.timestamp} WIB</span>
                </div>
              </div>
              <button
                onClick={() => setInspectedTask(null)}
                className="bg-white/10 hover:bg-white/20 text-slate-100 rounded-full font-bold w-8 h-8 flex items-center justify-center transition focus:outline-none"
              >
                ×
              </button>
            </div>

            {/* Modal Scrollable Contents */}
            <div className="p-6 space-y-5 overflow-y-auto flex-1">
              
              {/* Info grid */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-205 text-xs">
                <div>
                  <span className="text-slate-400 block font-medium uppercase text-[9px] mb-0.5">TEKNISI</span>
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-indigo-600" />
                    {inspectedTask.staffName}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium uppercase text-[9px] mb-0.5">PERUSAHAAN</span>
                  <span className="font-bold text-slate-800 flex items-center gap-1.5 truncate" title={inspectedTask.companyName}>
                    <Building2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    {inspectedTask.companyName}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium uppercase text-[9px] mb-0.5">CABANG / BRANCH</span>
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-indigo-600" />
                    {inspectedTask.branchName}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 block font-medium uppercase text-[9px] mb-0.5">NAMA ASET PEMELIHARAAN</span>
                  <span className="font-bold text-slate-800 block text-indigo-900 border-l-2 border-indigo-600 pl-2 leading-none py-1">
                    {inspectedTask.assetName}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium uppercase text-[9px] mb-0.5">STATUS KERJA</span>
                  <span className="inline-flex items-center bg-emerald-50 text-emerald-800 font-extrabold px-1.5 py-0.5 rounded text-[10px] border border-emerald-150">
                    {inspectedTask.status}
                  </span>
                </div>
              </div>

              {/* Action Description */}
              {inspectedTask.notes ? (
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Catatan Tindakan Pemeliharaan:</span>
                  <div className="bg-indigo-50/50 rounded-xl p-3.5 border border-indigo-100 text-xs text-slate-700 leading-normal whitespace-pre-wrap font-medium">
                    {inspectedTask.notes}
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Catatan Tindakan Pemeliharaan:</span>
                  <span className="text-xs text-slate-400 italic">Tidak ada deskripsi tambahan yang dicatat oleh teknisi.</span>
                </div>
              )}

              {/* Photos & Signatures Side-by-Side preview layout */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                
                {/* Visual Bukti Watermasked (Columns 7) */}
                <div className="md:col-span-7 space-y-1.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Bukti Foto Resmi (Watermarked):</span>
                  <div className="bg-slate-100 border border-slate-205 rounded-xl overflow-hidden aspect-video relative flex items-center justify-center">
                    {inspectedTask.imageBase64 && inspectedTask.imageBase64.startsWith('http') ? (
                      <img 
                        src={inspectedTask.imageBase64} 
                        alt="Task Proof" 
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : inspectedTask.imageBase64 && inspectedTask.imageBase64.startsWith('data:image') ? (
                      <img 
                        src={inspectedTask.imageBase64} 
                        alt="Task Base64" 
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      // Dummy visual representing offline placeholder
                      <div className="text-center p-4" id="dummy-placeholder">
                        <Sparkles className="w-8 h-8 text-indigo-400 mx-auto mb-1 animate-spin" />
                        <span className="text-[10px] text-slate-500 font-mono block">LIVE CAPTURE MOCK WATERMARK ACTIVE</span>
                        <div className="text-[9px] text-emerald-600 font-bold font-mono mt-1 px-2 py-0.5 bg-emerald-50 border border-emerald-100 rounded inline-block">
                          COORDS: {inspectedTask.latitude}, {inspectedTask.longitude}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Signature Panel (Columns 5) */}
                <div className="md:col-span-5 space-y-1.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Tanda Tangan Elektronik:</span>
                  <div className="bg-slate-50 border border-slate-205 rounded-xl aspect-[2/1] md:aspect-auto md:h-[135px] flex items-center justify-center p-3 relative bg-clip-border">
                    {inspectedTask.signatureBase64 && inspectedTask.signatureBase64.startsWith('data:image') ? (
                      <img 
                        src={inspectedTask.signatureBase64} 
                        alt="Signature Proof" 
                        className="max-h-full max-w-full object-contain"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="text-center text-slate-400" id="stub-signature">
                        <Inbox className="w-6 h-6 text-slate-300 mx-auto mb-1" />
                        <span className="text-[10px] italic">Verified Ink Signature</span>
                        <span className="text-[9px] font-mono block text-indigo-600 mt-1">/{inspectedTask.staffName}-Verified/</span>
                      </div>
                    )}
                  </div>
                </div>

              </div>

              {/* Geographic HUD indicator */}
              <div className="bg-amber-50 rounded-2xl p-3.5 border border-amber-250 flex items-center gap-3 text-xs">
                <Navigation className="w-5 h-5 text-amber-600 shrink-0" />
                <div>
                  <span className="font-bold text-amber-800 block">Koordinat Geolokasi Terverifikasi Watermark</span>
                  <p className="text-[11px] text-amber-700 font-medium">
                    Latitude: {inspectedTask.latitude} | Longitude: {inspectedTask.longitude} — Teknisi melakukan submit dengan rujukan pancar verifikasi.
                  </p>
                </div>
              </div>

            </div>

            {/* Modal Bottom toolbar */}
            <div className="bg-slate-50 p-4 border-t border-slate-100 flex items-center justify-between shrink-0">
              <span className="text-[10px] font-mono font-medium text-slate-400 uppercase">
                {inspectedTask.isOfflineQueued ? "Sync State: Pending Cloud Transfer" : "Sync State: 100% Sync'd to Sheets API"}
              </span>
              <button
                onClick={() => setInspectedTask(null)}
                className="bg-indigo-900 text-white hover:bg-slate-900 px-5 py-1.5 rounded-xl text-xs font-bold transition focus:outline-none"
              >
                Selesai
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
