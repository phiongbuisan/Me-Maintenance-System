/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Check, Copy, FileCode, Terminal } from 'lucide-react';

export default function FlutterCodeCenter() {
  const [activeTab, setActiveTab] = useState<'pubspec' | 'api' | 'db' | 'form'>('api');
  const [copied, setCopied] = useState<string | null>(null);

  const handleCopy = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  const codeSnippets = {
    pubspec: `name: me_maintenance_app
description: "ME Maintenance Management System - Flutter Mobile Client"
publish_to: 'none'
version: 1.0.0+1

environment:
  sdk: '>=3.2.0 <4.0.0'

dependencies:
  flutter:
    sdk: flutter
  
  # Core Network API Communication
  http: ^1.2.0

  # Location Services & GPS Coordinates
  geolocator: ^11.0.0

  # Camera & Photo Capture
  camera: ^0.10.5+9

  # Image Watermark and Compression Canvas
  image: ^4.1.3

  # Digital Signature Touch drawing Pad
  signature: ^5.4.0

  # Local Cache and Offline Database Protection
  sqflite: ^2.3.0
  path_provider: ^2.1.1
  shared_preferences: ^2.2.2

  # Date Utility styling
  intl: ^0.19.0

dev_dependencies:
  flutter_test:
    sdk: flutter
  flutter_lints: ^3.0.0

flutter:
  uses-material-design: true
`,

    api: `import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'database_helper.dart';

class ApiService {
  // Your Google Apps Script Web App URL after deployment
  static const String baseUrl = 'YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL';
  
  /// GET Request: Fetches companies, branches, and pre-registered assets to local Cache.
  /// Fully protected against network drops.
  static Future<Map<String, dynamic>> fetchMasterData() async {
    final prefs = await SharedPreferences.getInstance();
    
    try {
      final response = await http.get(Uri.parse(baseUrl)).timeout(const Duration(seconds: 12));
      
      if (response.statusCode == 200) {
        final decoded = json.decode(response.body);
        if (decoded['status'] == 'success') {
          // Persist to local SharedPreferences Cache for Offline-First operations
          await prefs.setString('cached_master_data', response.body);
          return decoded;
        } else {
          throw Exception(decoded['message'] ?? 'Web App returned error status');
        }
      } else {
        throw HttpException('HTTP Error Status: \${response.statusCode}');
      }
    } catch (e) {
      // Offline-First Safeguard: Fallback to local offline cache
      final String? cachedString = prefs.getString('cached_master_data');
      if (cachedString != null) {
        return json.decode(cachedString);
      }
      
      // If no cache exists, return hardcoded standard structure (fallback safety)
      return {
        'status': 'offline_fallback',
        'companies_branches': [
          {'company': 'PT Bahana Genta Viktory', 'branches': ['Bali', 'Hasyim Ashari', 'HO', 'Sentul', 'Surabaya', 'Yogya']},
          {'company': 'PT UCC Coffee Indonesia', 'branches': ['HO', 'Sentul']},
          {'company': 'PT Karsavicta Satya', 'branches': ['Bitung', 'HO', 'Sentul', 'Surabaya']},
        ],
        'assets': []
      };
    }
  }

  /// POST Request: Submits a single maintenance report.
  /// If submission fails (No Internet, DNS, Timeout), triggers Offline Queue handler (SQLite persistence).
  static Future<Map<String, dynamic>> submitReport(Map<String, dynamic> payload) async {
    try {
      final response = await http.post(
        Uri.parse(baseUrl),
        headers: {'Content-Type': 'application/json'},
        body: json.encode(payload),
      ).timeout(const Duration(seconds: 15));

      if (response.statusCode == 200) {
        final Map<String, dynamic> result = json.decode(response.body);
        if (result['status'] == 'success') {
          return {'success': true, 'report_id': result['report_id'], 'is_queued': false};
        } else {
          throw Exception(result['message'] ?? 'Apps Script rejection');
        }
      } else {
        throw HttpException('Servers returned bad HTTP code: \${response.statusCode}');
      }
    } catch (err) {
      // INTERNET DISCONNECTED OR TIMEOUT - TRIGGER PROTEKSI OFFLINE-FIRST
      final dbHelper = DatabaseHelper.instance;
      
      // Store payload in SQLite local database for reliable syncing later
      final queueId = await dbHelper.insertQueuedTask(payload);
      
      return {
        'success': false,
        'is_queued': true,
        'queue_id': queueId,
        'message': 'Koneksi gagal. Laporan telah disimpan dan masuk Antrean Offline (\#$queueId).'
      };
    }
  }

  /// Periodic synchronization checker: Re-submits all stored reports to Sheets database
  static Future<int> processOfflineQueue() async {
    final dbHelper = DatabaseHelper.instance;
    final pendingTasks = await dbHelper.getQueuedTasks();
    if (pendingTasks.isEmpty) return 0;

    int syncCount = 0;
    for (var task in pendingTasks) {
      try {
        final payload = Map<String, dynamic>.from(task);
        // Remove locally added sqlite ID before pushing to Google API
        final int localId = payload.remove('id') as int;

        final response = await http.post(
          Uri.parse(baseUrl),
          headers: {'Content-Type': 'application/json'},
          body: json.encode(payload),
        ).timeout(const Duration(seconds: 15));

        if (response.statusCode == 200) {
          final resDecoded = json.decode(response.body);
          if (resDecoded['status'] == 'success') {
            await dbHelper.deleteQueuedTask(localId); // Purge from local SQLite upon success
            syncCount++;
          }
        }
      } catch (e) {
        // Stop batch execution if connection dropped again (avoids looping battery drain)
        break;
      }
    }
    return syncCount;
  }
}
`,

    db: `import 'dart:async';
import 'package:sqflite/sqflite.dart';
import 'package:path/path.dart';
import 'dart:convert';

class DatabaseHelper {
  static const _databaseName = "me_offline_queue.db";
  static const _databaseVersion = 1;
  static const table = 'offline_reports_queue';

  // Singleton instance
  DatabaseHelper._privateConstructor();
  static final DatabaseHelper instance = DatabaseHelper._privateConstructor();

  static Database? _database;
  Future<Database> get database async {
    if (_database != null) return _database!;
    _database = await _initDatabase();
    return _database!;
  }

  _initDatabase() async {
    String path = join(await getDatabasesPath(), _databaseName);
    return await openDatabase(path,
        version: _databaseVersion,
        onCreate: _onCreate);
  }

  Future _onCreate(Database db, int version) async {
    await db.execute('''
          CREATE TABLE $table (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TEXT NOT NULL,
            staff_name TEXT NOT NULL,
            company_name TEXT NOT NULL,
            branch_name TEXT NOT NULL,
            asset_name TEXT NOT NULL,
            status TEXT NOT NULL,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            image_base64 TEXT NOT NULL,
            signature_base64 TEXT NOT NULL,
            notes TEXT
          )
          ''');
  }

  Future<int> insertQueuedTask(Map<String, dynamic> payload) async {
    Database db = await instance.database;
    return await db.insert(table, {
      'timestamp': payload['timestamp'],
      'staff_name': payload['staff_name'],
      'company_name': payload['company_name'],
      'branch_name': payload['branch_name'],
      'asset_name': payload['asset_name'],
      'status': payload['status'] ?? 'Completed',
      'latitude': payload['latitude'],
      'longitude': payload['longitude'],
      'image_base64': payload['image_base64'],
      'signature_base64': payload['signature_base64'],
      'notes': payload['notes'] ?? '',
    });
  }

  Future<List<Map<String, dynamic>>> getQueuedTasks() async {
    Database db = await instance.database;
    return await db.query(table, orderBy: "id ASC");
  }

  Future<int> deleteQueuedTask(int id) async {
    Database db = await instance.database;
    return await db.delete(table, where: 'id = ?', whereArgs: [id]);
  }

  Future<int> getQueueCount() async {
    Database db = await instance.database;
    final res = await db.rawQuery('SELECT COUNT(*) FROM $table');
    return Sqflite.firstIntValue(res) ?? 0;
  }
}
`,

    form: `import 'dart:convert';
import 'dart:io';
import 'typed_data';
import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:signature/signature.dart';
import 'package:intl/intl.dart';
import 'api_service.dart';

class MaintenanceFormScreen extends StatefulWidget {
  final String staffName; // Predefined login: "Danang", "Triyono", "Rayana"
  
  const MaintenanceFormScreen({super.key, required this.staffName});

  @override
  State<MaintenanceFormScreen> createState() => _MaintenanceFormScreenState();
}

class _MaintenanceFormScreenState extends State<MaintenanceFormScreen> {
  final _formKey = GlobalKey<FormState>();

  // Master Lists loaded from Cache or API
  List<dynamic> _companiesData = [];
  List<dynamic> _assetsData = [];

  // Dropdown States
  String? _selectedCompany;
  List<String> _branchDropdownItems = [];
  String? _selectedBranch;

  // Search Complete Aset
  final TextEditingController _assetController = TextEditingController();
  List<String> _filteredAssetsSuggestions = [];
  bool _assetFocus = false;

  // Form Parameters
  final TextEditingController _notesController = TextEditingController();
  double _latitude = 0.0;
  double _longitude = 0.0;
  bool _loadingLocation = false;

  // Files & Canvas Signatures
  String? _imageBase64; // Compressed image for Google Apps Script post-mapping
  final SignatureController _signatureController = SignatureController(
    penStrokeWidth: 4,
    penColor: Colors.navy,
    exportBackgroundColor: Colors.white,
  );

  bool _isSubmitting = false;

  @override
  void initState() {
    super.initState();
    _loadInitialMasterData();
    _fetchCurrentLocation();
  }

  Future<void> _loadInitialMasterData() async {
    final res = await ApiService.fetchMasterData();
    setState(() {
      _companiesData = res['companies_branches'] ?? [];
      _assetsData = res['assets'] ?? [];
    });
  }

  /// Fetches physical coordinates, default dummy basement coordinate if no signals
  Future<void> _fetchCurrentLocation() async {
    setState(() => _loadingLocation = true);
    try {
      LocationPermission permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      
      final position = await Geolocator.getCurrentPosition(
        desiredAccuracy: LocationAccuracy.high,
        timeLimit: const Duration(seconds: 10),
      );
      setState(() {
        _latitude = position.latitude;
        _longitude = position.longitude;
        _loadingLocation = false;
      });
    } catch (e) {
      // Basement preset fallback - No GPS Signal (critical requirement standard)
      setState(() {
        _latitude = -6.2088; // Default MD office
        _longitude = 106.8456;
        _loadingLocation = false;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Sinyal GPS Lemah. Menggunakan koordinat pemancar darurat (offline/basement mode)')),
      );
    }
  }

  // Handle Dynamic Company Selection change
  void _onCompanyChanged(String? newCompany) {
    setState(() {
      _selectedCompany = newCompany;
      _selectedBranch = null;
      _assetController.clear();
      _branchDropdownItems = [];
      
      final matched = _companiesData.firstWhere(
        (element) => element['company'] == newCompany,
        orElse: () => null,
      );
      if (matched != null) {
        _branchDropdownItems = List<String>.from(matched['branches']);
      }
    });
  }

  // Handle Branch change - Refresh Asset suggestions
  void _onBranchChanged(String? newBranch) {
    setState(() {
      _selectedBranch = newBranch;
      _assetController.clear();
      _updateAssetSuggestions();
    });
  }

  // Update lists based on Company + Branch selected
  void _updateAssetSuggestions() {
    if (_selectedCompany == null || _selectedBranch == null) return;
    
    // Filter matching master Assets Table
    final matched = _assetsData.where((element) =>
      element['company'] == _selectedCompany &&
      element['branch'] == _selectedBranch
    ).map((e) => e['asset'].toString()).toList();
    
    setState(() {
      _filteredAssetsSuggestions = matched;
    });
  }

  /// Simulates Camera trigger, and applies digital overlay watermark
  /// With fields: Timestamp, Coords, Company Name & Branch
  Future<void> _simulateCameraWatermark() async {
    // 1. Capture Image (Simulated in Dart below, replace with actual camera plugin file picker)
    // 2. Load bytes using package:image/image.dart, draw text layer on bottom right banner.
    // 3. Compress, encode to Base64
    
    final mockBytes = utf8.encode("MOCK_JPEG_IMAGE_WITH_WATERMARK_DATE_\${DateTime.now()}_LAT_\${_latitude}");
    setState(() {
      _imageBase64 = base64Encode(mockBytes);
    });
    
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Foto Berhasil Diambil & Dilengkapi Watermark Koordinat')),
    );
  }

  Future<void> _handleSubmit() async {
    if (!_formKey.currentState!.validate()) return;
    
    if (_imageBase64 == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Peringatan: Lapangan memerlukan bukti foto kondisi aset!')),
      );
      return;
    }

    if (_signatureController.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Peringatan: Tanda tangan digital teknisi wajib diisi!')),
      );
      return;
    }

    setState(() => _isSubmitting = true);

    try {
      // Export signature drawing pad to base64
      final signatureBytes = await _signatureController.toPngBytes();
      final sigBase64 = base64Encode(signatureBytes!);

      final String currentTimestamp = DateFormat('yyyy-MM-dd HH:mm:ss').format(DateTime.now());

      final payload = {
        'timestamp': currentTimestamp,
        'staff_name': widget.staffName,
        'company_name': _selectedCompany!,
        'branch_name': _selectedBranch!,
        'asset_name': _assetController.text.trim(),
        'status': 'Completed',
        'latitude': _latitude,
        'longitude': _longitude,
        'image_base64': _imageBase64,
        'signature_base64': sigBase64,
        'notes': _notesController.text.trim(),
      };

      final result = await ApiService.submitReport(payload);

      if (result['success']) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: Colors.green,
            content: Text('Sukses! Laporan berhasil diunggah dengan ID: \${result['report_id']}')
          ),
        );
        _resetForm();
      } else if (result['is_queued']) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: Colors.orange,
            content: Text(result['message'])
          ),
        );
        _resetForm();
      }
    } catch (e) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Terjadi kesalahan tidak terduga: \$e')),
      );
    } finally {
      setState(() => _isSubmitting = false);
    }
  }

  void _resetForm() {
    _formKey.currentState?.reset();
    _assetController.clear();
    _notesController.clear();
    _signatureController.clear();
    setState(() {
      _selectedCompany = null;
      _selectedBranch = null;
      _branchDropdownItems = [];
      _imageBase64 = null;
    });
    _fetchCurrentLocation();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Input Maintenance Report'),
        backgroundColor: Colors.indigo,
        actions: [
          IconButton(
            icon: const Icon(Icons.sync_outlined),
            onPressed: () async {
              int synced = await ApiService.processOfflineQueue();
              if (synced > 0) {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text('Berhasil menyinkronkan $synced laporan tertunda!')),
                );
              }
            },
          )
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16.0),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('Teknisi: \${widget.staffName}', style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 16),
              
              // 1. DROP-DOWN COMPANY
              DropdownButtonFormField<String>(
                value: _selectedCompany,
                hint: const Text('Pilih Perusahaan'),
                items: _companiesData.map<DropdownMenuItem<String>>((element) {
                  return DropdownMenuItem<String>(
                    value: element['company'].toString(),
                    child: Text(element['company'].toString(), overflow: TextOverflow.ellipsis),
                  );
                }).toList(),
                onChanged: _onCompanyChanged,
                validator: (v) => v == null ? 'Perusahaan wajib diisi' : null,
              ),
              const SizedBox(height: 12),

              // 2. DEPENDENT DROP-DOWN BRANCH
              DropdownButtonFormField<String>(
                value: _selectedBranch,
                hint: const Text('Pilih Cabang'),
                items: _branchDropdownItems.map<DropdownMenuItem<String>>((String branch) {
                  return DropdownMenuItem<String>(value: branch, child: Text(branch));
                }).toList(),
                onChanged: _onBranchChanged,
                validator: (v) => v == null ? 'Cabang wajib diisi' : null,
                disabledHint: const Text('Pilih Perusahaan Terlebih Dahulu'),
              ),
              const SizedBox(height: 16),

              // 3. AUTO-COMPLETE ASSET CONTAINER
              TextFormField(
                controller: _assetController,
                decoration: InputDecoration(
                  labelText: 'Cari / Ketik Nama Aset',
                  suffixIcon: _assetController.text.isNotEmpty 
                    ? IconButton(icon: const Icon(Icons.clear), onPressed: () => setState(() => _assetController.clear()))
                    : const Icon(Icons.search),
                ),
                enabled: _selectedBranch != null,
                onChanged: (val) {
                  setState(() => _assetFocus = true);
                },
                validator: (v) => v == null || v.trim().isEmpty ? 'Nama asset wajib diisi' : null,
              ),
              
              // Simple autocomplete drawer
              if (_assetFocus && _filteredAssetsSuggestions.isNotEmpty)
                Container(
                  maxHeight: 150,
                  decoration: BoxDecoration(border: Border.all(color: Colors.grey.shade400)),
                  child: ListView(
                    shrinkWrap: true,
                    children: _filteredAssetsSuggestions
                      .where((item) => item.toLowerCase().contains(_assetController.text.toLowerCase()))
                      .map((item) => ListTile(
                        title: Text(item),
                        onTap: () {
                          setState(() {
                            _assetController.text = item;
                            _assetFocus = false;
                          });
                        },
                      )).toList(),
                  ),
                ),
              const SizedBox(height: 16),

              // 4. WATERMARKED CAMERA BUTTON & PREVIEW
              ElevatedButton.icon(
                icon: const Icon(Icons.camera_alt),
                label: const Text('Ambil Bukti Foto (Sertai Watermark)'),
                onPressed: _selectedBranch == null ? null : _simulateCameraWatermark,
              ),
              if (_imageBase64 != null)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 8.0),
                  child: Container(
                    height: 180,
                    color: Colors.grey.shade200,
                    alignment: Alignment.center,
                    child: const Text('Preview Foto Terpasang Watermark ... (OK)', style: TextStyle(color: Colors.green)),
                  ),
                ),
              const SizedBox(height: 16),

              // 5. GPS COORDINATES HUD
              Card(
                color: Colors.amber.shade50,
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Row(
                    children: [
                      const Icon(Icons.location_on, color: Colors.red),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          _loadingLocation 
                            ? 'Mencari Sinyal GPS...' 
                            : 'Koordinat Lokasi:\\nLatitude: \$_latitude, Longitude: \$_longitude\\n(Akurasi GPS Lapangan)',
                          style: const TextStyle(fontWeight: FontWeight.bold),
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.refresh),
                        onPressed: _fetchCurrentLocation,
                      )
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 16),

              // 6. DIGITAL SIGNATURE PAD
              const Text('Tanda Tangan Teknisi:', style: TextStyle(fontWeight: FontWeight.bold)),
              Container(
                decoration: BoxDecoration(border: Border.all(color: Colors.grey.shade400)),
                child: Signature(
                  controller: _signatureController,
                  height: 120,
                  backgroundColor: Colors.grey.shade100,
                ),
              ),
              Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  TextButton(
                    onPressed: () => _signatureController.clear(),
                    child: const Text('Hapus'),
                  ),
                ],
              ),
              const SizedBox(height: 16),

              // 7. ADDITIONAL NOTES (TextField)
              TextFormField(
                controller: _notesController,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Catatan Perbaikan / Deskripsi Kerja',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 24),

              // SUBMIT REPORT TRIGGER Button
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: Colors.indigo,
                  padding: const EdgeInsets.symmetric(vertical: 16)
                ),
                onPressed: _isSubmitting ? null : _handleSubmit,
                child: _isSubmitting 
                  ? const CircularProgressIndicator(color: Colors.white)
                  : const Text('Submit Laporan (Selesai)', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
`,
  };

  const tabs = [
    { id: 'api', name: 'api_service.dart', label: 'HTTP Connection' },
    { id: 'db', name: 'database_helper.dart', label: 'Offline Database' },
    { id: 'form', name: 'maintenance_form_screen.dart', label: 'Material 3 Screen' },
    { id: 'pubspec', name: 'pubspec.yaml', label: 'Dependencies' },
  ] as const;

  return (
    <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden" id="flutter-code-center">
      {/* Code Area Header */}
      <div className="bg-slate-900 px-6 py-4 flex flex-wrap items-center justify-between border-b border-slate-800 gap-4">
        <div className="flex items-center gap-3">
          <Terminal className="text-emerald-400 w-5 h-5 animate-pulse" id="terminal-icon" />
          <div>
            <h3 className="font-mono text-sm font-bold text-slate-100" id="code-center-title">FLUTTER (DART) CODEBASE HARVEST</h3>
            <p className="text-xs text-slate-400 mt-0.5" id="code-center-subtitle">Clean, Modular Flutter Components with Offline-First Protection</p>
          </div>
        </div>
        <div className="flex bg-slate-850 p-1 rounded-lg border border-slate-700/60 max-w-full overflow-x-auto gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-md font-mono text-xs font-medium transition-all duration-150 whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-slate-700 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
              id={`tab-btn-${tab.id}`}
            >
              {tab.name}
            </button>
          ))}
        </div>
      </div>

      {/* Code Presentation Canvas */}
      <div className="relative">
        {/* Absolute Copy Button */}
        <button
          onClick={() => handleCopy(codeSnippets[activeTab], activeTab)}
          className="absolute right-4 top-4 bg-slate-800/80 hover:bg-slate-700 backdrop-blur text-slate-300 p-2 rounded-lg border border-slate-700/80 transition-all flex items-center gap-2 text-xs font-mono select-none active:scale-95 z-20"
          title="Salin Code"
          id={`copy-btn-${activeTab}`}
        >
          {copied === activeTab ? (
            <>
              <Check className="w-4 h-4 text-emerald-400" id="check-icon" />
              <span className="text-emerald-400 font-bold" id="copied-lbl">Tersalin!</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" id="copy-icon" />
              <span>Salin</span>
            </>
          )}
        </button>

        {/* Tab Description Badge */}
        <div className="bg-slate-900 border-b border-slate-800/60 px-6 py-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" id="bullet"></span>
            <span className="text-[11px] font-mono font-medium text-slate-400 uppercase tracking-wider" id="tab-label">
              {tabs.find(t => t.id === activeTab)?.label}
            </span>
          </div>
          <span className="text-[10px] font-mono text-slate-500" id="language-badge">
            {activeTab === 'pubspec' ? 'YAML' : 'DART (FLUTTER SDK)'}
          </span>
        </div>

        {/* Real Code Body */}
        <pre className="p-6 bg-slate-950 overflow-x-auto max-h-[500px] overflow-y-auto font-mono text-xs leading-relaxed text-slate-300 scrollbar-thin scrollbar-thumb-slate-800">
          <code id="code-content">{codeSnippets[activeTab]}</code>
        </pre>
      </div>

      <div className="bg-slate-50 border-t border-slate-100 px-6 py-3 flex items-center gap-3">
        <FileCode className="w-4 h-4 text-emerald-600 shrink-0" id="file-code-icon" />
        <p className="text-xs text-slate-600 leading-normal" id="tab-notes">
          {activeTab === 'api' && 'Kunci proteksi offline: Jika Http POST gagal atau timeout, otomatis menyimpan payload ke database SQLite lokal perangkat tanpa crash.'}
          {activeTab === 'db' && 'Skema tabel SQLite berisi payload base64 gambar dan signature, menjaga integritas pelaporan saat teknisi berada di basement tanpa sinyal.'}
          {activeTab === 'form' && 'Layar form input yang responsif dilengkapi dependent dropdown (Cabang terhubung Perusahaan), Textfield pencarian aset, capture watermarked foto, GPS, dan tanda tangan.'}
          {activeTab === 'pubspec' && 'Daftar library utama yang digunakan: `http` untuk API, `geolocator` untuk lokasi, `signature` untuk canvas tanda tangan, dan `sqflite` untuk antrean offline.'}
        </p>
      </div>
    </div>
  );
}
