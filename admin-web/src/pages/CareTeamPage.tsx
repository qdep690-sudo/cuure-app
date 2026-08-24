import { useMemo, useState } from "react";
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography, useMediaQuery, useTheme } from "@mui/material";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import ViewModeToggle, { type ViewMode } from "../components/ViewModeToggle";
import { careProviders } from "../data/mockData";

export default function CareTeamPage() {
  const theme = useTheme();
  const isCompact = useMediaQuery(theme.breakpoints.down("lg"));
  const [query, setQuery] = useState("");
  const [providerType, setProviderType] = useState("All");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const activeViewMode = isCompact && viewMode === "table" ? "grid" : viewMode;

  const filtered = useMemo(
    () => {
      const normalizedQuery = query.trim().toLowerCase();

      return careProviders.filter((provider) => {
        const searchableText = [
          provider.id,
          provider.name,
          provider.providerType,
          provider.verification,
          provider.pricing,
          provider.availability,
          ...provider.services,
        ]
          .join(" ")
          .toLowerCase();
        const hit = normalizedQuery.length === 0 || searchableText.includes(normalizedQuery);
        const typeOk = providerType === "All" || provider.providerType === providerType;
        return hit && typeOk;
      });
    },
    [query, providerType]
  );

  const selected = careProviders.find((provider) => provider.id === selectedId) ?? null;

  const columns: GridColDef[] = [
    { field: "name", headerName: "Provider", minWidth: 170, flex: 1 },
    { field: "providerType", headerName: "Type", minWidth: 110 },
    { field: "pricing", headerName: "Pricing", minWidth: 130, flex: 0.8 },
    { field: "availability", headerName: "Availability", minWidth: 160, flex: 1 },
    { field: "assignedPatients", headerName: "Assigned Patients", minWidth: 120 },
    { field: "bookingsCompleted", headerName: "Completed", minWidth: 110 },
    { field: "verification", headerName: "Verification", minWidth: 110 },
    {
      field: "actions",
      headerName: "Actions",
      minWidth: 160,
      flex: 1,
      sortable: false,
      renderCell: (params) => (
        <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ py: 0.5, width: "100%" }}>
          <Button size="small" sx={{ minWidth: 0, px: 1 }} onClick={() => setSelectedId(params.row.id)}>Details</Button>
          <Button size="small" sx={{ minWidth: 0, px: 1 }} color="success">Verify</Button>
          <Button size="small" sx={{ minWidth: 0, px: 1 }} color="error">Suspend</Button>
        </Stack>
      ),
    },
  ];

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Nurses & Caretakers"
        eyebrow="Care Operations"
        subtitle="Manage credential verification, service pricing, assigned patients, and booking histories for the care team."
        actions={<ViewModeToggle value={activeViewMode} onChange={setViewMode} allowTable={!isCompact} />}
      />
      <SectionCard title="Care team roster" subtitle="Supports nurses and caretakers with verification and assignment workflows.">
        <Stack direction={{ xs: "column", md: "row" }} spacing={2} mb={2} useFlexGap flexWrap="wrap">
          <TextField fullWidth label="Search care team" value={query} onChange={(e) => setQuery(e.target.value)} sx={{ flex: 1, minWidth: { md: 260 } }} />
          <TextField select label="Type" value={providerType} onChange={(e) => setProviderType(e.target.value)} sx={{ minWidth: { xs: "100%", sm: 180 } }}>
            <MenuItem value="All">All</MenuItem>
            <MenuItem value="Nurse">Nurse</MenuItem>
            <MenuItem value="Caretaker">Caretaker</MenuItem>
          </TextField>
          <Button variant="outlined" fullWidth={isCompact} sx={{ minWidth: { sm: 160 } }} onClick={() => {
            setQuery("");
            setProviderType("All");
          }}>
            Reset filters
          </Button>
        </Stack>
        <Typography variant="body2" color="text.secondary" mb={2}>
          Showing {filtered.length} of {careProviders.length} providers
        </Typography>
        {activeViewMode === "table" ? (
          <Box sx={{ height: 560 }}>
            <DataGrid rows={filtered} columns={columns} getRowId={(row) => row.id} rowHeight={88} pageSizeOptions={[10]} disableRowSelectionOnClick onRowClick={(params) => setSelectedId(params.row.id)} />
          </Box>
        ) : activeViewMode === "grid" ? (
          <Box display="grid" gridTemplateColumns={{ xs: "1fr", lg: "repeat(2, 1fr)", xl: "repeat(3, 1fr)" }} gap={2}>
            {filtered.map((provider) => (
              <SectionCard key={provider.id} title={provider.name} subtitle={provider.providerType}>
                <Stack spacing={1.25} sx={{ minWidth: 0 }}>
                  <Chip size="small" label={provider.verification} color={provider.verification === "Approved" ? "success" : provider.verification === "Pending" ? "warning" : "error"} sx={{ width: "fit-content" }} />
                  <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}><strong>Services:</strong> {provider.services.join(", ")}</Typography>
                  <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}><strong>Pricing:</strong> {provider.pricing}</Typography>
                  <Typography variant="body2"><strong>Patients:</strong> {provider.assignedPatients}</Typography>
                  <Button size="small" variant="contained" fullWidth={isCompact} onClick={() => setSelectedId(provider.id)}>View details</Button>
                </Stack>
              </SectionCard>
            ))}
          </Box>
        ) : (
          <Stack spacing={2}>
            {filtered.map((provider) => (
              <Box key={provider.id} p={2} borderRadius={3} bgcolor="background.paper" sx={{ overflow: "hidden" }}>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2} justifyContent="space-between">
                  <Box sx={{ minWidth: 0 }}>
                    <Typography fontWeight={700}>{provider.name}</Typography>
                    <Typography color="text.secondary">{provider.providerType} · {provider.id}</Typography>
                    <Typography color="text.secondary" sx={{ overflowWrap: "anywhere" }}>{provider.availability}</Typography>
                  </Box>
                  <Chip size="small" label={provider.verification} color={provider.verification === "Approved" ? "success" : provider.verification === "Pending" ? "warning" : "error"} sx={{ alignSelf: "flex-start" }} />
                </Stack>
                <Stack direction={{ xs: "column", md: "row" }} spacing={2} mt={2}>
                  <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}><strong>Services:</strong> {provider.services.join(", ")}</Typography>
                  <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}><strong>Pricing:</strong> {provider.pricing}</Typography>
                  <Typography variant="body2"><strong>Completed:</strong> {provider.bookingsCompleted}</Typography>
                </Stack>
                <Button sx={{ mt: 2 }} size="small" variant="outlined" fullWidth={isCompact} onClick={() => setSelectedId(provider.id)}>Open provider</Button>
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
                <SectionCard title="Verification and services">
                  <Stack spacing={1.25}>
                    <Typography><strong>Role:</strong> {selected.providerType}</Typography>
                    <Typography><strong>Verification:</strong> {selected.verification}</Typography>
                    <Typography sx={{ overflowWrap: "anywhere" }}><strong>Services:</strong> {selected.services.join(", ")}</Typography>
                    <Typography sx={{ overflowWrap: "anywhere" }}><strong>Pricing:</strong> {selected.pricing}</Typography>
                  </Stack>
                </SectionCard>
                <SectionCard title="Load and availability">
                  <Stack spacing={1.25}>
                    <Typography><strong>Assigned patients:</strong> {selected.assignedPatients}</Typography>
                    <Typography><strong>Bookings completed:</strong> {selected.bookingsCompleted}</Typography>
                    <Typography sx={{ overflowWrap: "anywhere" }}><strong>Availability:</strong> {selected.availability}</Typography>
                  </Stack>
                </SectionCard>
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 3, flexDirection: { xs: "column", sm: "row" }, gap: 1 }}>
              <Button fullWidth={isCompact} onClick={() => setSelectedId(null)}>Close</Button>
              <Button fullWidth={isCompact} color="warning">Reassign patients</Button>
              <Button fullWidth={isCompact} variant="contained">Approve provider</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Stack>
  );
}