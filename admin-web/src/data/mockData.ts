import type {
  AdminUser,
  AuditLog,
  Booking,
  CareProvider,
  Doctor,
  Patient,
  Payment,
  Review,
  ServiceOffering,
  SummaryMetric,
} from "../types";

export const currentAdmin: AdminUser = {
  id: "adm-1",
  name: "Aarav Mehta",
  email: "aarav.admin@cuure.health",
  role: "super_admin",
  lastActive: "2 min ago",
  status: "active",
};

export const summaryMetrics: SummaryMetric[] = [
  { label: "Active Patients", value: "12,480", delta: "+8.4%", trend: "up", icon: "groups" },
  { label: "Verified Doctors", value: "318", delta: "+12 new", trend: "up", icon: "medical_services" },
  { label: "Care Team", value: "204", delta: "+5.2%", trend: "up", icon: "health_and_safety" },
  { label: "Revenue", value: "$284,900", delta: "+14.1%", trend: "up", icon: "payments" },
];

export const bookingRevenueSeries = [
  { month: "Jan", bookings: 840, revenue: 14200 },
  { month: "Feb", bookings: 920, revenue: 15420 },
  { month: "Mar", bookings: 1010, revenue: 16800 },
  { month: "Apr", bookings: 1120, revenue: 17950 },
  { month: "May", bookings: 1235, revenue: 20100 },
  { month: "Jun", bookings: 1360, revenue: 22480 },
  { month: "Jul", bookings: 1450, revenue: 23960 },
  { month: "Aug", bookings: 1545, revenue: 25120 },
];

export const bookingStatusBreakdown = [
  { label: "Confirmed", value: 402, color: "#1976d2" },
  { label: "Assigned", value: 238, color: "#00acc1" },
  { label: "In Progress", value: 86, color: "#26a69a" },
  { label: "Completed", value: 710, color: "#43a047" },
  { label: "Cancelled", value: 64, color: "#ef5350" },
];

export const patients: Patient[] = [
  {
    id: "PAT-1001",
    name: "Nisha Kapoor",
    age: 34,
    gender: "Female",
    city: "Bengaluru",
    phone: "+91 99881 22110",
    email: "nisha.kapoor@example.com",
    chronicConditions: ["Diabetes Type 2"],
    status: "Active",
    joinedOn: "2025-12-08",
    totalAppointments: 16,
    lifetimeSpend: 12400,
    reviewAverage: 4.8,
  },
  {
    id: "PAT-1002",
    name: "Rahul Verma",
    age: 47,
    gender: "Male",
    city: "Hyderabad",
    phone: "+91 90112 77440",
    email: "rahul.verma@example.com",
    chronicConditions: ["Hypertension", "Asthma"],
    status: "Active",
    joinedOn: "2026-01-18",
    totalAppointments: 11,
    lifetimeSpend: 9800,
    reviewAverage: 4.4,
  },
  {
    id: "PAT-1003",
    name: "Meera Iyer",
    age: 29,
    gender: "Female",
    city: "Chennai",
    phone: "+91 99800 34098",
    email: "meera.iyer@example.com",
    chronicConditions: ["Post-surgery recovery"],
    status: "Suspended",
    joinedOn: "2026-03-03",
    totalAppointments: 6,
    lifetimeSpend: 4300,
    reviewAverage: 4.1,
  },
  {
    id: "PAT-1004",
    name: "Sanjay Patel",
    age: 62,
    gender: "Male",
    city: "Mumbai",
    phone: "+91 98450 00398",
    email: "sanjay.patel@example.com",
    chronicConditions: ["Cardiac Rehab"],
    status: "Active",
    joinedOn: "2025-09-23",
    totalAppointments: 22,
    lifetimeSpend: 26400,
    reviewAverage: 4.9,
  },
];

export const doctors: Doctor[] = [
  {
    id: "DOC-2001",
    name: "Dr. Kavya Sharma",
    specialization: "Cardiology",
    experienceYears: 11,
    fees: 1200,
    rating: 4.9,
    status: "Approved",
    availability: "Mon-Sat, 09:00-17:00",
    clinic: "Cuure Heart Centre",
    appointmentsCompleted: 428,
  },
  {
    id: "DOC-2002",
    name: "Dr. Vignesh Rao",
    specialization: "Dermatology",
    experienceYears: 7,
    fees: 900,
    rating: 4.6,
    status: "Pending",
    availability: "Tue-Sun, 10:00-18:00",
    clinic: "Skinwise Bengaluru",
    appointmentsCompleted: 184,
  },
  {
    id: "DOC-2003",
    name: "Dr. Sana Ali",
    specialization: "General Physician",
    experienceYears: 9,
    fees: 700,
    rating: 4.8,
    status: "Suspended",
    availability: "Mon-Fri, 08:00-15:00",
    clinic: "Cuure Primary Care",
    appointmentsCompleted: 315,
  },
];

export const careProviders: CareProvider[] = [
  {
    id: "NUR-3001",
    name: "Ananya Reddy",
    providerType: "Nurse",
    verification: "Approved",
    services: ["Home nursing", "Medication assistance"],
    pricing: "$18/hr · $110/day",
    availability: "All weekdays",
    assignedPatients: 7,
    bookingsCompleted: 128,
  },
  {
    id: "CAR-3002",
    name: "Ravi Kumar",
    providerType: "Caretaker",
    verification: "Pending",
    services: ["Elder care", "Patient attendant"],
    pricing: "$16/hr · $96/day",
    availability: "Flexible weekends",
    assignedPatients: 4,
    bookingsCompleted: 74,
  },
  {
    id: "NUR-3003",
    name: "Priya Sharma",
    providerType: "Nurse",
    verification: "Suspended",
    services: ["Post-surgery care", "Baby care"],
    pricing: "$20/hr · $132/day",
    availability: "Mon-Sat evenings",
    assignedPatients: 3,
    bookingsCompleted: 51,
  },
];

export const services: ServiceOffering[] = [
  { id: "SER-1", name: "Home Nursing", category: "Clinical", hourlyPrice: 18, dailyPrice: 110, activeProviders: 58, bookingsThisMonth: 210, status: "Active" },
  { id: "SER-2", name: "Elder Care", category: "Support", hourlyPrice: 16, dailyPrice: 96, activeProviders: 42, bookingsThisMonth: 164, status: "Active" },
  { id: "SER-3", name: "Post-surgery Care", category: "Recovery", hourlyPrice: 20, dailyPrice: 132, activeProviders: 33, bookingsThisMonth: 88, status: "Active" },
  { id: "SER-4", name: "Patient Attendant", category: "Support", hourlyPrice: 14, dailyPrice: 89, activeProviders: 47, bookingsThisMonth: 152, status: "Draft" },
  { id: "SER-5", name: "Baby Care", category: "Family", hourlyPrice: 17, dailyPrice: 104, activeProviders: 19, bookingsThisMonth: 49, status: "Active" },
  { id: "SER-6", name: "Medication Assistance", category: "Clinical", hourlyPrice: 12, dailyPrice: 72, activeProviders: 28, bookingsThisMonth: 73, status: "Active" },
];

export const bookings: Booking[] = [
  { id: "BKG-5001", type: "Doctor Appointment", patientName: "Nisha Kapoor", providerName: "Dr. Kavya Sharma", providerRole: "Cardiologist", date: "2026-08-24", slot: "09:30 AM", location: "Video consult", amount: 1200, status: "confirmed" },
  { id: "BKG-5002", type: "Home Nursing", patientName: "Sanjay Patel", providerName: "Ananya Reddy", providerRole: "Registered Nurse", date: "2026-08-24", slot: "11:00 AM", location: "Mumbai", amount: 220, status: "assigned" },
  { id: "BKG-5003", type: "Caretaker Visit", patientName: "Rahul Verma", providerName: "Ravi Kumar", providerRole: "Caretaker", date: "2026-08-24", slot: "02:30 PM", location: "Hyderabad", amount: 180, status: "pending" },
  { id: "BKG-5004", type: "Doctor Appointment", patientName: "Meera Iyer", providerName: "Dr. Sana Ali", providerRole: "General Physician", date: "2026-08-23", slot: "05:00 PM", location: "Chennai clinic", amount: 700, status: "completed" },
  { id: "BKG-5005", type: "Post-surgery Care", patientName: "Pranav Nair", providerName: "Priya Sharma", providerRole: "Nurse", date: "2026-08-22", slot: "01:00 PM", location: "Bengaluru", amount: 264, status: "cancelled" },
];

export const payments: Payment[] = [
  { id: "PAY-7001", patientName: "Nisha Kapoor", providerName: "Dr. Kavya Sharma", amount: 1200, commission: 180, payout: 1020, paymentMethod: "UPI", date: "2026-08-24", status: "completed" },
  { id: "PAY-7002", patientName: "Sanjay Patel", providerName: "Ananya Reddy", amount: 220, commission: 33, payout: 187, paymentMethod: "Card", date: "2026-08-24", status: "pending" },
  { id: "PAY-7003", patientName: "Rahul Verma", providerName: "Ravi Kumar", amount: 180, commission: 27, payout: 153, paymentMethod: "Wallet", date: "2026-08-24", status: "refunded" },
  { id: "PAY-7004", patientName: "Meera Iyer", providerName: "Dr. Sana Ali", amount: 700, commission: 105, payout: 595, paymentMethod: "NetBanking", date: "2026-08-23", status: "completed" },
];

export const reviews: Review[] = [
  { id: "REV-1", patientName: "Nisha Kapoor", targetName: "Dr. Kavya Sharma", targetType: "Doctor", rating: 5, comment: "Very clear treatment plan and excellent follow-up.", date: "2026-08-24", status: "Approved" },
  { id: "REV-2", patientName: "Rahul Verma", targetName: "Ananya Reddy", targetType: "Nurse", rating: 4, comment: "Professional home visit, arrived on time and helped with medication scheduling.", date: "2026-08-23", status: "Pending" },
  { id: "REV-3", patientName: "Sanjay Patel", targetName: "Ravi Kumar", targetType: "Caretaker", rating: 2, comment: "Needed closer monitoring and better communication.", date: "2026-08-21", status: "Flagged" },
];

export const adminUsers: AdminUser[] = [
  currentAdmin,
  { id: "adm-2", name: "Mira Joseph", email: "mira.finance@cuure.health", role: "finance_admin", lastActive: "17 min ago", status: "active" },
  { id: "adm-3", name: "Aditya Sen", email: "aditya.ops@cuure.health", role: "ops_manager", lastActive: "1 hr ago", status: "active" },
  { id: "adm-4", name: "Zara Khan", email: "zara.support@cuure.health", role: "support_admin", lastActive: "Yesterday", status: "inactive" },
];

export const auditLogs: AuditLog[] = [
  { id: "AUD-1", actor: "Aarav Mehta", action: "Approved doctor profile DOC-2002", module: "Doctors", timestamp: "2026-08-24 10:15", riskLevel: "Low" },
  { id: "AUD-2", actor: "Mira Joseph", action: "Processed refund PAY-7003", module: "Payments", timestamp: "2026-08-24 09:42", riskLevel: "Medium" },
  { id: "AUD-3", actor: "System", action: "Flagged review REV-3 for escalation", module: "Reviews", timestamp: "2026-08-23 19:05", riskLevel: "High" },
  { id: "AUD-4", actor: "Aditya Sen", action: "Reassigned booking BKG-5002 to Ananya Reddy", module: "Bookings", timestamp: "2026-08-23 17:54", riskLevel: "Low" },
];

export const reportHighlights = [
  { label: "Patient growth", value: "+18% QoQ" },
  { label: "Popular service", value: "Home Nursing" },
  { label: "Top city", value: "Bengaluru" },
  { label: "Provider utilization", value: "82%" },
];