import { Navigate, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "@mui/material/styles";
import { useMemo } from "react";
import { getAdminTheme } from "./theme";
import { useAuth } from "./state/AuthContext";
import AdminLayout from "./layout/AdminLayout";
import ProtectedRoute from "./routes/ProtectedRoute";
import DashboardPage from "./pages/DashboardPage";
import PatientsPage from "./pages/PatientsPage";
import DoctorsPage from "./pages/DoctorsPage";
import CareTeamPage from "./pages/CareTeamPage";
import ServicesPage from "./pages/ServicesPage";
import BookingsPage from "./pages/BookingsPage";
import PaymentsPage from "./pages/PaymentsPage";
import ReviewsPage from "./pages/ReviewsPage";
import ReportsPage from "./pages/ReportsPage";
import AdminPage from "./pages/AdminPage";
import LoginPage from "./pages/LoginPage";
import PrivacyManagementPage from "./pages/PrivacyManagementPage";

export default function App() {
  const { mode } = useAuth();
  const theme = useMemo(() => getAdminTheme(mode), [mode]);

  return (
    <ThemeProvider theme={theme}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AdminLayout />}>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/patients" element={<PatientsPage />} />
            <Route path="/doctors" element={<DoctorsPage />} />
            <Route path="/care-team" element={<CareTeamPage />} />
            <Route path="/services" element={<ServicesPage />} />
            <Route path="/bookings" element={<BookingsPage />} />
            <Route element={<ProtectedRoute allowedRoles={["super_admin", "finance_admin", "ops_manager"]} />}>
              <Route path="/payments" element={<PaymentsPage />} />
            </Route>
            <Route path="/reviews" element={<ReviewsPage />} />
            <Route element={<ProtectedRoute allowedRoles={["super_admin", "finance_admin", "ops_manager", "clinical_admin"]} />}>
              <Route path="/reports" element={<ReportsPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={["super_admin"]} />}>
              <Route path="/admin" element={<AdminPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={["super_admin", "clinical_admin", "support_admin"]} />}>
              <Route path="/privacy" element={<PrivacyManagementPage />} />
            </Route>
          </Route>
        </Route>
      </Routes>
    </ThemeProvider>
  );
}