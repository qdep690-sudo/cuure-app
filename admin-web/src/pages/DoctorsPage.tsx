import { useEffect, useMemo, useState } from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography, useMediaQuery, useTheme } from "@mui/material";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatusChip from "../components/StatusChip";
import ViewModeToggle, { type ViewMode } from "../components/ViewModeToggle";
import QueryState from "../components/QueryState";
import { useAdminQuery } from "../hooks/useAdminQuery";
import { adminApi, type AdminDoctor } from "../services/adminApi";
import type { StatusTone } from "../types";

function formatTime(value: string | null) {
  if (!value) return "—";
  return value.slice(0, 5);
}

function formatDate(value: string) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString();
}

function verificationTone(status: AdminDoctor["verification_status"]): StatusTone {
  if (status === "approved") return "approved";
  if (status === "rejected") return "rejected";
  if (status === "pending") return "pending";
  return "inactive";
}

const COMMON_REJECTION_REASONS = [
  "Document is invalid",
  "Document has expired",
  "Document details do not match",
  "Document appears to be fraudulent",
];

export default function DoctorsPage() {
  const theme = useTheme();
  const isCompact = useMediaQuery(theme.breakpoints.down("lg"));
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | AdminDoctor["verification_status"]>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [showMoreReasons, setShowMoreReasons] = useState(false);
  const [customReason, setCustomReason] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [documentPreview, setDocumentPreview] = useState<{ url: string; contentType: string; name: string } | null>(null);
  const [documentLoading, setDocumentLoading] = useState(false);
  const activeViewMode = isCompact && viewMode === "table" ? "grid" : viewMode;

  const { data, loading, error, reload } = useAdminQuery(() => adminApi.getDoctors(), []);
  const doctors = data ?? [];

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return doctors.filter((doctor) => {
      if (statusFilter !== "all" && doctor.verification_status !== statusFilter) return false;
      if (!normalizedQuery) return true;
      const searchableText = [
        doctor.id,
        doctor.name,
        doctor.specialization,
        doctor.clinic,
        doctor.email,
        doctor.license_number,
      ]
        .join(" ")
        .toLowerCase();
      return searchableText.includes(normalizedQuery);
    });
  }, [doctors, query, statusFilter]);

  const selected = doctors.find((doctor) => doctor.id === selectedId) ?? null;
  const pendingCount = doctors.filter((doctor) => doctor.verification_status === "pending").length;

  const review = async (action: "approve" | "reject", reason = rejectReason) => {
    if (!selected) return;
    if (action === "reject" && !reason.trim()) {
      setActionError("Please provide a rejection reason");
      return;
    }
    setBusy(true);
    setActionError("");
    try {
      await adminApi.reviewDoctorVerification(selected.id, action, reason);
      setRejectReason("");
      setShowRejectDialog(false);
      reload();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Could not update verification");
    } finally {
      setBusy(false);
    }
  };

  const handleRejectClick = () => {
    setShowRejectDialog(true);
    setRejectReason("");
    setShowMoreReasons(false);
    setCustomReason("");
    setActionError("");
  };

  const selectCommonReason = (reason: string) => {
    setRejectReason(reason);
  };

  const openDocument = async () => {
    if (!selected?.license_document_url) return;
    setActionError("");
    setDocumentLoading(true);
    try {
      const preview = await adminApi.getDoctorLicensePreview(selected.id);
      setDocumentPreview({
        ...preview,
        name: selected.license_document_name || "License document",
      });
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Could not open document");
    } finally {
      setDocumentLoading(false);
    }
  };

  useEffect(() => () => {
    if (documentPreview) URL.revokeObjectURL(documentPreview.url);
  }, [documentPreview]);

  const columns: GridColDef<AdminDoctor>[] = [
    { field: "name", headerName: "Doctor", minWidth: 170, flex: 1 },
    { field: "email", headerName: "Email", minWidth: 180, flex: 1 },
    { field: "license_number", headerName: "KMC / License", minWidth: 140 },
    {
      field: "verification_status",
      headerName: "Verification",
      minWidth: 130,
      renderCell: (params) => <StatusChip status={verificationTone(params.row.verification_status)} />,
    },
    {
      field: "verification_submitted_at",
      headerName: "Submitted",
      minWidth: 160,
      valueFormatter: (value) => formatDate(String(value || "")),
    },
    { field: "specialization", headerName: "Specialization", minWidth: 140 },
    {
      field: "actions",
      headerName: "Actions",
      minWidth: 110,
      sortable: false,
      renderCell: (params) => (
        <Button size="small" sx={{ minWidth: 0, px: 1 }} onClick={() => setSelectedId(params.row.id)}>
          Review
        </Button>
      ),
    },
  ];

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Doctors"
        eyebrow="Clinical Network"
        subtitle="Review medical licenses, approve or reject new doctors, and browse the live roster."
        actions={<ViewModeToggle value={activeViewMode} onChange={setViewMode} allowTable={!isCompact} />}
      />
      <SectionCard title="Doctor verification" subtitle={`${pendingCount} pending review${pendingCount === 1 ? "" : "s"}.`}>
        <Stack direction={{ xs: "column", md: "row" }} spacing={2} mb={2} useFlexGap flexWrap="wrap">
          <TextField fullWidth label="Search doctors" value={query} onChange={(e) => setQuery(e.target.value)} sx={{ flex: 1, minWidth: { md: 260 } }} />
          {(["all", "pending", "approved", "rejected", "unsubmitted"] as const).map((status) => (
            <Button key={status} variant={statusFilter === status ? "contained" : "outlined"} onClick={() => setStatusFilter(status)}>
              {status}
            </Button>
          ))}
          <Button variant="outlined" onClick={() => { setQuery(""); setStatusFilter("all"); }}>
            Reset filters
          </Button>
        </Stack>
        <QueryState
          loading={loading}
          error={error}
          onRetry={reload}
          isEmpty={filtered.length === 0}
          emptyMessage="No doctors match this verification filter."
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
                <SectionCard key={doctor.id} title={doctor.name} subtitle={doctor.email || doctor.specialization}>
                  <Stack spacing={1.25} sx={{ minWidth: 0 }}>
                    <StatusChip status={verificationTone(doctor.verification_status)} />
                    <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}><strong>KMC / License:</strong> {doctor.license_number || "—"}</Typography>
                    <Typography variant="body2"><strong>Submitted:</strong> {formatDate(doctor.verification_submitted_at)}</Typography>
                    <Button size="small" variant="contained" fullWidth={isCompact} onClick={() => setSelectedId(doctor.id)}>Review verification</Button>
                  </Stack>
                </SectionCard>
              ))}
            </Box>
          )}
        </QueryState>
      </SectionCard>

      <Dialog open={showRejectDialog} onClose={() => setShowRejectDialog(false)} maxWidth="sm" scroll="paper">
        <DialogTitle>Reject verification</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} mt={1}>
            <Typography variant="body2" color="text.secondary">
              Select a reason for rejection:
            </Typography>
            <Stack spacing={1}>
              {COMMON_REJECTION_REASONS.map((reason) => (
                <Button
                  key={reason}
                  variant={rejectReason === reason ? "contained" : "outlined"}
                  onClick={() => selectCommonReason(reason)}
                  sx={{ justifyContent: "flex-start" }}
                >
                  {reason}
                </Button>
              ))}
            </Stack>
            {!showMoreReasons && (
              <Button variant="text" onClick={() => setShowMoreReasons(true)}>
                More reasons
              </Button>
            )}
            {showMoreReasons && (
              <TextField
                label="Custom reason"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                multiline
                minRows={3}
                placeholder="Enter your reason for rejection..."
              />
            )}
            {actionError ? <Typography color="error">{actionError}</Typography> : null}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, gap: 1 }}>
          <Button onClick={() => setShowRejectDialog(false)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            disabled={busy || !rejectReason.trim()}
            onClick={() => {
              const finalReason = showMoreReasons && customReason.trim() ? customReason.trim() : rejectReason;
              setRejectReason(finalReason);
              review("reject", finalReason).then(() => setShowRejectDialog(false));
            }}
          >
            Confirm rejection
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!selected && !showRejectDialog} onClose={() => setSelectedId(null)} maxWidth="md" scroll="paper">
        {selected && (
          <>
            <DialogTitle>{selected.name}</DialogTitle>
            <DialogContent dividers>
              <Box display="grid" gridTemplateColumns={{ xs: "1fr", md: "repeat(2, 1fr)" }} gap={3} mt={1} sx={{ overflow: "hidden" }}>
                <SectionCard title="Doctor verification">
                  <Stack spacing={1.25}>
                    <StatusChip status={verificationTone(selected.verification_status)} />
                    <Typography sx={{ overflowWrap: "anywhere" }}><strong>Email:</strong> {selected.email || "—"}</Typography>
                    <Typography sx={{ overflowWrap: "anywhere" }}><strong>Doctor License / KMC Number:</strong> {selected.license_number || "—"}</Typography>
                    <Typography><strong>Submitted:</strong> {formatDate(selected.verification_submitted_at)}</Typography>
                    <Typography><strong>Reviewed:</strong> {formatDate(selected.verification_reviewed_at)}</Typography>
                    {selected.verification_rejection_reason ? (
                      <Typography><strong>Rejection reason:</strong> {selected.verification_rejection_reason}</Typography>
                    ) : null}
                    <Button
                      variant="outlined"
                      disabled={!selected.license_document_url || documentLoading}
                      onClick={openDocument}
                    >
                      {documentLoading ? "Loading document..." : `View ${selected.license_document_name || "certificate"}`}
                    </Button>
                    {actionError ? <Typography color="error">{actionError}</Typography> : null}
                  </Stack>
                </SectionCard>
                <SectionCard title="Provider summary">
                  <Stack spacing={1.25}>
                    <Typography sx={{ overflowWrap: "anywhere" }}><strong>Specialization:</strong> {selected.specialization || "—"}</Typography>
                    <Typography><strong>Experience:</strong> {selected.experience_years} yrs {selected.experience_months} mo</Typography>
                    <Typography><strong>Rating:</strong> {selected.rating}</Typography>
                    <Typography sx={{ overflowWrap: "anywhere" }}><strong>Clinic:</strong> {selected.clinic || "—"}</Typography>
                    <Typography><strong>Availability:</strong> {formatTime(selected.available_from)} – {formatTime(selected.available_to)}</Typography>
                    <Typography><strong>Completed appointments:</strong> {selected.appointments_completed}</Typography>
                    <Typography><strong>Fee:</strong> ₹{selected.fee}</Typography>
                  </Stack>
                </SectionCard>
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 3, gap: 1, flexWrap: "wrap" }}>
              <Button onClick={() => setSelectedId(null)}>Close</Button>
              <Button color="error" variant="outlined" disabled={busy || selected.verification_status === "rejected"} onClick={handleRejectClick}>
                Reject
              </Button>
              <Button variant="contained" disabled={busy || selected.verification_status === "approved" || !selected.license_document_url} onClick={() => review("approve")}>
                Approve
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
      <Dialog
        open={Boolean(documentPreview)}
        onClose={() => setDocumentPreview(null)}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle>{documentPreview?.name}</DialogTitle>
        <DialogContent dividers sx={{ height: "75vh", p: 1 }}>
          {documentPreview?.contentType === "application/pdf" ? (
            <Box component="iframe" src={documentPreview.url} title={documentPreview.name} sx={{ width: "100%", height: "100%", border: 0 }} />
          ) : (
            <Box component="img" src={documentPreview?.url} alt={documentPreview?.name} sx={{ display: "block", maxWidth: "100%", maxHeight: "100%", mx: "auto", objectFit: "contain" }} />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDocumentPreview(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
