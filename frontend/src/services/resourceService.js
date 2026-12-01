import { apiRequest } from "./apiClient";

export function listResources(kind) {
  return apiRequest(`/api/resources/${kind}`);
}

export function previewResourceCsv(kind, csvText) {
  return apiRequest(`/api/resources/${kind}/preview`, {
    method: "POST",
    headers: { "Content-Type": "text/csv" },
    body: csvText,
  });
}

export function importResourceRecords(kind, records) {
  return apiRequest(`/api/resources/${kind}/import`, {
    method: "POST",
    body: JSON.stringify({ records }),
  });
}
