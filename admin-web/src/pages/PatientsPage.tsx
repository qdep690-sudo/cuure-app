import { useMemo, useState } from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography, useMediaQuery, useTheme } from "@mui/material";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import ViewModeToggle, { type ViewMode } from "../components/ViewModeToggle";
import QueryState from "../components/QueryState";
import { useAdminQuery } from "../hooks/useAdminQuery";
import { adminApi, type AdminPatient } from "../services/adminApi";

export default function PatientsPage() {
  const theme = useTheme();
  const isCompact = useMediaQuery(theme.breakpoints.down("md"));
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const activeViewMode = isCompact && viewMode === "table" ? "grid" : viewMode;

  const { data, loading, error, reload } = useAdminQuery(() => adminApi.getPatients(), []);
  const patients = data ?? [];

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return patients;
    return patients.filter((patient) => {
      const searchableText = [patient.name, patient.email, patient.phone].join(" ").toLowerCase();
      return searchableText.includes(normalizedQuery);
    });
  }, [patients, query]);

  const selected = patients.find((patient) => patient.key === selectedKey) ?? null;

  const columns: GridColDef<AdminPatient>[] = [
    { field: "name", headerName: "Patient", flex: 1.2, minWidth: 180 },
    { field: "phone", headerName: "Phone", minWidth: 150 },
    { field: "email", headerName: "Email", minWidth: 200, flex: 1 },
    { field: "total_appointments", headerName: "Appointments", type: "number", minWidth: 130 },
    { field: "last_seen", headerName: "Last activity", minWidth: 170, valueFormatter: (value) => (value ? new Date(value as string).toLocaleString() : "—") },
    {
      field: "actions",
      headerName: "Actions",
      minWidth: 120,
      sortable: false,
      renderCell: (params) => (
        <Button size="small" sx={{ minWidth: 0, px: 1 }} onClick={() => setSelectedKey(params.row.key)}>
          Profile
        </Button>
      ),
    },
  ];

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Patients"
        eyebrow="Patient Management"
        subtitle="Real patients derived from actual doctor and nurse booking activity on the Cuure backend."
        actions={<ViewModeToggle value={activeViewMode} onChange={setViewMode} allowTable={!isCompact} />}
      />
      <SectionCard title="Patient list" subtitle="Search by name, phone, or email.">
        <Stack direction={{ xs: "column", md: "row" }} spacing={2} mb={2}>
          <TextField fullWidth label="Search patients" value={query} onChange={(e) => setQuery(e.target.value)} />
          <Button variant="outlined" onClick={() => setQuery("")}>
            Reset filters
          </Button>
        </Stack>
        <QueryState
          loading={loading}
          error={error}
          onRetry={reload}
          isEmpty={filtered.length === 0}
          emptyMessage="No patients have booked an appointment yet."
        >
          <Typography variant="body2" color="text.secondary" mb={2}>
            Showing {filtered.length} of {patients.length} patients
          </Typography>
          {activeViewMode === "table" ? (
            <Box sx={{ height: 560 }}>
              <DataGrid
                rows={filtered}
                columns={columns}
                getRowId={(row) => row.key}
                rowHeight={72}
                pageSizeOptions={[10]}
                disableRowSelectionOnClick
                onRowClick={(params) => setSelectedKey(params.row.key)}
              />
            </Box>
          ) : (
            <Box display="grid" gridTemplateColumns={{ xs: "1fr", sm: "repeat(2, 1fr)", xl: "repeat(3, 1fr)" }} gap={2}>
              {filtered.map((patient) => (
                <SectionCard key={patient.key} title={patient.name} subtitle={`${patient.phone}${patient.email ? ` · ${patient.email}` : ""}`}>
                  <Stack spacing={1.25}>
                    <Typography variant="body2"><strong>Doctor appointments:</strong> {patient.total_doctor_appointments}</Typography>
                    <Typography variant="body2"><strong>Nurse bookings:</strong> {patient.total_nurse_bookings}</Typography>
                    <Button size="small" variant="contained" onClick={() => setSelectedKey(patient.key)}>View profile</Button>
                  </Stack>
                </SectionCard>
              ))}
            </Box>
          )}
        </QueryState>
      </SectionCard>

      <Dialog open={!!selected} onClose={() => setSelectedKey(null)} maxWidth="md" scroll="paper">
        {selected && (
          <>
            <DialogTitle>{selected.name}</DialogTitle>
            <DialogContent dividers>
              <Box display="grid" gridTemplateColumns={{ xs: "1fr", md: "repeat(2, 1fr)" }} gap={3} mt={1}>
                <SectionCard title="Contact details">
                  <Stack spacing={1.25}>
                    <Typography><strong>Phone:</strong> {selected.phone}</Typography>
                    <Typography><strong>Email:</strong> {selected.email || "—"}</Typography>
                    <Typography><strong>First seen:</strong> {selected.first_seen ? new Date(selected.first_seen).toLocaleString() : "—"}</Typography>
                    <Typography><strong>Last seen:</strong> {selected.last_seen ? new Date(selected.last_seen).toLocaleString() : "—"}</Typography>
                  </Stack>
                </SectionCard>
                <SectionCard title="Booking activity">
                  <Stack spacing={1.25}>
                    <Typography><strong>Doctor appointments:</strong> {selected.total_doctor_appointments}</Typography>
                    <Typography><strong>Nurse bookings:</strong> {selected.total_nurse_bookings}</Typography>
                    <Typography><strong>Total appointments:</strong> {selected.total_appointments}</Typography>
                  </Stack>
                </SectionCard>
              </Box>
            </DialogContent>
            <DialogActions sx={{ flexDirection: { xs: "column", sm: "row" }, gap: 1 }}>
              <Button fullWidth={isCompact} onClick={() => setSelectedKey(null)}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Stack>
  );
}
