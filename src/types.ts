/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface CompanyBranch {
  company: string;
  branches: string[];
}

export interface DefaultAsset {
  company: string;
  branch: string;
  assets: string[];
}

export interface MaintenanceTask {
  id: string;
  timestamp: string;
  staffName: string;
  companyName: string;
  branchName: string;
  assetName: string;
  status: 'Completed';
  latitude: number;
  longitude: number;
  imageBase64: string; // Compress image string base64
  signatureBase64: string; // Signature string base64
  notes?: string;
  isOfflineQueued: boolean;
  syncedAt?: string;
}

export interface WebAppSettings {
  appsScriptUrl: string;
  isSimulatedOffline: boolean;
}
