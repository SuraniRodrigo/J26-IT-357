import { apiRequest } from './apiClient';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

export async function predictSupplyRisk(payload) {
  return apiRequest('/api/supply/predict', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getLatestSupplyRisk() {
  return apiRequest('/api/supply/latest-risk');
}

export async function getWeatherRouteRisk() {
  return apiRequest('/api/supply/weather-risk');
}

export async function getSupplyHistory(limit = 5) {
  return apiRequest(`/api/supply/history?limit=${limit}`);
}

/**
 * Download the supplier risk report in the requested format.
 * @param {'csv'|'pdf'} format - Export format. Defaults to 'csv'.
 * @param {'all'|'high'|'medium'|'low'} riskLevel - Optional risk level filter. Defaults to 'all'.
 */
export async function downloadSupplyRiskReport(format = 'csv', riskLevel = 'all') {
  const level = (riskLevel || 'all').toLowerCase();
  const response = await fetch(
    `${API_BASE_URL}/api/supply/export?format=${encodeURIComponent(format)}&risk_level=${encodeURIComponent(level)}`
  );
  if (!response.ok) {
    throw new Error(`Export failed: ${response.status}`);
  }
  const suffix = level === 'all' ? '' : `_${level}`;
  const blob = await response.blob();
  const downloadUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.setAttribute('download', `supplier_risk_report${suffix}.${format}`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(downloadUrl);
}

export async function downloadBatchCsvTemplate() {
  const response = await fetch(`${API_BASE_URL}/api/supply/batch-template`);
  if (!response.ok) {
    throw new Error(`Template download failed: ${response.status}`);
  }
  const blob = await response.blob();
  const downloadUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.setAttribute('download', 'sample_po_shipments.csv');
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(downloadUrl);
}

export async function uploadBatchSupplyCsv(file) {
  const formData = new FormData();
  formData.append('file', file);
  const response = await fetch(`${API_BASE_URL}/api/supply/predict-csv`, {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) {
    let detail = `Batch evaluation failed: ${response.status}`;
    try {
      const errJson = await response.json();
      if (errJson?.detail) detail = errJson.detail;
    } catch (_) {
      // ignore non-JSON error
    }
    throw new Error(detail);
  }
  return response.json();
}
