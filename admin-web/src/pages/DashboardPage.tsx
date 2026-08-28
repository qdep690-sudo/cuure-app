import { useMemo } from "react";
import { Box, Divider, List, ListItem, ListItemText, Stack, Typography } from "@mui/material";
import { PieChart } from "@mui/x-charts";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatCard from "../components/StatCard";
import StatusChip from "../components/StatusChip";
import QueryState from "../components/QueryState";
import { useAdminQuery } from "../hooks/useAdminQuery";
import { adminApi } from "../services/adminApi";
import type { StatusTone } from "../types";

function appointmentStatus(status: string, outcome: string): StatusTone {
  if (outcome === "completed" || status === "completed") return "completed";
  if (status === "cancelled" || ["doctor_unavailable", "patient_no_show", "not_consulted"].includes(outcome)) return "cancelled";
  if (status === "pending") return "pending";
  return "confirmed";
}

export default function DashboardPage() {
  const stats = useAdminQuery(() => adminApi.getDashboardStats(), []);
  const appointments = useAdminQuery(() => adminApi.getAppointments(), []);

  const metrics = useMemo(() => {
    const s = stats.data;
    if (!s) return [];
    return [
      { label: "Total Patients", value: s.total_patients },
      { label: "Total Doctors", value: s.total_doctors },
      { label: "Total Nurses", value: s.total_nurses },
      { label: "Total Appointments", value: s.total_appointments },
    ];
  }, [stats.data]);

  const statusBreakdown = useMemo(() => {
    const s = stats.data;
    if (!s) return [];
    return [
      { label: "Pending", value: s.pending_appointments, color: "#f9a825" },
      { label: "Confirmed", value: s.confirmed_appointments, color: "#1976d2" },
      { label: "Completed", value: s.completed_appointments, color: "#43a047" },
      { label: "Cancelled", value: s.cancelled_appointments, color: "#ef5350" },
    ];
  }, [stats.data]);

  const recentAppointments = (appointments.data ?? []).slice(0, 6);

  return (
    <Stack spacing={3}>
      <PageHeader
        eyebrow="Overview"
        title="Cuure Admin Dashboard"
        subtitle="Live counts and appointment activity pulled directly from the same backend and database as the Cuure app."
      />

      <QueryState loading={stats.loading} error={stats.error} onRetry={stats.reload}>
        <Box display="grid" gridTemplateColumns={{ xs: "1fr", sm: "repeat(2, 1fr)", xl: "repeat(4, 1fr)" }} gap={3}>
          {metrics.map((metric) => (
            <StatCard
              key={metric.label}
              metric={{ label: metric.label, value: String(metric.value), delta: "", trend: "flat", icon: "" }}
            />
          ))}
        </Box>
      </QueryState>

      <Box display="grid" gridTemplateColumns={{ xs: "1fr", xl: "1.3fr 1fr" }} gap={3}>
        <SectionCard title="Recent appointments" subtitle="Most recent doctor and nurse bookings across the platform.">
          <QueryState
            loading={appointments.loading}
            error={appointments.error}
            onRetry={appointments.reload}
            isEmpty={recentAppointments.length === 0}
            emptyMessage="No appointments have been booked yet."
          >
            <List disablePadding>
              {recentAppointments.map((booking, index) => (
                <Box key={`${booking.type}-${booking.id}`}>
                  <ListItem disableGutters sx={{ py: 1.25, alignItems: "flex-start" }}>
                    <ListItemText
                      primary={`${booking.patient_name} · ${booking.provider_name}`}
                      secondary={`${booking.type === "doctor" ? "Doctor appointment" : "Home nursing"} • ${booking.date} • ${booking.slot}`}
                      primaryTypographyProps={{ fontWeight: 700 }}
                    />
                    <StatusChip status={appointmentStatus(booking.status, booking.outcome)} />
                  </ListItem>
                  {index < recentAppointments.length - 1 && <Divider />}
                </Box>
              ))}
            </List>
          </QueryState>
        </SectionCard>

        <SectionCard title="Appointment status mix" subtitle="Across all doctor and nurse bookings.">
          <QueryState loading={stats.loading} error={stats.error} onRetry={stats.reload}>
            {statusBreakdown.every((s) => s.value === 0) ? (
              <Typography color="text.secondary" py={4} textAlign="center">
                No appointment data yet.
              </Typography>
            ) : (
              <PieChart
                height={300}
                series={[{ data: statusBreakdown.map((item, index) => ({ id: index, value: item.value, label: item.label, color: item.color })) }]}
              />
            )}
          </QueryState>
        </SectionCard>
      </Box>
    </Stack>
  );
}
