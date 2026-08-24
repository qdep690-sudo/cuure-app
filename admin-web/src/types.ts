export type UserRole =
  | "super_admin"
  | "ops_manager"
  | "finance_admin"
  | "clinical_admin"
  | "support_admin";

export type StatusTone =
  | "active"
  | "inactive"
  | "pending"
  | "confirmed"
  | "assigned"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "refunded"
  | "suspended"
  | "approved"
  | "rejected";

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  lastActive: string;
  status: StatusTone;
};

export type Patient = {
  id: string;
  name: string;
  age: number;
  gender: "Male" | "Female" | "Other";
  city: string;
  phone: string;
  email: string;
  chronicConditions: string[];
  status: "Active" | "Suspended";
  joinedOn: string;
  totalAppointments: number;
  lifetimeSpend: number;
  reviewAverage: number;
};

export type Doctor = {
  id: string;
  name: string;
  specialization: string;
  experienceYears: number;
  fees: number;
  rating: number;
  status: "Approved" | "Pending" | "Suspended" | "Rejected";
  availability: string;
  clinic: string;
  appointmentsCompleted: number;
};

export type CareProvider = {
  id: string;
  name: string;
  providerType: "Nurse" | "Caretaker";
  verification: "Approved" | "Pending" | "Suspended";
  services: string[];
  pricing: string;
  availability: string;
  assignedPatients: number;
  bookingsCompleted: number;
};

export type ServiceOffering = {
  id: string;
  name: string;
  category: string;
  hourlyPrice: number;
  dailyPrice: number;
  activeProviders: number;
  bookingsThisMonth: number;
  status: "Active" | "Draft";
};

export type Booking = {
  id: string;
  type: "Doctor Appointment" | "Home Nursing" | "Caretaker Visit" | "Post-surgery Care";
  patientName: string;
  providerName: string;
  providerRole: string;
  date: string;
  slot: string;
  location: string;
  amount: number;
  status: StatusTone;
};

export type Payment = {
  id: string;
  patientName: string;
  providerName: string;
  amount: number;
  commission: number;
  payout: number;
  paymentMethod: string;
  date: string;
  status: StatusTone;
};

export type Review = {
  id: string;
  patientName: string;
  targetName: string;
  targetType: "Doctor" | "Nurse" | "Caretaker";
  rating: number;
  comment: string;
  date: string;
  status: "Approved" | "Hidden" | "Flagged" | "Pending";
};

export type AuditLog = {
  id: string;
  actor: string;
  action: string;
  module: string;
  timestamp: string;
  riskLevel: "Low" | "Medium" | "High";
};

export type SummaryMetric = {
  label: string;
  value: string;
  delta: string;
  trend: "up" | "down" | "flat";
  icon: string;
};