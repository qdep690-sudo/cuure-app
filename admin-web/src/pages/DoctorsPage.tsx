import { useMemo, useState } from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography, useMediaQuery, useTheme } from "@mui/material";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import ViewModeToggle, { type ViewMode } from "../components/ViewModeToggle";
import QueryState from "../components/QueryState";
import { useAdminQuery } from "../hooks/useAdminQuery";
import { adminApi, type AdminDoctor } from "../services/adminApi";

function formatTime(value: string | null) {
  if (!value) return "—";
  return value.slice(0, 5);
}

export default function DoctorsPage() {
  const theme = useTheme();
  const isCompact = useMediaQuery(theme.breakpoints.down("lg"));
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const activeViewMode = isCompact && viewMode === "table" ? "grid" : viewMode;

  const { data, loading, error, reload } = useAdminQuery(() => adminApi.getDoctors(), []);
  const doctors = data ?? [];

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return doctors;
    return doctors.filter((doctor) => {
      const searchableText = [doctor.id, doctor.name, doctor.specialization, doctor.clinic, doctor.email].join(" ").toLowerCase();
      return searchableText.includes(normalizedQuery);
    });
  }, [doctors, query]);

  const selected = doctors.find((doctor) => doctor.id === selectedId) ?? null;

  const columns: GridColDef<AdminDoctor>[] = [
    { field: "name", headerName: "Doctor", minWidth: 170, flex: 1 },
    { field: "specialization", headerName: "Specialization", minWidth: 150, flex: 0.9 },
    { field: "experience_years", headerName: "Experience", minWidth: 96, valueFormatter: (value) => `${value} yrs` },
    { field: "fee", headerName: "Fee", minWidth: 88, valueFormatter: (value) => `₹${value}` },
    { field: "rating", headerName: "Rating", minWidth: 90 },
    { field: "clinic", headerName: "Clinic", minWidth: 160, flex: 1 },
    { field: "appointments_total", headerName: "Appointments", minWidth: 120 },
    {
      field: "actions",
      headerName: "Actions",
      minWidth: 110,
      sortable: false,
      renderCell: (params) => (
        <Button size="small" sx={{ minWidth: 0, px: 1 }} onClick={() => setSelectedId(params.row.id)}>
          Profile
        </Button>
      ),
    },
  ];

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Doctors"
        eyebrow="Clinical Network"
        subtitle="Every doctor currently registered on the Cuure platform, fetched live from the backend."
        actions={<ViewModeToggle value={activeViewMode} onChange={setViewMode} allowTable={!isCompact} />}
      />
      <SectionCard title="Doctor roster" subtitle="New self-registrations from the app appear here immediately.">
        <Stack direction={{ xs: "column", md: "row" }} spacing={2} mb={2} useFlexGap flexWrap="wrap">
          <TextField fullWidth label="Search doctors" value={query} onChange={(e) => setQuery(e.target.value)} sx={{ flex: 1, minWidth: { md: 260 } }} />
          <Button variant="outlined" onClick={() => setQuery("")}>
            Reset filters
          </Button>
        </Stack>
        <QueryState
          loading={loading}
          error={error}
          onRetry={reload}
          isEmpty={filtered.length === 0}
          emptyMessage="No doctors are registered yet."
        >
          <Typography variant="body2" color="text.secondary" mb={2}>
            Showing {filtered.length} of {doctors.length} doctors
          </Typography>
          {activeViewMode === "table" ? (
            <Box sx={{ height: 560 }}>
              <DataGrid
                rows={filtered}
                columns={columns}
                getRowId={(row) => row.id}
                rowHeight={72}
                pageSizeOptions={[10]}
                disableRowSelectionOnClick
                onRowClick={(params) => setSelectedId(params.row.id)}
              />
            </Box>
          ) : (
            <Box display="grid" gridTemplateColumns={{ xs: "1fr", lg: "repeat(2, 1fr)", xl: "repeat(3, 1fr)" }} gap={2}>
              {filtered.map((doctor) => (
                <SectionCard key={doctor.id} title={doctor.name} subtitle={doctor.specialization}>
                  <Stack spacing={1.25} sx={{ minWidth: 0 }}>
                    <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}><strong>Clinic:</strong> {doctor.clinic || "—"}</Typography>
                    <Typography variant="body2"><strong>Fee:</strong> ₹{doctor.fee}</Typography>
                    <Typography variant="body2"><strong>Rating:</strong> {doctor.rating}</Typography>
                    <Typography variant="body2"><strong>Availability:</strong> {formatTime(doctor.available_from)} – {formatTime(doctor.available_to)}</Typography>
                    <Button size="small" variant="contained" fullWidth={isCompact} onClick={() => setSelectedId(doctor.id)}>View profile</Button>
                  </Stack>
                </SectionCard>
              ))}
            </Box>
          )}
        </QueryState>
      </SectionCard>

      <Dialog open={!!selected} onClose={() => setSelectedId(null)} maxWidth="md" scroll="paper">
        {selected && (
          <>
            <DialogTitle>{selected.name}</DialogTitle>
            <DialogContent dividers>
              <Box display="grid" gridTemplateColumns={{ xs: "1fr", md: "repeat(2, 1fr)" }} gap={3} mt={1} sx={{ overflow: "hidden" }}>
                <SectionCard title="Provider summary">
                  <Stack spacing={1.25}>
                    <Typography sx={{ overflowWrap: "anywhere" }}><strong>Specialization:</strong> {selected.specialization}</Typography>
                    <Typography><strong>Experience:</strong> {selected.experience_years} yrs {selected.experience_months} mo</Typography>
                    <Typography><strong>Rating:</strong> {selected.rating}</Typography>
                    <Typography sx={{ overflowWrap: "anywhere" }}><strong>Clinic:</strong> {selected.clinic || "—"}</Typography>
                    <Typography sx={{ overflowWrap: "anywhere" }}><strong>Email:</strong> {selected.email || "—"}</Typography>
                  </Stack>
                </SectionCard>
                <SectionCard title="Appointments">
                  <Stack spacing={1.25}>
                    <Typography><strong>Completed appointments:</strong> {selected.appointments_completed}</Typography>
                    <Typography><strong>Total appointments:</strong> {selected.appointments_total}</Typography>
                    <Typography><strong>Availability:</strong> {formatTime(selected.available_from)} – {formatTime(selected.available_to)}</Typography>
                    <Typography><strong>Fee:</strong> ₹{selected.fee}</Typography>
                  </Stack>
                </SectionCard>
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 3 }}>
              <Button onClick={() => setSelectedId(null)}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Stack>
  );
}
