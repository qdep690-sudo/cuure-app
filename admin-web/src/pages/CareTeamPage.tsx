import { useMemo, useState } from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography, useMediaQuery, useTheme } from "@mui/material";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import ViewModeToggle, { type ViewMode } from "../components/ViewModeToggle";
import QueryState from "../components/QueryState";
import { useAdminQuery } from "../hooks/useAdminQuery";
import { adminApi, type AdminNurse } from "../services/adminApi";

function formatTime(value: string | null) {
  if (!value) return "—";
  return value.slice(0, 5);
}

export default function CareTeamPage() {
  const theme = useTheme();
  const isCompact = useMediaQuery(theme.breakpoints.down("lg"));
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const activeViewMode = isCompact && viewMode === "table" ? "grid" : viewMode;

  const { data, loading, error, reload } = useAdminQuery(() => adminApi.getNurses(), []);
  const nurses = data ?? [];
  const roles = useMemo(() => Array.from(new Set(nurses.map((n) => n.role))).sort(), [nurses]);

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return nurses.filter((nurse) => {
      const searchableText = [nurse.id, nurse.name, nurse.role, nurse.clinic, nurse.email].join(" ").toLowerCase();
      const hit = normalizedQuery.length === 0 || searchableText.includes(normalizedQuery);
      const roleOk = roleFilter === "All" || nurse.role === roleFilter;
      return hit && roleOk;
    });
  }, [nurses, query, roleFilter]);

  const selected = nurses.find((nurse) => nurse.id === selectedId) ?? null;

  const columns: GridColDef<AdminNurse>[] = [
    { field: "name", headerName: "Provider", minWidth: 170, flex: 1 },
    { field: "role", headerName: "Role", minWidth: 110 },
    { field: "fee", headerName: "Fee", minWidth: 100, valueFormatter: (value) => `₹${value}` },
    { field: "clinic", headerName: "Clinic", minWidth: 150, flex: 0.8 },
    { field: "bookings_total", headerName: "Bookings", minWidth: 110 },
    { field: "bookings_completed", headerName: "Completed", minWidth: 110 },
    {
      field: "actions",
      headerName: "Actions",
      minWidth: 110,
      sortable: false,
      renderCell: (params) => (
        <Button size="small" sx={{ minWidth: 0, px: 1 }} onClick={() => setSelectedId(params.row.id)}>
          Details
        </Button>
      ),
    },
  ];

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Nurses & Caretakers"
        eyebrow="Care Operations"
        subtitle="Every nurse/caretaker currently registered on the Cuure platform, fetched live from the backend."
        actions={<ViewModeToggle value={activeViewMode} onChange={setViewMode} allowTable={!isCompact} />}
      />
      <SectionCard title="Care team roster" subtitle="New self-registrations from the app appear here immediately.">
        <Stack direction={{ xs: "column", md: "row" }} spacing={2} mb={2} useFlexGap flexWrap="wrap">
          <TextField fullWidth label="Search care team" value={query} onChange={(e) => setQuery(e.target.value)} sx={{ flex: 1, minWidth: { md: 260 } }} />
          <TextField select label="Role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} sx={{ minWidth: { xs: "100%", sm: 180 } }}>
            <MenuItem value="All">All</MenuItem>
            {roles.map((role) => (
              <MenuItem key={role} value={role}>{role}</MenuItem>
            ))}
          </TextField>
          <Button variant="outlined" fullWidth={isCompact} onClick={() => { setQuery(""); setRoleFilter("All"); }}>
            Reset filters
          </Button>
        </Stack>
        <QueryState
          loading={loading}
          error={error}
          onRetry={reload}
          isEmpty={filtered.length === 0}
          emptyMessage="No nurses or caretakers are registered yet."
        >
          <Typography variant="body2" color="text.secondary" mb={2}>
            Showing {filtered.length} of {nurses.length} providers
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
              {filtered.map((nurse) => (
                <SectionCard key={nurse.id} title={nurse.name} subtitle={nurse.role}>
                  <Stack spacing={1.25} sx={{ minWidth: 0 }}>
                    <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}><strong>Clinic:</strong> {nurse.clinic || "—"}</Typography>
                    <Typography variant="body2"><strong>Fee:</strong> ₹{nurse.fee}</Typography>
                    <Typography variant="body2"><strong>Bookings:</strong> {nurse.bookings_total}</Typography>
                    <Button size="small" variant="contained" fullWidth={isCompact} onClick={() => setSelectedId(nurse.id)}>View details</Button>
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
                    <Typography><strong>Role:</strong> {selected.role}</Typography>
                    <Typography><strong>Experience:</strong> {selected.experience_years} yrs {selected.experience_months} mo</Typography>
                    <Typography sx={{ overflowWrap: "anywhere" }}><strong>Clinic:</strong> {selected.clinic || "—"}</Typography>
                    <Typography sx={{ overflowWrap: "anywhere" }}><strong>Email:</strong> {selected.email || "—"}</Typography>
                  </Stack>
                </SectionCard>
                <SectionCard title="Load and availability">
                  <Stack spacing={1.25}>
                    <Typography><strong>Total bookings:</strong> {selected.bookings_total}</Typography>
                    <Typography><strong>Completed bookings:</strong> {selected.bookings_completed}</Typography>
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
