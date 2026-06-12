/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CompanyBranch, DefaultAsset, MaintenanceTask } from '../types';

export const companiesBranches: CompanyBranch[] = [
  {
    company: "PT Bahana Genta Viktory",
    branches: ["Bali", "Hasyim Ashari", "HO", "Sentul", "Surabaya", "Yogya"]
  },
  {
    company: "PT Bahana Gourmet Indonesia",
    branches: ["Bali", "Bitung", "Tanah Abang"]
  },
  {
    company: "PT Buana Kreasi Semesta",
    branches: ["Tanah Abang"]
  },
  {
    company: "PT Cipta Artha Victory",
    branches: ["Tanah Abang"]
  },
  {
    company: "PT Karsavicta Satya",
    branches: ["Bitung", "HO", "Sentul", "Surabaya"]
  },
  {
    company: "PT Tirta Anugerah Selamanya",
    branches: ["HO", "Sentul"]
  },
  {
    company: "PT UCC Coffee Indonesia",
    branches: ["HO", "Sentul"]
  }
];

// Predefined assets matching Perusahaan + Cabang.
// Used for the technician's Auto-complete field.
export const defaultAssets: DefaultAsset[] = [
  {
    company: "PT Bahana Genta Viktory",
    branch: "HO",
    assets: [
      "Genset Perkins 150kVA - Ruang Genset Barat",
      "Main Distribution Panel (MDP) Lantai Dasar",
      "Chiller Room Cold Storage B1",
      "Lift Motor Room Utama",
      "Pompa Transfer Air Bersih (Grundfos)",
      "AC Central Gedung Utama"
    ]
  },
  {
    company: "PT Bahana Genta Viktory",
    branch: "Bali",
    assets: [
      "Chiller Cold Storage Bali Branch",
      "Genset Yanmar 50kVA",
      "Panel SDP Workshop Bali"
    ]
  },
  {
    company: "PT Bahana Genta Viktory",
    branch: "Sentul",
    assets: [
      "Water Heater Heatex 300L",
      "Main Panel SDP Pabrik Sentul",
      "Split Duct AC Unit 2"
    ]
  },
  {
    company: "PT UCC Coffee Indonesia",
    branch: "Sentul",
    assets: [
      "Roasting Machine Loring S35 - Roastery 1",
      "Espresso Machine La Marzocco Linea PB 3-Group",
      "Water Filtration Reverse Osmosis Pentair",
      "Grinder Mahlkonig EK43",
      "Main Compressor Pabrik (Screw Air)",
      "Dust Collector System"
    ]
  },
  {
    company: "PT UCC Coffee Indonesia",
    branch: "HO",
    assets: [
      "Espresso Machine Linea Mini HO",
      "Split AC Unit Ruang Boardroom",
      "Panel Penerangan HO"
    ]
  },
  {
    company: "PT Karsavicta Satya",
    branch: "Surabaya",
    assets: [
      "Genset Cummins 250kVA - Surabaya",
      "Air Compressor Atlas Copco",
      "Overhead Crane 5 Ton",
      "Water Pump Sump Pit Basement"
    ]
  },
  {
    company: "PT Tirta Anugerah Selamanya",
    branch: "Sentul",
    assets: [
      "Water Bottling Line Controller Panel",
      "Ozone Generator sterilizer",
      "Genset Mitsubishi 100kVA"
    ]
  }
];

// If no predefined asset covers the selection, standard default electrical assets are provided as generic recommendations
export const genericAssets = [
  "Main Panel listrik (SDP)",
  "Air Conditioner (AC) Split",
  "Genset Standby Emergency",
  "Pompa Air Transfer",
  "Sistem Pemadam Kebakaran (Fire Alarm Panel)",
  "Exhaust Fan Workshop",
  "Lampu Penerangan Highbay, Penerangan Area"
];

// Initial mock data simulating reports matching Danang, Triyono, and Rayana.
// This is shown on Manager Pak Jupri's feed instantly.
export const initialMockTasks: MaintenanceTask[] = [
  {
    id: "MT-101",
    timestamp: "2026-06-09 09:15:30",
    staffName: "Danang",
    companyName: "PT UCC Coffee Indonesia",
    branchName: "Sentul",
    assetName: "Roasting Machine Loring S35 - Roastery 1",
    status: "Completed",
    latitude: -6.5894,
    longitude: 106.8837,
    imageBase64: "MOCK_IMAGE_DATA_LORING_ROASTER",
    signatureBase64: "MOCK_SIGNATURE_DANANG",
    notes: "Melakukan pembersihan burner chamber, pengecekan tekanan gas (normal 20 mbar), dan pelumasan bearing drum utama. Mesin berjalan mulus pasca maintenance.",
    isOfflineQueued: false,
    syncedAt: "2026-06-09 09:17:10"
  },
  {
    id: "MT-102",
    timestamp: "2026-06-09 10:30:15",
    staffName: "Triyono",
    companyName: "PT Bahana Genta Viktory",
    branchName: "HO",
    assetName: "Genset Perkins 150kVA - Ruang Genset Barat",
    status: "Completed",
    latitude: -6.1824,
    longitude: 106.8291,
    imageBase64: "MOCK_IMAGE_DATA_PERKINS_GENSET",
    signatureBase64: "MOCK_SIGNATURE_TRIYONO",
    notes: "Pengecekan rutin level oli mesin (OK), air radiator full, tegangan baterai start 25.4V (OK). Melakukan warming-up genset selama 15 menit tanpa beban. Parameter normal.",
    isOfflineQueued: false,
    syncedAt: "2026-06-09 10:32:00"
  },
  {
    id: "MT-103",
    timestamp: "2026-06-08 15:45:00",
    staffName: "Rayana",
    companyName: "PT Karsavicta Satya",
    branchName: "Surabaya",
    assetName: "Air Compressor Atlas Copco",
    status: "Completed",
    latitude: -7.2575,
    longitude: 112.7521,
    imageBase64: "MOCK_IMAGE_DATA_COMPRESSOR",
    signatureBase64: "MOCK_SIGNATURE_RAYANA",
    notes: "Mengganti filter udara yang kotor, membuang air kondensat dari air receiver tank. Tekanan discharge stabil di 7.8 bar.",
    isOfflineQueued: false,
    syncedAt: "2026-06-08 15:52:12"
  }
];
