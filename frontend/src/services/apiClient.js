const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

export async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    const responseText = await response.text();
    let message = `Backend request failed (${response.status} ${response.statusText}).`;
    if (responseText) {
      try {
        const payload = JSON.parse(responseText);
        const detail = payload?.detail;
        if (typeof detail === "string") {
          message = detail;
        } else if (Array.isArray(detail)) {
          message = detail
            .map((item) => {
              const location = Array.isArray(item.loc)
                ? `${item.loc.join(".")}: `
                : "";
              return `${location}${item.msg || "Invalid value"}`;
            })
            .join("; ");
        }
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        message = responseText;
      }
    }
    throw new Error(message);
  }

  return response.json();
}

export function getBackendHealth() {
  return apiRequest('/health');
}
