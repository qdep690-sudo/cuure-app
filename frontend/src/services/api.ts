import axios, { AxiosError } from "axios";
import { logger } from "../utils/logger";
import { API_BASE_URL, API_ROOT_URL } from "./apiConfig";

/**
 * Central API Service
 */

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

logger.info("api", `Axios baseURL=${api.defaults.baseURL}`);

api.interceptors.request.use((config) => {
  const method = (config.method ?? "get").toUpperCase();
  const url = `${config.baseURL ?? ""}${config.url ?? ""}`;
  logger.info("api", `→ ${method} ${url}`);
  return config;
});

api.interceptors.response.use(
  (response) => {
    const method = (response.config.method ?? "get").toUpperCase();
    const url = `${response.config.baseURL ?? ""}${response.config.url ?? ""}`;
    logger.info("api", `← ${method} ${url} ${response.status}`);
    return response;
  },
  (error: AxiosError<{ detail?: string; message?: string }>) => {
    let message: string;
    const method = (error.config?.method ?? "get").toUpperCase();
    const url = `${error.config?.baseURL ?? ""}${error.config?.url ?? ""}`;

    if (error.response) {
      const data = error.response.data;
      message =
        data?.detail ??
        data?.message ??
        error.response.statusText ??
        `Server error ${error.response.status}`;
      logger.error(
        "api",
        `← ${method} ${url} ${error.response.status} — ${message}`
      );
    } else if (error.request) {
      message = "No response from server – check your backend or IP.";
      logger.error("api", `NETWORK ERROR ${method} ${url} — ${message}`);
    } else {
      message = error.message ?? "Unexpected error";
      logger.error("api", message);
    }

    return Promise.reject(new Error(message));
  }
);

export interface Doctor {
  id: string;
  name: string;
  specialization: string;
  rating: number;
  fee: number;
  photo?: string;
  resume_image?: string;
  certificate_image?: string;
  certificateImage?: string;
  about?: string;
  experience: {
    years: number;
    months?: number;
  };
}

const normalizeDoctor = (raw: any): Doctor => {
  const years = Number(raw?.experience?.years ?? raw?.experience_years ?? 0);
  const months = Number(raw?.experience?.months ?? raw?.experience_months ?? 0);

  return {
    id: String(raw?.id ?? ""),
    name: String(raw?.name ?? ""),
    specialization: String(raw?.specialization ?? raw?.specialty ?? ""),
    rating: Number(raw?.rating ?? 0),
    fee: Number(raw?.fee ?? 0),
    photo: raw?.photo ?? undefined,
    resume_image: raw?.resume_image ?? raw?.resumeImage ?? undefined,
    certificate_image: raw?.certificate_image ?? raw?.certificateImage ?? undefined,
    certificateImage: raw?.certificateImage ?? raw?.certificate_image ?? undefined,
    about: raw?.about ?? undefined,
    experience: {
      years,
      months,
    },
  };
};

export interface Patient {
  id: number;
  name: string;
  age: number;
  gender: string;
}

export interface ApiDocument {
  id: number;
  file_name: string;
  file_url: string;
}

export interface Prescription {
  id: number;
  patient_id: number;
  doctor_id: string;
  date: string;
  title: "Prescription" | "Report";
  detail: string;
  doctor_name: string;
  documents: ApiDocument[];
}

type AuthConfig = { headers: { Authorization: string } };

export const doctorApi = {
  getAll: async (): Promise<Doctor[]> => {
    logger.info("doctors", "Fetching all doctors");
    const { data } = await api.get(`${API_ROOT_URL}/api/doctors`);
    const rows = Array.isArray(data) ? data : data?.doctors ?? data?.results ?? [];
    const doctors = rows.map(normalizeDoctor);
    logger.info("doctors", `Loaded ${doctors.length} doctors`);
    return doctors;
  },

  getById: async (id: string): Promise<Doctor> => {
    logger.info("doctors", `Fetching doctor ${id}`);
    const { data } = await api.get(`/doctors/${id}`);
    return normalizeDoctor(data);
  },

  getBySpecialization: async (specialization: string): Promise<Doctor[]> => {
    logger.info("doctors", `Filtering by specialization=${specialization}`);
    const { data } = await api.get(`${API_ROOT_URL}/api/doctors`);
    const rows = Array.isArray(data) ? data : data?.doctors ?? data?.results ?? [];
    return rows.map(normalizeDoctor).filter((d: Doctor) => d.specialization === specialization);
  },
};

export const patientApi = {
  getAll: async (): Promise<Patient[]> => {
    logger.info("patients", "Fetching all patients");
    const { data } = await api.get("/patients");
    return data;
  },

  getById: async (id: number): Promise<Patient> => {
    logger.info("patients", `Fetching patient ${id}`);
    const { data } = await api.get(`/patients/${id}`);
    return data;
  },
};

export const prescriptionApi = {
  getAll: async (accessToken?: string): Promise<Prescription[]> => {
    logger.info("prescriptions", "Fetching prescriptions");
    try {
      // Trailing slash matches FastAPI route /api/prescriptions/
      const { data } = await api.get(
        "/prescriptions/",
        accessToken ? ({ headers: { Authorization: `Bearer ${accessToken}` } } as AuthConfig) : undefined
      );
      logger.info("prescriptions", `Loaded ${Array.isArray(data) ? data.length : 0} prescriptions`);
      return Array.isArray(data) ? data : [];
    } catch (err: any) {
      // Missing Rx data must never block the appointments list.
      logger.warn("prescriptions", err?.message ?? "Prescription fetch failed");
      return [];
    }
  },

  getByPatient: async (patientId: number, accessToken?: string) => {
    logger.info("prescriptions", `Fetching for patient ${patientId}`);
    const { data } = await api.get(`/prescriptions/patient/${patientId}`, accessToken ? ({ headers: { Authorization: `Bearer ${accessToken}` } } as AuthConfig) : undefined);
    return data;
  },
};

export const documentApi = {
  getByPrescription: async (prescriptionId: number, accessToken?: string) => {
    logger.info("documents", `Fetching for prescription ${prescriptionId}`);
    const { data } = await api.get(`/documents/prescription/${prescriptionId}`, accessToken ? ({ headers: { Authorization: `Bearer ${accessToken}` } } as AuthConfig) : undefined);
    return data;
  },
};

export type Consent = {
  id: number;
  purpose: string;
  version: string;
  granted: boolean;
  granted_at?: string;
  withdrawn_at?: string;
};

export type PrivacyRequest = {
  id: number;
  request_type: "access" | "correction" | "deletion";
  status: string;
  description: string;
  requested_changes: string;
  retention_summary: string;
  admin_note: string;
  created_at: string;
  updated_at: string;
  completed_at?: string;
};

export const privacyApi = {
  notice: async () => (await api.get("/privacy/notice")).data,
  consents: async (accessToken: string): Promise<Consent[]> =>
    (await api.get("/privacy/consents", { headers: { Authorization: `Bearer ${accessToken}` } })).data,
  updateConsent: async (accessToken: string, purpose: string, version: string, granted: boolean): Promise<Consent> =>
    (await api.post("/privacy/consents", { purpose, version, granted }, { headers: { Authorization: `Bearer ${accessToken}` } })).data,
  requests: async (accessToken: string): Promise<PrivacyRequest[]> =>
    (await api.get("/privacy/requests", { headers: { Authorization: `Bearer ${accessToken}` } })).data,
  createRequest: async (accessToken: string, request_type: PrivacyRequest["request_type"], description = "", requested_changes = ""): Promise<PrivacyRequest> =>
    (await api.post("/privacy/requests", { request_type, description, requested_changes }, { headers: { Authorization: `Bearer ${accessToken}` } })).data,
};
