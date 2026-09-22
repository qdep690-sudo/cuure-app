const configuredApiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL;

// Normalize the API base URL - ensure it ends with /api and is absolute
function normalizeApiUrl(url: string): { baseUrl: string; rootUrl: string } {
  let normalized = url.trim();

  // Ensure it starts with http:// or https://
  if (!normalized.startsWith("http://") && !normalized.startsWith("https://")) {
    normalized = "https://" + normalized;
  }

  // Remove trailing slash
  normalized = normalized.replace(/\/$/, "");

  // If it doesn't end with /api, add it
  const baseUrl = normalized.endsWith("/api") ? normalized : `${normalized}/api`;

  // Root URL is without the /api suffix for use in some endpoints
  const rootUrl = baseUrl.replace(/\/api$/, "");

  return { baseUrl, rootUrl };
}

const { baseUrl: API_BASE_URL, rootUrl: API_ROOT_URL } = normalizeApiUrl(
  configuredApiBaseUrl ?? "https://api.cuurehealth.co.in/api"
);

export { API_BASE_URL, API_ROOT_URL };

// Log the configured URLs for debugging
if (typeof console !== "undefined" && process.env.NODE_ENV !== "production") {
  console.log("[API Config] BASE_URL:", API_BASE_URL);
  console.log("[API Config] ROOT_URL:", API_ROOT_URL);
}