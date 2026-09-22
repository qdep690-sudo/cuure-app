import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { ProviderIdentity, ProviderRole, DoctorVerificationStatus } from "../services/providerApi";

export type AppRole = "patient" | ProviderRole;

export type Session =
  | {
      role: "patient";
      id: string;
      name: string;
      email: string;
      phone: string;
      accessToken: string;
    }
  | {
      role: ProviderRole;
      id: string;
      name: string;
      email: string;
      title: string;
      accessToken: string;
      verificationStatus?: DoctorVerificationStatus;
      licenseNumber?: string;
      verificationRejectionReason?: string;
    };

const cleanText = (value: unknown, fallback: string) => {
  const text = String(value ?? "").trim();
  if (!text || text.toLowerCase() === "undefined" || text.toLowerCase() === "null") {
    return fallback;
  }
  return text;
};

const normalizeSession = (value: any): Session | null => {
  if (!value || typeof value !== "object" || typeof value.role !== "string") {
    return null;
  }

  if (value.role === "patient") {
    return {
      role: "patient",
      id: cleanText(value.id, ""),
      name: cleanText(value.name, "Cuure Member"),
      email: cleanText(value.email, ""),
      phone: cleanText(value.phone, ""),
      accessToken: cleanText(value.accessToken, ""),
    };
  }

  if (value.role === "doctor" || value.role === "care") {
    const titleFallback = value.role === "doctor" ? "Doctor" : "Care staff";
    return {
      role: value.role,
      id: cleanText(value.id, ""),
      name: cleanText(value.name, titleFallback),
      email: cleanText(value.email, ""),
      title: cleanText(value.title, titleFallback),
      accessToken: cleanText(value.accessToken, ""),
      verificationStatus: (cleanText(value.verificationStatus, "") || undefined) as
        | DoctorVerificationStatus
        | undefined,
      licenseNumber: cleanText(value.licenseNumber, ""),
      verificationRejectionReason: cleanText(value.verificationRejectionReason, ""),
    };
  }

  return null;
};

type SessionContextType = {
  session: Session | null;
  ready: boolean;
  enterAsPatient: (opts?: {
    id?: string;
    name?: string;
    email?: string;
    phone?: string;
    accessToken?: string;
  }) => void;
  enterAsProvider: (identity: ProviderIdentity) => void;
  switchAccount: () => void;
};

const STORAGE_KEY = "cuure_session_v1";

const SessionContext = createContext<SessionContextType | undefined>(undefined);

const readStored = async (): Promise<Session | null> => {
  try {
    const raw =
      Platform.OS === "web"
        ? typeof localStorage !== "undefined"
          ? localStorage.getItem(STORAGE_KEY)
          : null
        : await SecureStore.getItemAsync(STORAGE_KEY);
    if (!raw) return null;
    return normalizeSession(JSON.parse(raw));
  } catch {
    /* ignore */
  }
  return null;
};

const writeStored = async (session: Session | null) => {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage === "undefined") return;
      if (!session) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      return;
    }

    if (!session) await SecureStore.deleteItemAsync(STORAGE_KEY);
    else await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(session));
  } catch {
    /* ignore */
  }
};

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    readStored().then((stored) => {
      if (cancelled) return;
      // Bookings require a JWT; drop stale local-only patient sessions.
      if (stored && !stored.accessToken) {
        void writeStored(null);
        setSession(null);
      } else {
        setSession(stored);
      }
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const enterAsPatient = useCallback((opts?: {
    id?: string;
    name?: string;
    email?: string;
    phone?: string;
    accessToken?: string;
  }) => {
    const accessToken = cleanText(opts?.accessToken, "");
    if (!accessToken) {
      // Never enter patient mode without a backend token — upcoming bookings won't load.
      void writeStored(null);
      setSession(null);
      return;
    }
    const next: Session = {
      role: "patient",
      id: cleanText(opts?.id, ""),
      name: cleanText(opts?.name, "Cuure Member"),
      email: cleanText(opts?.email, ""),
      phone: cleanText(opts?.phone, ""),
      accessToken,
    };
    void writeStored(next);
    setSession(next);
  }, []);

  const enterAsProvider = useCallback((identity: ProviderIdentity) => {
    const titleFallback = identity.role === "doctor" ? "Doctor" : "Care staff";
    setSession((prev) => {
      // Responses that don't carry a token (e.g. profile update) keep the current one.
      const carriedToken =
        prev && prev.role !== "patient" && prev.id === cleanText(identity.id, "")
          ? prev.accessToken
          : "";
      const next: Session = {
        role: identity.role,
        id: cleanText(identity.id, ""),
        name: cleanText(identity.name, titleFallback),
        email: cleanText(identity.email, ""),
        title: cleanText(identity.title, titleFallback),
        accessToken: cleanText(identity.access_token, carriedToken),
        verificationStatus: identity.verification_status,
        licenseNumber: identity.license_number,
        verificationRejectionReason: identity.verification_rejection_reason,
      };
      void writeStored(next);
      return next;
    });
  }, []);

  const switchAccount = useCallback(() => {
    void writeStored(null);
    setSession(null);
  }, []);

  const value = useMemo(
    () => ({ session, ready, enterAsPatient, enterAsProvider, switchAccount }),
    [session, ready, enterAsPatient, enterAsProvider, switchAccount]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within SessionProvider");
  return ctx;
}
