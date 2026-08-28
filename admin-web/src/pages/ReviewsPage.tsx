import { useState } from "react";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Rating, Stack, Typography, useMediaQuery, useTheme } from "@mui/material";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import { reviews } from "../data/mockData";

// The backend has no Review model yet, so this page still shows sample data.

export default function ReviewsPage() {
  const theme = useTheme();
  const isCompact = useMediaQuery(theme.breakpoints.down("md"));
  const [selectedId, setSelectedId] = useState<string | null>(reviews[0]?.id ?? null);
  const selected = reviews.find((review) => review.id === selectedId) ?? null;

  const columns: GridColDef[] = [
    { field: "patientName", headerName: "Patient", minWidth: 140 },
    { field: "targetName", headerName: "Target", minWidth: 160 },
    { field: "targetType", headerName: "Type", minWidth: 120 },
    { field: "rating", headerName: "Rating", minWidth: 120, renderCell: (params) => <Rating readOnly value={params.value} size="small" /> },
    { field: "date", headerName: "Date", minWidth: 120 },
    { field: "status", headerName: "Status", minWidth: 120 },
    {
      field: "actions",
      headerName: "Actions",
      minWidth: 210,
      flex: 1,
      sortable: false,
      renderCell: (params) => (
        <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ py: 0.5, width: "100%" }}>
          <Button size="small" sx={{ minWidth: 0, px: 1 }} onClick={() => setSelectedId(params.row.id)}>Inspect</Button>
          <Button size="small" sx={{ minWidth: 0, px: 1 }}>Approve</Button>
          <Button size="small" sx={{ minWidth: 0, px: 1 }} color="warning">Flag</Button>
        </Stack>
      ),
    },
  ];

  return (
    <Stack spacing={3}>
      <PageHeader title="Reviews" eyebrow="Trust & Quality" subtitle="Moderate patient reviews, evaluate ratings, and hide or flag problematic content before it becomes visible in the product." />
      <Alert severity="info">Demo data — the backend does not have a reviews model yet, so this page is not connected to real data.</Alert>
      <SectionCard title="Review moderation queue" subtitle="Designed for safe moderation workflows and future server-side audit enforcement.">
        <Box sx={{ height: 520 }}>
          <DataGrid rows={reviews} columns={columns} getRowId={(row) => row.id} rowHeight={88} pageSizeOptions={[10]} onRowClick={(params) => setSelectedId(params.row.id)} />
        </Box>
      </SectionCard>

      <Dialog open={!!selected} onClose={() => setSelectedId(null)} maxWidth="sm" scroll="paper">
        {selected && (
          <>
            <DialogTitle>Review by {selected.patientName}</DialogTitle>
            <DialogContent dividers>
              <Stack spacing={2} mt={1}>
                <Typography><strong>Provider:</strong> {selected.targetName} ({selected.targetType})</Typography>
                <Rating readOnly value={selected.rating} />
                <Typography color="text.secondary">{selected.comment}</Typography>
                <Typography variant="body2">Current moderation state: {selected.status}</Typography>
              </Stack>
            </DialogContent>
            <DialogActions sx={{ flexDirection: { xs: "column", sm: "row" }, gap: 1 }}>
              <Button fullWidth={isCompact} onClick={() => setSelectedId(null)}>Close</Button>
              <Button fullWidth={isCompact} color="warning">Hide</Button>
              <Button fullWidth={isCompact} variant="contained">Approve review</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Stack>
  );
}