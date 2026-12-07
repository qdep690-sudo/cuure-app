import type { ComponentProps } from "react";
import type { MaterialCommunityIcons } from "@expo/vector-icons";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

/* ─── Image helpers (Pexels, verified healthcare photography) ─── */
const px = (id: number, width: number) =>
  `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${width}`;

export const CATEGORY_IMAGES = {
  opd: px(7551664, 800),
  ip: px(6129691, 800),
  nursing: px(6129678, 800),
  diagnostics: px(3735747, 800),
  physio: px(7446755, 800),
  elderly: px(20860610, 800),
} as const;

/* ─── Sub-service shown inside a category popup ─────────── */
export type SubService = {
  id: string;
  label: string;
  description: string;
  icon: IconName;
  /** Existing flow to open: doctors tab or care (nursing) tab */
  ctaTarget: "doctor" | "care";
};

/* ─── Main service category (tile + popup) ──────────────── */
export type ServiceCategory = {
  id: string;
  title: string;
  tagline: string;
  icon: IconName;
  image: string;
  items: SubService[];
};

/* ─── OPD Consultation ──────────────────────────────────── */
const OPD_ITEMS: SubService[] = [
  {
    id: "opd-gp",
    label: "General Physician",
    description: "Everyday illness, fevers and general health advice",
    icon: "stethoscope",
    ctaTarget: "doctor",
  },
  {
    id: "opd-specialist",
    label: "Specialist Consultation",
    description: "Expert opinions across medical specialities",
    icon: "doctor",
    ctaTarget: "doctor",
  },
  {
    id: "opd-followup",
    label: "Follow-up Consultation",
    description: "Quick reviews, reports and prescription renewals",
    icon: "calendar-check",
    ctaTarget: "doctor",
  },
  {
    id: "opd-home-visit",
    label: "Doctor Home Visit",
    description: "A doctor at your doorstep, no clinic queues",
    icon: "medical-bag",
    ctaTarget: "doctor",
  },
];

/* ─── IP Home Care ──────────────────────────────────────── */
const IP_ITEMS: SubService[] = [
  {
    id: "ip-icu",
    label: "Home ICU Setup",
    description: "Monitors, oxygen and critical care equipment at home",
    icon: "hospital-box-outline",
    ctaTarget: "care",
  },
  {
    id: "ip-iv",
    label: "IV Therapy",
    description: "IV fluids, drips and injectable medication",
    icon: "iv-bag",
    ctaTarget: "care",
  },
  {
    id: "ip-monitoring",
    label: "Medical Monitoring",
    description: "Regular vitals tracking by clinical staff",
    icon: "heart-pulse",
    ctaTarget: "care",
  },
  {
    id: "ip-hospital-level",
    label: "Hospital-Level Care at Home",
    description: "Inpatient-style treatment without admission",
    icon: "bed-outline",
    ctaTarget: "care",
  },
];

/* ─── Home Nursing ──────────────────────────────────────── */
const NURSING_ITEMS: SubService[] = [
  {
    id: "ns-basic",
    label: "Home Nursing",
    description: "Daily visits for medication, vitals and care",
    icon: "hand-heart",
    ctaTarget: "care",
  },
  {
    id: "ns-24x7",
    label: "24/7 Nursing Care",
    description: "Round-the-clock bedside nursing support",
    icon: "clock-outline",
    ctaTarget: "care",
  },
  {
    id: "ns-elderly",
    label: "Elderly Patient Care",
    description: "Assistance with daily living for seniors",
    icon: "account-heart-outline",
    ctaTarget: "care",
  },
  {
    id: "ns-post-surgical",
    label: "Post-Surgical Nursing",
    description: "Structured recovery care after an operation",
    icon: "shield-outline",
    ctaTarget: "care",
  },
  {
    id: "ns-injection",
    label: "Injection Administration",
    description: "IV & IM injections by trained nurses",
    icon: "needle",
    ctaTarget: "care",
  },
  {
    id: "ns-iv-fluids",
    label: "IV Fluids & Medication",
    description: "Drips, infusions and medication management",
    icon: "iv-bag",
    ctaTarget: "care",
  },
  {
    id: "ns-wound",
    label: "Wound Dressing",
    description: "Cleaning and dressing of wounds and sores",
    icon: "bandage",
    ctaTarget: "care",
  },
  {
    id: "ns-bedside",
    label: "Bedside Patient Care",
    description: "Attentive long-hour support for bedridden patients",
    icon: "bed-outline",
    ctaTarget: "care",
  },
];

/* ─── Diagnostics ───────────────────────────────────────── */
const DIAGNOSTICS_ITEMS: SubService[] = [
  {
    id: "dx-blood",
    label: "Blood Tests",
    description: "Full blood panels processed by certified labs",
    icon: "test-tube",
    ctaTarget: "doctor",
  },
  {
    id: "dx-sample",
    label: "Home Sample Collection",
    description: "A phlebotomist visits you at home",
    icon: "home-outline",
    ctaTarget: "doctor",
  },
  {
    id: "dx-ecg",
    label: "ECG at Home",
    description: "Quick ECG recorded in your living room",
    icon: "chart-line",
    ctaTarget: "doctor",
  },
  {
    id: "dx-packages",
    label: "Health Checkup Packages",
    description: "Curated full-body checkup bundles",
    icon: "clipboard-check-outline",
    ctaTarget: "doctor",
  },
];

/* ─── Physiotherapy ─────────────────────────────────────── */
const PHYSIO_ITEMS: SubService[] = [
  {
    id: "pt-general",
    label: "General Physiotherapy",
    description: "Mobility, strength and posture sessions",
    icon: "arm-flex-outline",
    ctaTarget: "doctor",
  },
  {
    id: "pt-post-surgical",
    label: "Post-Surgical Rehabilitation",
    description: "Step-by-step recovery after surgery",
    icon: "walk",
    ctaTarget: "doctor",
  },
  {
    id: "pt-neuro",
    label: "Neurological Rehabilitation",
    description: "Care for stroke and nerve conditions",
    icon: "brain",
    ctaTarget: "doctor",
  },
  {
    id: "pt-pain",
    label: "Pain Management",
    description: "Targeted relief for chronic and acute pain",
    icon: "lightning-bolt-outline",
    ctaTarget: "doctor",
  },
  {
    id: "pt-elderly",
    label: "Elderly Physiotherapy",
    description: "Gentle balance and fall-prevention training",
    icon: "account-heart-outline",
    ctaTarget: "doctor",
  },
];

/* ─── Elderly Care ──────────────────────────────────────── */
const ELDERLY_ITEMS: SubService[] = [
  {
    id: "el-geriatric",
    label: "Geriatric Care",
    description: "Age-specific medical and nursing support",
    icon: "medical-bag",
    ctaTarget: "care",
  },
  {
    id: "el-assistance",
    label: "Personal Assistance",
    description: "Help with bathing, mobility and meals",
    icon: "hand-heart-outline",
    ctaTarget: "care",
  },
  {
    id: "el-daily",
    label: "Daily Patient Care",
    description: "Day-long supervision and companionship",
    icon: "human-greeting-variant",
    ctaTarget: "care",
  },
  {
    id: "el-support",
    label: "Senior Citizen Support",
    description: "Long-term care plans for senior family",
    icon: "heart-outline",
    ctaTarget: "care",
  },
];

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  {
    id: "opd",
    title: "OPD Consultation",
    tagline: "Consult certified doctors at the clinic or from your home.",
    icon: "stethoscope",
    image: CATEGORY_IMAGES.opd,
    items: OPD_ITEMS,
  },
  {
    id: "ip",
    title: "IP Home Care",
    tagline: "Hospital-level treatment continued in the comfort of home.",
    icon: "hospital-box-outline",
    image: CATEGORY_IMAGES.ip,
    items: IP_ITEMS,
  },
  {
    id: "nursing",
    title: "Home Nursing",
    tagline: "Skilled nursing procedures and bedside care at your doorstep.",
    icon: "hand-heart",
    image: CATEGORY_IMAGES.nursing,
    items: NURSING_ITEMS,
  },
  {
    id: "diagnostics",
    title: "Diagnostics",
    tagline: "Lab-quality tests and sample collection without leaving home.",
    icon: "test-tube",
    image: CATEGORY_IMAGES.diagnostics,
    items: DIAGNOSTICS_ITEMS,
  },
  {
    id: "physio",
    title: "Physiotherapy",
    tagline: "Rehabilitation and pain relief sessions in your living room.",
    icon: "arm-flex-outline",
    image: CATEGORY_IMAGES.physio,
    items: PHYSIO_ITEMS,
  },
  {
    id: "elderly",
    title: "Elderly Care",
    tagline: "Compassionate, dependable support for senior family members.",
    icon: "account-heart-outline",
    image: CATEGORY_IMAGES.elderly,
    items: ELDERLY_ITEMS,
  },
];

/* ─── Popular services (frequently requested) ───────────── */
export type PopularService = {
  id: string;
  title: string;
  description: string;
  image: string;
  ctaTarget: "doctor" | "care";
};

export const POPULAR_SERVICES: PopularService[] = [
  {
    id: "pop-doctor-visit",
    title: "Doctor Home Visit",
    description: "Consult a certified doctor without leaving home.",
    image: px(8460157, 600),
    ctaTarget: "doctor",
  },
  {
    id: "pop-nursing",
    title: "Home Nursing Care",
    description: "Skilled nurses for injections, drips and dressings.",
    image: px(4270371, 600),
    ctaTarget: "care",
  },
  {
    id: "pop-sample",
    title: "Home Sample Collection",
    description: "Lab tests with doorstep sample pickup.",
    image: px(954585, 600),
    ctaTarget: "doctor",
  },
  {
    id: "pop-physio",
    title: "Physiotherapy Session",
    description: "Guided rehabilitation and pain relief at home.",
    image: px(6682996, 600),
    ctaTarget: "doctor",
  },
  {
    id: "pop-elderly",
    title: "Elderly Patient Care",
    description: "Trained attendants for senior daily care.",
    image: px(7088526, 600),
    ctaTarget: "care",
  },
  {
    id: "pop-gp",
    title: "General Physician Visit",
    description: "Everyday illness treated by experienced GPs.",
    image: px(5215017, 600),
    ctaTarget: "doctor",
  },
];

/* ─── Healthcare at home highlights ─────────────────────── */
export type HomeCareHighlight = {
  id: string;
  title: string;
  description: string;
  image: string;
  /** Category popup to open when tapped */
  categoryId: string;
};

export const HOME_CARE_HIGHLIGHTS: HomeCareHighlight[] = [
  {
    id: "hc-doctor",
    title: "Doctor Home Visits",
    description: "Consultations, check-ups and prescriptions at your door.",
    image: px(5452201, 700),
    categoryId: "opd",
  },
  {
    id: "hc-nursing",
    title: "Nursing at Home",
    description: "Injections, drips, dressings and bedside support.",
    image: px(4021775, 700),
    categoryId: "nursing",
  },
  {
    id: "hc-diagnostics",
    title: "Diagnostics at Home",
    description: "Sample collection, ECG and quick lab reports.",
    image: px(356040, 700),
    categoryId: "diagnostics",
  },
  {
    id: "hc-physio",
    title: "Physiotherapy at Home",
    description: "Recovery sessions tailored to your pace.",
    image: px(7592356, 700),
    categoryId: "physio",
  },
];

/* ─── Why Cuure Health? ─────────────────────────────────── */
export type WhyCuureItem = { id: string; label: string; icon: IconName };

export const WHY_CUURE: WhyCuureItem[] = [
  { id: "wc-exp", label: "Experienced healthcare professionals", icon: "account-check-outline" },
  { id: "wc-coord", label: "Doctor-led care coordination", icon: "stethoscope" },
  { id: "wc-door", label: "Convenient doorstep services", icon: "home-outline" },
  { id: "wc-personal", label: "Personalized patient care", icon: "heart-outline" },
  { id: "wc-integrated", label: "Doctors, nursing and diagnostics together", icon: "link-variant" },
  { id: "wc-elderly", label: "Support for elderly and recovering patients", icon: "account-heart-outline" },
];

/* ─── Search index across all categories ────────────────── */
export type SearchEntry = {
  item: SubService;
  category: ServiceCategory;
};

export const SUB_SERVICE_INDEX: SearchEntry[] = SERVICE_CATEGORIES.flatMap((category) =>
  category.items.map((item) => ({ item, category }))
);
