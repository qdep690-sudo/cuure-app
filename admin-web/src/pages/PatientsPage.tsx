import { useMemo, useState } from "react";
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography, useMediaQuery, useTheme } from "@mui/material";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import ViewModeToggle, { type ViewMode } from "../components/ViewModeToggle";
import { patients } from "../data/mockData";

export default function PatientsPage() {
  const theme = useTheme();
  const isCompact = useMediaQuery(theme.breakpoints.down("md"));
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [selectedId, setSelectedId] = useState<string | null>(patients[0]?.id ?? null);
  const activeViewMode = isCompact && viewMode === "table" ? "grid" : viewMode;

  const filtered = useMemo(
    () => {
      const normalizedQuery = query.trim().toLowerCase();

      return patients.filter((patient) => {
        const searchableText = [
          patient.id,
          patient.name,
          patient.email,
          patient.city,
          patient.phone,
          patient.status,
          ...patient.chronicConditions,
        ]
          .join(" ")
          .toLowerCase();
        const hit = normalizedQuery.length === 0 || searchableText.includes(normalizedQuery);
        const statusOk = status === "All" || patient.status === status;
        return hit && statusOk;
      });
    },
    [query, status]
  );

  const selected = patients.find((patient) => patient.id === selectedId) ?? null;

  const columns: GridColDef[] = [
    { field: "name", headerName: "Patient", flex: 1.2, minWidth: 180 },
    { field: "city", headerName: "City", minWidth: 120 },
    { field: "phone", headerName: "Phone", minWidth: 150 },
    { field: "totalAppointments", headerName: "Appointments", type: "number", minWidth: 120 },
    { field: "lifetimeSpend", headerName: "Lifetime Spend", minWidth: 130, valueFormatter: (value) => `$${value}` },
    {
      field: "status",
      headerName: "Status",
      minWidth: 120,
      renderCell: (params) => <Chip size="small" color={params.value === "Active" ? "success" : "error"} label={params.value} />,
    },
    {
      field: "actions",
      headerName: "Actions",
      minWidth: 180,
      flex: 1,
      sortable: false,
      renderCell: (params) => (
        <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ py: 0.5, width: "100%" }}>
          <Button size="small" sx={{ minWidth: 0, px: 1 }} onClick={() => setSelectedId(params.row.id)}>Profile</Button>
          <Button size="small" sx={{ minWidth: 0, px: 1 }} color={params.row.status === "Active" ? "error" : "success"}>{params.row.status === "Active" ? "Suspend" : "Activate"}</Button>
        </Stack>
      ),
    },
  ];

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Patients"
        eyebrow="Patient Management"
        subtitle="Search, review medical context, inspect appointment history, and manage account state safely."
        actions={<ViewModeToggle value={activeViewMode} onChange={setViewMode} allowTable={!isCompact} />}
      />
      <SectionCard title="Patient list" subtitle="Search by name, email, or city. Use the profile dialog for sensitive details.">
        <Stack direction={{ xs: "column", md: "row" }} spacing={2} mb={2}>
          <TextField fullWidth label="Search patients" value={query} onChange={(e) => setQuery(e.target.value)} />
          <TextField select label="Status" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 180 }}>
            <MenuItem value="All">All</MenuItem>
            <MenuItem value="Active">Active</MenuItem>
            <MenuItem value="Suspended">Suspended</MenuItem>
          </TextField>
          <Button variant="outlined" onClick={() => {
            setQuery("");
            setStatus("All");
          }}>
            Reset filters
          </Button>
        </Stack>
        <Typography variant="body2" color="text.secondary" mb={2}>
          Showing {filtered.length} of {patients.length} patients
        </Typography>
        {activeViewMode === "table" ? (
          <Box sx={{ height: 560 }}>
            <DataGrid rows={filtered} columns={columns} getRowId={(row) => row.id} rowHeight={72} pageSizeOptions={[10]} disableRowSelectionOnClick onRowClick={(params) => setSelectedId(params.row.id)} />
          </Box>
        ) : activeViewMode === "grid" ? (
          <Box display="grid" gridTemplateColumns={{ xs: "1fr", sm: "repeat(2, 1fr)", xl: "repeat(3, 1fr)" }} gap={2}>
            {filtered.map((patient) => (
              <SectionCard key={patient.id} title={patient.name} subtitle={`${patient.city} · ${patient.phone}`}>
                <Stack spacing={1.25}>
                  <Chip size="small" color={patient.status === "Active" ? "success" : "error"} label={patient.status} sx={{ width: "fit-content" }} />
                  <Typography variant="body2"><strong>Conditions:</strong> {patient.chronicConditions.join(", ")}</Typography>
                  <Typography variant="body2"><strong>Appointments:</strong> {patient.totalAppointments}</Typography>
                  <Typography variant="body2"><strong>Spend:</strong> ${patient.lifetimeSpend}</Typography>
                  <Button size="small" variant="contained" onClick={() => setSelectedId(patient.id)}>View profile</Button>
                </Stack>
              </SectionCard>
            ))}
          </Box>
        ) : (
          <Stack spacing={2}>
            {filtered.map((patient) => (
              <Box key={patient.id} p={2} borderRadius={3} bgcolor="background.paper">
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2} justifyContent="space-between">
                  <Box>
                    <Typography fontWeight={700}>{patient.name}</Typography>
                    <Typography color="text.secondary">{patient.id} · {patient.email}</Typography>
                    <Typography color="text.secondary">{patient.city} · {patient.phone}</Typography>
                  </Box>
                  <Chip size="small" color={patient.status === "Active" ? "success" : "error"} label={patient.status} sx={{ alignSelf: "flex-start" }} />
                </Stack>
                <Stack direction={{ xs: "column", md: "row" }} spacing={2} mt={2}>
                  <Typography variant="body2"><strong>Conditions:</strong> {patient.chronicConditions.join(", ")}</Typography>
                  <Typography variant="body2"><strong>Appointments:</strong> {patient.totalAppointments}</Typography>
                  <Typography variant="body2"><strong>Spend:</strong> ${patient.lifetimeSpend}</Typography>
                </Stack>
                <Button sx={{ mt: 2 }} size="small" variant="outlined" onClick={() => setSelectedId(patient.id)}>Open patient</Button>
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
              <Box display="grid" gridTemplateColumns={{ xs: "1fr", md: "repeat(2, 1fr)" }} gap={3} mt={1}>
                <SectionCard title="Medical information">
                  <Stack spacing={1.25}>
                    <Typography><strong>Age:</strong> {selected.age}</Typography>
                    <Typography><strong>Gender:</strong> {selected.gender}</Typography>
                    <Typography><strong>Conditions:</strong> {selected.chronicConditions.join(", ")}</Typography>
                    <Typography><strong>Risk note:</strong> Display only minimum necessary PHI in the UI layer.</Typography>
                  </Stack>
                </SectionCard>
                <SectionCard title="Commercial profile">
                  <Stack spacing={1.25}>
                    <Typography><strong>Appointment history:</strong> {selected.totalAppointments}</Typography>
                    <Typography><strong>Payments:</strong> ${selected.lifetimeSpend}</Typography>
                    <Typography><strong>Reviews:</strong> {selected.reviewAverage}/5</Typography>
                    <Typography><strong>Status:</strong> {selected.status}</Typography>
                  </Stack>
                </SectionCard>
              </Box>
            </DialogContent>
            <DialogActions sx={{ flexDirection: { xs: "column", sm: "row" }, gap: 1 }}>
              <Button fullWidth={isCompact} onClick={() => setSelectedId(null)}>Close</Button>
              <Button fullWidth={isCompact} color={selected.status === "Active" ? "error" : "success"} variant="contained">
                {selected.status === "Active" ? "Suspend patient" : "Activate patient"}
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Stack>
  );
}