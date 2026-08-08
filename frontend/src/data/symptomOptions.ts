export type SymptomOption = {
  id: string;
  label: string;
  icon: string;
};

/** Rich symptom chips so patients can describe visits clearly for doctors. */
export const SYMPTOM_OPTIONS: SymptomOption[] = [
  { id: "fever", label: "Fever", icon: "thermometer" },
  { id: "chills", label: "Chills", icon: "snowflake" },
  { id: "cough", label: "Cough / cold", icon: "face-mask" },
  { id: "sore-throat", label: "Sore throat", icon: "emoticon-sick-outline" },
  { id: "runny-nose", label: "Runny / blocked nose", icon: "air-filter" },
  { id: "headache", label: "Headache", icon: "head-flash-outline" },
  { id: "migraine", label: "Migraine", icon: "head-flash" },
  { id: "dizziness", label: "Dizziness", icon: "rotate-3d-variant" },
  { id: "body-pain", label: "Body pain", icon: "human-handsdown" },
  { id: "joint-pain", label: "Joint pain", icon: "bone" },
  { id: "back-pain", label: "Back pain", icon: "human" },
  { id: "neck-pain", label: "Neck pain", icon: "account" },
  { id: "stomach", label: "Stomach issue", icon: "stomach" },
  { id: "nausea", label: "Nausea / vomiting", icon: "emoticon-sick" },
  { id: "diarrhea", label: "Diarrhea", icon: "water-outline" },
  { id: "constipation", label: "Constipation", icon: "medical-bag" },
  { id: "appetite", label: "Loss of appetite", icon: "food-apple-outline" },
  { id: "skin", label: "Skin / rash", icon: "spa-outline" },
  { id: "itching", label: "Itching", icon: "hand-okay" },
  { id: "chest", label: "Chest discomfort", icon: "heart-pulse" },
  { id: "breathing", label: "Breathing difficulty", icon: "weather-windy" },
  { id: "palpitations", label: "Palpitations", icon: "heart-flash" },
  { id: "fatigue", label: "Fatigue / weakness", icon: "sleep" },
  { id: "sleep", label: "Sleep issues", icon: "bed" },
  { id: "anxiety", label: "Anxiety / stress", icon: "brain" },
  { id: "allergy", label: "Allergy", icon: "flower-outline" },
  { id: "injury", label: "Injury / sprain", icon: "arm-flex-outline" },
  { id: "diabetes", label: "Blood sugar", icon: "water-plus" },
  { id: "bp", label: "Blood pressure", icon: "heart-outline" },
  { id: "thyroid", label: "Thyroid concern", icon: "needle" },
  { id: "urine", label: "Urinary issue", icon: "cup-water" },
  { id: "eye", label: "Eye / vision", icon: "eye-outline" },
  { id: "ear", label: "Ear pain", icon: "ear-hearing" },
  { id: "dental", label: "Dental / tooth pain", icon: "tooth-outline" },
  { id: "pregnancy", label: "Pregnancy related", icon: "baby-carriage" },
  { id: "period", label: "Period / PCOS", icon: "calendar-month" },
  { id: "follow-up", label: "Follow-up visit", icon: "calendar-check" },
  { id: "other", label: "Other", icon: "dots-horizontal-circle-outline" },
];
