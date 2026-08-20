import { API_BASE_URL, API_ROOT_URL } from "./apiConfig";
import { logger } from "../utils/logger";

const API_HEALTH_URL = `${API_ROOT_URL}/api/health`;

let configLogged = false;

const duplicateApiPath = (url: string) => /\/api\/api(?:\/|\?|$)/.test(url);

export const logApiConfigOnce = () => {
  if (configLogged) return;
  configLogged = true;

  const configuredApiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  logger.info("api-config", "Resolved API configuration", {
    EXPO_PUBLIC_API_BASE_URL: configuredApiBaseUrl ?? "<undefined>",
    API_BASE_URL,
    API_ROOT_URL,
    healthUrl: API_HEALTH_URL,
    doctorsUrl: `${API_ROOT_URL}/api/doctors`,
  });

  if (duplicateApiPath(API_BASE_URL) || duplicateApiPath(API_ROOT_URL)) {
    logger.warn("api-config", "Duplicate /api/api path detected in API configuration");
  }
};

export const loggedFetch = async (
  tag: string,
  method: string,
  url: string,
  init?: RequestInit
) => {
  logApiConfigOnce();
  const requestMethod = (init?.method ?? method).toUpperCase();

  if (duplicateApiPath(url)) {
    logger.warn(tag, `API URL has duplicate /api path: ${url}`);
  }

  logger.info(tag, `API REQUEST ${requestMethod} ${url}`);

  try {
    const response = await fetch(url, init);
    logger.info(tag, `API RESPONSE ${requestMethod} ${url} status=${response.status}`);
    return response;
  } catch (error: any) {
    logger.error(tag, `API NETWORK ERROR ${requestMethod} ${url}`, {
      message: error?.message ?? String(error),
    });
    throw error;
  }
};

export const runApiConnectivityTest = async () => {
  logApiConfigOnce();
  logger.info("api-health", `Health test request URL=${API_HEALTH_URL}`);

  try {
    const response = await fetch(API_HEALTH_URL);
    const body = await response.text();
    logger.info("api-health", `Health test response status=${response.status}`);
    logger.info("api-health", `Health test response body=${body}`);
  } catch (error: any) {
    logger.error("api-health", `Health test network error URL=${API_HEALTH_URL}`, {
      message: error?.message ?? String(error),
    });
  }
};