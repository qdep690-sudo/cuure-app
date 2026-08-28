import { useMemo, useState } from "react";
import { Alert, Box, Button, MenuItem, Snackbar, Stack, TextField, Typography, useMediaQuery, useTheme } from "@mui/material";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { DatePicker } from "@mui/x-date-pickers";
import dayjs, { type Dayjs } from "dayjs";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatusChip from "../components/StatusChip";
import ViewModeToggle, { type ViewMode } from "../components/ViewModeToggle";
import QueryState from "../components/QueryState";
import { useAdminQuery } from "../hooks/useAdminQuery";
import { adminApi, type AdminAppointment } from "../services/adminApi";
import type { StatusTone } from "../types";

function appointmentStatus(status: string, outcome: string): StatusTone {
  if (outcome === "completed" || status === "completed") return "completed";
  if (status === "cancelled" || ["doctor_unavailable", "patient_no_show", "not_consulted"].includes(outcome)) return "cancelled";
  if (status === "pending") return "pending";
  return "confirmed";
}

export default function BookingsPage() {
  const theme = useTheme();
  const isCompact = useMediaQuery(theme.breakpoints.down("md"));
  const [query, setQuery] = useState("");
  const [type, setType] = useState<"all" | "doctor" | "nurse">("all");
  const [selectedDate, setSelectedDate] = useState<Dayjs | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);
  const activeViewMode = isCompact && viewMode === "table" ? "list" : viewMode;

  const { data, loading, error, reload } = useAdminQuery(() => adminApi.getAppointments(), []);
  const appointments = data ?? [];

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return appointments.filter((booking) => {
      const searchableText = [booking.patient_name, booking.provider_name, booking.provider_role, booking.mode, booking.status]
        .join(" ")
        .toLowerCase();
      const queryOk = normalizedQuery.length === 0 || searchableText.includes(normalizedQuery);
      const typeOk = type === "all" || booking.type === type;
      const dateOk = !selectedDate || booking.date === selectedDate.format("YYYY-MM-DD");
      return queryOk && typeOk && dateOk;
    });
  }, [appointments, query, type, selectedDate]);

  const cancelAppointment = async (booking: AdminAppointment) => {
    try {
      await adminApi.cancelDoctorAppointment(booking.id);
      setSnackbarMessage(`Appointment for ${booking.patient_name} cancelled.`);
      reload();
    } catch (err) {
      setSnackbarMessage(err instanceof Error ? err.message : "Could not cancel appointment");
    }
  };

  const columns: GridColDef<AdminAppointment>[] = [
    { field: "type", headerName: "Type", minWidth: 100, valueFormatter: (value) => (value === "doctor" ? "Doctor" : "Nurse") },
    { field: "patient_name", headerName: "Patient", minWidth: 150 },
    { field: "provider_name", headerName: "Provider", minWidth: 160 },
    { field: "date", headerName: "Date", minWidth: 110 },
    { field: "slot", headerName: "Slot", minWidth: 110 },
    { field: "mode", headerName: "Mode", minWidth: 120 },
    {
      field: "status",
      headerName: "Status",
      minWidth: 130,
      renderCell: (params) => <StatusChip status={appointmentStatus(params.row.status, params.row.outcome)} />,
    },
    {
      field: "actions",
      headerName: "Actions",
      minWidth: 110,
      sortable: false,
      renderCell: (params) =>
        params.row.type === "doctor" && params.row.status !== "cancelled" ? (
          <Button size="small" color="error" onClick={() => cancelAppointment(params.row)}>
            Cancel
          </Button>
        ) : null,
    },
  ];

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Appointments"
        eyebrow="Scheduling Control"
        subtitle="Every real doctor appointment and nurse booking from the Cuure backend, in one place."
        actions={<ViewModeToggle value={activeViewMode} onChange={setViewMode} allowTable={!isCompact} />}
      />
      <SectionCard title="Appointments" subtitle="Filter by type, date, or search text.">
        <Stack direction={{ xs: "column", md: "row" }} spacing={2} mb={2}>
          <TextField fullWidth label="Search appointments" value={query} onChange={(e) => setQuery(e.target.value)} />
          <DatePicker label="Date" value={selectedDate} onChange={setSelectedDate} />
          <TextField select label="Type" value={type} onChange={(e) => setType(e.target.value as typeof type)} sx={{ minWidth: 180 }}>
            <MenuItem value="all">All</MenuItem>
            <MenuItem value="doctor">Doctor</MenuItem>
            <MenuItem value="nurse">Nurse</MenuItem>
          </TextField>
          <Button
            variant="outlined"
            onClick={() => {
              setQuery("");
              setType("all");
              setSelectedDate(null);
            }}
          >
            Reset filters
          </Button>
        </Stack>
        <QueryState
          loading={loading}
          error={error}
          onRetry={reload}
          isEmpty={filtered.length === 0}
          emptyMessage="No appointments have been booked yet."
        >
          <Typography variant="body2" color="text.secondary" mb={2}>
            Showing {filtered.length} of {appointments.length} appointments
          </Typography>
          {activeViewMode === "table" ? (
            <Box sx={{ height: 560 }}>
              <DataGrid rows={filtered} columns={columns} getRowId={(row) => `${row.type}-${row.id}`} pageSizeOptions={[10]} />
            </Box>
          ) : (
            <Stack spacing={2}>
              {filtered.map((booking) => (
                <Box key={`${booking.type}-${booking.id}`} p={2} borderRadius={3} bgcolor="background.paper">
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={2} justifyContent="space-between">
                    <Box>
                      <Typography fontWeight={700}>{booking.patient_name}</Typography>
                      <Typography color="text.secondary">{booking.type === "doctor" ? "Doctor appointment" : "Home nursing"} · {booking.provider_name}</Typography>
                      <Typography color="text.secondary">{booking.date} · {booking.slot} · {booking.mode}</Typography>
                    </Box>
                    <StatusChip status={appointmentStatus(booking.status, booking.outcome)} />
                  </Stack>
                  {booking.type === "doctor" && booking.status !== "cancelled" && (
                    <Button sx={{ mt: 2 }} size="small" color="error" onClick={() => cancelAppointment(booking)}>
                      Cancel appointment
                    </Button>
                  )}
                </Box>
              ))}
            </Stack>
          )}
        </QueryState>
      </SectionCard>

      <Snackbar open={!!snackbarMessage} autoHideDuration={3000} onClose={() => setSnackbarMessage(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert onClose={() => setSnackbarMessage(null)} severity="info" variant="filled" sx={{ width: "100%" }}>
          {snackbarMessage}
        </Alert>
      </Snackbar>
    </Stack>
  );
}
