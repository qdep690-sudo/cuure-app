const configuredApiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL;

export const API_BASE_URL =
  configuredApiBaseUrl ?? "http://3.111.58.90/api";

export const API_ROOT_URL = API_BASE_URL.replace(/\/api\/?$/, "");