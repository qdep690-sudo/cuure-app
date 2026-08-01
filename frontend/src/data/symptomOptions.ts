export type SymptomOption = {
  id: string;
  label: string;
  icon: string;
};

export const SYMPTOM_OPTIONS: SymptomOption[] = [
  { id: "fever", label: "Fever", icon: "thermometer" },
  { id: "cough", label: "Cough / cold", icon: "face-mask" },
  { id: "headache", label: "Headache", icon: "head-flash-outline" },
  { id: "body-pain", label: "Body pain", icon: "human-handsdown" },
  { id: "stomach", label: "Stomach issue", icon: "stomach" },
  { id: "skin", label: "Skin / rash", icon: "spa-outline" },
  { id: "chest", label: "Chest discomfort", icon: "heart-pulse" },
  { id: "fatigue", label: "Fatigue / weakness", icon: "sleep" },
  { id: "allergy", label: "Allergy", icon: "flower-outline" },
  { id: "injury", label: "Injury / sprain", icon: "arm-flex-outline" },
  { id: "diabetes", label: "Blood sugar", icon: "water-plus" },
  { id: "bp", label: "Blood pressure", icon: "heart-outline" },
];
