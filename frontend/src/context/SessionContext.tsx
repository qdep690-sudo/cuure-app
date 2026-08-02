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
import type { ProviderIdentity, ProviderRole } from "../services/providerApi";

export type AppRole = "patient" | ProviderRole;

export type Session =
  | {
      role: "patient";
      name: string;
      phone: string;
    }
  | {
      role: ProviderRole;
      id: string;
      name: string;
      email: string;
      title: string;
    };

type SessionContextType = {
  session: Session | null;
  ready: boolean;
  enterAsPatient: (opts?: { name?: string; phone?: string }) => void;
  enterAsProvider: (identity: ProviderIdentity) => void;
  switchAccount: () => void;
};

const STORAGE_KEY = "cuure_session_v1";

const SessionContext = createContext<SessionContextType | undefined>(undefined);

const readStored = (): Session | null => {
  try {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as Session;
    }
  } catch {
    /* ignore */
  }
  return null;
};

const writeStored = (session: Session | null) => {
  try {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      if (!session) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    /* ignore */
  }
};

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setSession(readStored());
    setReady(true);
  }, []);

  const enterAsPatient = useCallback((opts?: { name?: string; phone?: string }) => {
    const next: Session = {
      role: "patient",
      name: opts?.name?.trim() || "Cuure Member",
      phone: opts?.phone?.trim() || "",
    };
    writeStored(next);
    setSession(next);
  }, []);

  const enterAsProvider = useCallback((identity: ProviderIdentity) => {
    const next: Session = {
      role: identity.role,
      id: identity.id,
      name: identity.name,
      email: identity.email,
      title: identity.title,
    };
    writeStored(next);
    setSession(next);
  }, []);

  const switchAccount = useCallback(() => {
    writeStored(null);
    setSession(null);
    // Ensure UI resets even if a stale stored value was read somehow
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
    }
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
