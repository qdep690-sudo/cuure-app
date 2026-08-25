const configuredApiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL;

export const API_BASE_URL =
  configuredApiBaseUrl ?? "https://api.cuurehealth.co.in/api";

export const API_ROOT_URL = API_BASE_URL.replace(/\/api\/?$/, "");