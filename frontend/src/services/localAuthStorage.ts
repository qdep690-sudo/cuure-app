import { Platform } from "react-native";

export type AuthProviderType = "password" | "google" | "apple";
export type RoleChoice = "patient" | "doctor" | "care";

export type LocalAuthAccount = {
  role: RoleChoice;
  name: string;
  email: string;
  phone: string;
  passwordHash?: string;
  licenseNumber?: string;
  providerLookup?: string;
  authProvider?: AuthProviderType;
  appleUserId?: string;
};

export const LOCAL_AUTH_STORAGE_KEY = "cuure_auth_accounts_v1";

export const readStoredAccounts = (): LocalAuthAccount[] => {
  try {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(LOCAL_AUTH_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    // Ignore malformed local data
  }
  return [];
};

export const writeStoredAccounts = (accounts: LocalAuthAccount[]) => {
  try {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      localStorage.setItem(LOCAL_AUTH_STORAGE_KEY, JSON.stringify(accounts));
    }
  } catch {
    // Ignore storage write failures
  }
};

export const removeStoredAccount = (predicate: (account: LocalAuthAccount) => boolean) => {
  const next = readStoredAccounts().filter((account) => !predicate(account));
  writeStoredAccounts(next);
  return next;
};