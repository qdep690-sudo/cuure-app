import { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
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
  const [rejectingNurseId, setRejectingNurseId] = useState<string | null>(null);
const [rejectionReason, setRejectionReason] = useState("");
const [reviewLoading, setReviewLoading] = useState(false);
const [documentLoading, setDocumentLoading] = useState(false);
const [actionError, setActionError] = useState("");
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

  const handleViewCertificate = async (nurseId: string) => {
  try {
    setDocumentLoading(true);
    setActionError("");
    await adminApi.openNurseCertificate(nurseId);
  } catch (error) {
    setActionError(
      error instanceof Error
        ? error.message
        : "Unable to open certificate.",
    );
  } finally {
    setDocumentLoading(false);
  }
};
  const selected = nurses.find((nurse) => nurse.id === selectedId) ?? null;
  const handleApprove = async (nurseId: string) => {
  try {
    setReviewLoading(true);
    setActionError("");

    await adminApi.reviewNurseVerification(nurseId, "approve");
    await reload();
  } catch (error) {
    setActionError(
      error instanceof Error ? error.message : "Unable to approve provider."
    );
  } finally {
    setReviewLoading(false);
  }
};

const handleReject = async () => {
  if (!rejectingNurseId || !rejectionReason.trim()) {
    setActionError("Please enter a rejection reason.");
    return;
  }

  try {
    setReviewLoading(true);
    setActionError("");

    await adminApi.reviewNurseVerification(
      rejectingNurseId,
      "reject",
      rejectionReason.trim()
    );

    setRejectingNurseId(null);
    setRejectionReason("");
    await reload();
  } catch (error) {
    setActionError(
      error instanceof Error ? error.message : "Unable to reject provider."
    );
  } finally {
    setReviewLoading(false);
  }
};

  const columns: GridColDef<AdminNurse>[] = [
    { field: "name", headerName: "Provider", minWidth: 170, flex: 1 },
    { field: "role", headerName: "Role", minWidth: 110 },
    { field: "fee", headerName: "Fee", minWidth: 100, valueFormatter: (value) => `₹${value}` },
    { field: "clinic", headerName: "Clinic", minWidth: 150, flex: 0.8 },
    { field: "bookings_total", headerName: "Bookings", minWidth: 110 },
    { field: "bookings_completed", headerName: "Completed", minWidth: 110 },
    {
  field: "verification_status",
  headerName: "Verification",
  minWidth: 130,
  renderCell: (params) => (
    <Chip
      size="small"
      label={params.row.verification_status}
      color={
        params.row.verification_status === "approved"
          ? "success"
          : params.row.verification_status === "rejected"
          ? "error"
          : "warning"
      }
    />
  ),
},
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
      {actionError && !rejectingNurseId && (
  <Alert severity="error" onClose={() => setActionError("")}>
    {actionError}
  </Alert>
)}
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
                <SectionCard title="Verification review">
  <Stack spacing={2}>
    <Typography>
      <strong>Status:</strong>{" "}
      <Chip
        size="small"
        label={selected.verification_status}
        color={
          selected.verification_status === "approved"
            ? "success"
            : selected.verification_status === "rejected"
            ? "error"
            : "warning"
        }
      />
    </Typography>

    <Typography>
      <strong>Qualification:</strong> {selected.qualification || "—"}
    </Typography>
    {selected.certificate_image && (
  <Button
    variant="outlined"
    color="primary"
    disabled={documentLoading}
    onClick={() => handleViewCertificate(selected.id)}
  >
    {documentLoading ? "Opening..." : "View Certificate"}
  </Button>
)}

    <Typography>
      <strong>Submitted:</strong>{" "}
      {selected.verification_submitted_at || "—"}
    </Typography>

    {selected.verification_rejection_reason && (
      <Typography>
        <strong>Rejection reason:</strong>{" "}
        {selected.verification_rejection_reason}
      </Typography>
    )}

    {selected.verification_status !== "approved" && (
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
        <Button
          variant="contained"
          color="success"
          disabled={reviewLoading}
          onClick={() => handleApprove(selected.id)}
        >
          Approve
        </Button>

        <Button
          variant="outlined"
          color="error"
          disabled={reviewLoading}
          onClick={() => {
            setActionError("");
            setRejectingNurseId(selected.id);
          }}
        >
          Reject
        </Button>
        <Dialog
  open={!!rejectingNurseId}
  onClose={() => {
    if (!reviewLoading) {
      setRejectingNurseId(null);
      setRejectionReason("");
      setActionError("");
    }
  }}
  fullWidth
  maxWidth="sm"
>
  <DialogTitle>Reject Nurse / Caretaker</DialogTitle>

  <DialogContent>
    <Stack spacing={2} mt={1}>
      <Typography variant="body2" color="text.secondary">
        Please provide a reason for rejecting this provider's verification.
      </Typography>

      <TextField
        label="Rejection reason"
        multiline
        rows={4}
        fullWidth
        required
        value={rejectionReason}
        onChange={(e) => setRejectionReason(e.target.value)}
      />

      {actionError && <Alert severity="error">{actionError}</Alert>}
    </Stack>
  </DialogContent>

  <DialogActions sx={{ px: 3, pb: 2 }}>
    <Button
      disabled={reviewLoading}
      onClick={() => {
        setRejectingNurseId(null);
        setRejectionReason("");
        setActionError("");
      }}
    >
      Cancel
    </Button>

    <Button
      color="error"
      variant="contained"
      disabled={reviewLoading || !rejectionReason.trim()}
      onClick={handleReject}
    >
      Confirm Rejection
    </Button>
  </DialogActions>
</Dialog>
      </Stack>
    )}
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
