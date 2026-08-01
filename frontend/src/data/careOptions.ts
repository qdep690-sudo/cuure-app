export type CareLocation = "Hospital Care" | "Home Care";

export type CareNeedOption = {
  id: string;
  label: string;
  hint: string;
  icon: string;
  popular?: boolean;
};

export const CARE_LOCATIONS: {
  id: CareLocation;
  label: string;
  hint: string;
  icon: string;
}[] = [
  {
    id: "Hospital Care",
    label: "Hospital care",
    hint: "Bedside support during admission",
    icon: "hospital-building",
  },
  {
    id: "Home Care",
    label: "Home care",
    hint: "Trained care at your residence",
    icon: "home-heart",
  },
];

export const CARE_NEED_OPTIONS: CareNeedOption[] = [
  {
    id: "post-op",
    label: "Post-operative care",
    hint: "Recovery support after surgery",
    icon: "bandage",
    popular: true,
  },
  {
    id: "wound",
    label: "Wound dressing",
    hint: "Clean & dress surgical wounds",
    icon: "medical-bag",
    popular: true,
  },
  {
    id: "injection",
    label: "Injections / IV",
    hint: "Shots, drips & medication",
    icon: "needle",
    popular: true,
  },
  {
    id: "vitals",
    label: "Vitals monitoring",
    hint: "BP, sugar, oxygen & more",
    icon: "heart-pulse",
  },
  {
    id: "elderly",
    label: "Elderly care",
    hint: "Daily living & companionship",
    icon: "account-heart-outline",
    popular: true,
  },
  {
    id: "mobility",
    label: "Mobility assistance",
    hint: "Help walking, transfers, bathing",
    icon: "walk",
  },
  {
    id: "medication",
    label: "Medication management",
    hint: "Reminders & supervised doses",
    icon: "pill",
  },
  {
    id: "mother-baby",
    label: "Mother & baby care",
    hint: "Postnatal & newborn support",
    icon: "baby-face-outline",
  },
  {
    id: "physio",
    label: "Physio assistance",
    hint: "Guided exercises at home",
    icon: "arm-flex-outline",
  },
  {
    id: "companion",
    label: "Companion care",
    hint: "Day or night companionship",
    icon: "account-multiple-outline",
  },
  {
    id: "icu-stepdown",
    label: "ICU step-down care",
    hint: "Support after critical care",
    icon: "hospital-box-outline",
  },
  {
    id: "catheter",
    label: "Catheter / tube care",
    hint: "Foley, Ryle's tube, drains",
    icon: "iv-bag",
  },
  {
    id: "diabetes",
    label: "Diabetes care",
    hint: "Sugar checks & insulin help",
    icon: "water-plus",
  },
];

export const SUGGESTED_BY_LOCATION: Record<CareLocation, string[]> = {
  "Hospital Care": ["post-op", "wound", "vitals", "injection", "mobility", "icu-stepdown"],
  "Home Care": ["post-op", "elderly", "wound", "injection", "medication", "companion", "diabetes"],
};

export type CarePackage = "Single visit" | "Weekly" | "Monthly" | "Lifetime";

export type CarePackageOption = {
  id: CarePackage;
  label: string;
  hint: string;
  icon: string;
  /** Multiplier applied to the caregiver's session fee for estimated total */
  feeMultiplier: number;
  badge?: string;
};

export const CARE_PACKAGES: CarePackageOption[] = [
  {
    id: "Single visit",
    label: "Single visit",
    hint: "One scheduled care session",
    icon: "calendar-blank",
    feeMultiplier: 1,
  },
  {
    id: "Weekly",
    label: "Weekly package",
    hint: "7 days of scheduled care",
    icon: "calendar-week",
    feeMultiplier: 6,
    badge: "Popular",
  },
  {
    id: "Monthly",
    label: "Monthly package",
    hint: "30 days of ongoing support",
    icon: "calendar-month",
    feeMultiplier: 22,
    badge: "Best value",
  },
  {
    id: "Lifetime",
    label: "Lifetime care",
    hint: "Long-term dedicated care plan",
    icon: "infinity",
    feeMultiplier: 100,
  },
];

export function estimatePackageFee(baseFee: number, pkg: CarePackage): number {
  const option = CARE_PACKAGES.find((p) => p.id === pkg);
  const mult = option?.feeMultiplier ?? 1;
  return Math.round(baseFee * mult);
}
