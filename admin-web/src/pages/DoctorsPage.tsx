import { useMemo, useState } from "react";
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Snackbar, Stack, TextField, Typography, useMediaQuery, useTheme } from "@mui/material";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import ViewModeToggle, { type ViewMode } from "../components/ViewModeToggle";
import { doctors } from "../data/mockData";
import type { Doctor } from "../types";

export default function DoctorsPage() {
  const theme = useTheme();
  const isCompact = useMediaQuery(theme.breakpoints.down("lg"));
  const [doctorRows, setDoctorRows] = useState<Doctor[]>(doctors);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);
  const activeViewMode = isCompact && viewMode === "table" ? "grid" : viewMode;

  const updateDoctorStatus = (doctorId: string, nextStatus: Doctor["status"]) => {
    setDoctorRows((currentRows) =>
      currentRows.map((doctor) =>
        doctor.id === doctorId ? { ...doctor, status: nextStatus } : doctor
      )
    );

    const doctor = doctorRows.find((item) => item.id === doctorId);
    if (doctor) {
      setSnackbarMessage(`${doctor.name} marked as ${nextStatus.toLowerCase()}.`);
    }
  };

  const filtered = useMemo(
    () => {
      const normalizedQuery = query.trim().toLowerCase();

      return doctorRows.filter((doctor) => {
        const searchableText = [
          doctor.id,
          doctor.name,
          doctor.specialization,
          doctor.clinic,
          doctor.status,
          doctor.availability,
        ]
          .join(" ")
          .toLowerCase();
        const hit = normalizedQuery.length === 0 || searchableText.includes(normalizedQuery);
        const statusOk = status === "All" || doctor.status === status;
        return hit && statusOk;
      });
    },
    [doctorRows, query, status]
  );

  const selected = doctorRows.find((doctor) => doctor.id === selectedId) ?? null;

  const columns: GridColDef[] = [
    { field: "name", headerName: "Doctor", minWidth: 170, flex: 1 },
    { field: "specialization", headerName: "Specialization", minWidth: 150, flex: 0.9 },
    { field: "experienceYears", headerName: "Experience", minWidth: 96, valueFormatter: (value) => `${value} yrs` },
    { field: "fees", headerName: "Fees", minWidth: 88, valueFormatter: (value) => `$${value}` },
    { field: "rating", headerName: "Rating", minWidth: 90 },
    { field: "availability", headerName: "Availability", minWidth: 170, flex: 1 },
    { field: "status", headerName: "Status", minWidth: 110 },
    {
      field: "actions",
      headerName: "Actions",
      minWidth: 160,
      flex: 1,
      sortable: false,
      renderCell: (params) => (
        <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ py: 0.5, width: "100%" }}>
          <Button size="small" sx={{ minWidth: 0, px: 1 }} onClick={() => setSelectedId(params.row.id)}>Profile</Button>
          <Button
            size="small"
            sx={{ minWidth: 0, px: 1 }}
            color="success"
            onClick={(event) => {
              event.stopPropagation();
              updateDoctorStatus(params.row.id, "Approved");
            }}
          >
            Approve
          </Button>
          <Button
            size="small"
            sx={{ minWidth: 0, px: 1 }}
            color="error"
            onClick={(event) => {
              event.stopPropagation();
              updateDoctorStatus(params.row.id, "Suspended");
            }}
          >
            Suspend
          </Button>
        </Stack>
      ),
    },
  ];

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Doctors"
        eyebrow="Clinical Network"
        subtitle="Review specialization, fees, working hours, performance, and operational trust signals for doctors."
        actions={<ViewModeToggle value={activeViewMode} onChange={setViewMode} allowTable={!isCompact} />}
      />
      <SectionCard title="Doctor roster" subtitle="Approval, suspension, and appointment history actions are structured for backend hookup later.">
        <Stack direction={{ xs: "column", md: "row" }} spacing={2} mb={2} useFlexGap flexWrap="wrap">
          <TextField fullWidth label="Search doctors" value={query} onChange={(e) => setQuery(e.target.value)} sx={{ flex: 1, minWidth: { md: 260 } }} />
          <TextField select label="Status" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: { xs: "100%", sm: 180 } }}>
            <MenuItem value="All">All</MenuItem>
            <MenuItem value="Approved">Approved</MenuItem>
            <MenuItem value="Pending">Pending</MenuItem>
            <MenuItem value="Suspended">Suspended</MenuItem>
            <MenuItem value="Rejected">Rejected</MenuItem>
          </TextField>
          <Button variant="outlined" fullWidth={isCompact} sx={{ minWidth: { sm: 160 } }} onClick={() => {
            setQuery("");
            setStatus("All");
          }}>
            Reset filters
          </Button>
        </Stack>
        <Typography variant="body2" color="text.secondary" mb={2}>
          Showing {filtered.length} of {doctorRows.length} doctors
        </Typography>
        {activeViewMode === "table" ? (
          <Box sx={{ height: 560 }}>
            <DataGrid rows={filtered} columns={columns} getRowId={(row) => row.id} rowHeight={88} pageSizeOptions={[10]} disableRowSelectionOnClick onRowClick={(params) => setSelectedId(params.row.id)} />
          </Box>
        ) : activeViewMode === "grid" ? (
          <Box display="grid" gridTemplateColumns={{ xs: "1fr", lg: "repeat(2, 1fr)", xl: "repeat(3, 1fr)" }} gap={2}>
            {filtered.map((doctor) => (
              <SectionCard key={doctor.id} title={doctor.name} subtitle={doctor.specialization}>
                <Stack spacing={1.25} sx={{ minWidth: 0 }}>
                  <Chip size="small" label={doctor.status} color={doctor.status === "Approved" ? "success" : doctor.status === "Pending" ? "warning" : "error"} sx={{ width: "fit-content" }} />
                  <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}><strong>Clinic:</strong> {doctor.clinic}</Typography>
                  <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}><strong>Availability:</strong> {doctor.availability}</Typography>
                  <Typography variant="body2"><strong>Fees:</strong> ${doctor.fees}</Typography>
                  <Typography variant="body2"><strong>Rating:</strong> {doctor.rating}</Typography>
                  <Button size="small" variant="contained" fullWidth={isCompact} onClick={() => setSelectedId(doctor.id)}>View profile</Button>
                </Stack>
              </SectionCard>
            ))}
          </Box>
        ) : (
          <Stack spacing={2}>
            {filtered.map((doctor) => (
              <Box key={doctor.id} p={2} borderRadius={3} bgcolor="background.paper" sx={{ overflow: "hidden" }}>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2} justifyContent="space-between">
                  <Box sx={{ minWidth: 0 }}>
                    <Typography fontWeight={700}>{doctor.name}</Typography>
                    <Typography color="text.secondary" sx={{ overflowWrap: "anywhere" }}>{doctor.specialization} · {doctor.clinic}</Typography>
                    <Typography color="text.secondary">{doctor.id}</Typography>
                  </Box>
                  <Chip size="small" label={doctor.status} color={doctor.status === "Approved" ? "success" : doctor.status === "Pending" ? "warning" : "error"} sx={{ alignSelf: "flex-start" }} />
                </Stack>
                <Stack direction={{ xs: "column", md: "row" }} spacing={2} mt={2}>
                  <Typography variant="body2"><strong>Fees:</strong> ${doctor.fees}</Typography>
                  <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}><strong>Availability:</strong> {doctor.availability}</Typography>
                  <Typography variant="body2"><strong>Rating:</strong> {doctor.rating}</Typography>
                </Stack>
                <Button sx={{ mt: 2 }} size="small" variant="outlined" fullWidth={isCompact} onClick={() => setSelectedId(doctor.id)}>Open doctor</Button>
              </Box>
            ))}
          </Stack>
        )}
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
                    <Typography><strong>Experience:</strong> {selected.experienceYears} years</Typography>
                    <Typography><strong>Rating:</strong> {selected.rating}</Typography>
                    <Typography sx={{ overflowWrap: "anywhere" }}><strong>Clinic:</strong> {selected.clinic}</Typography>
                  </Stack>
                </SectionCard>
                <SectionCard title="Appointments and policy">
                  <Stack spacing={1.25}>
                    <Typography><strong>Completed appointments:</strong> {selected.appointmentsCompleted}</Typography>
                    <Typography sx={{ overflowWrap: "anywhere" }}><strong>Availability:</strong> {selected.availability}</Typography>
                    <Typography><strong>Fees:</strong> ${selected.fees}</Typography>
                    <Typography sx={{ overflowWrap: "anywhere" }}><strong>Compliance note:</strong> Approval and suspension actions should be audited server-side.</Typography>
                  </Stack>
                </SectionCard>
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 3, flexDirection: { xs: "column", sm: "row" }, gap: 1 }}>
              <Button fullWidth={isCompact} onClick={() => setSelectedId(null)}>Close</Button>
              <Button
                fullWidth={isCompact}
                variant="outlined"
                color="warning"
                onClick={() => updateDoctorStatus(selected.id, "Rejected")}
              >
                Reject
              </Button>
              <Button
                fullWidth={isCompact}
                variant="contained"
                color="success"
                onClick={() => updateDoctorStatus(selected.id, "Approved")}
              >
                Approve doctor
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      <Snackbar open={!!snackbarMessage} autoHideDuration={2500} onClose={() => setSnackbarMessage(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert onClose={() => setSnackbarMessage(null)} severity="success" variant="filled" sx={{ width: "100%" }}>
          {snackbarMessage}
        </Alert>
      </Snackbar>
    </Stack>
  );
}