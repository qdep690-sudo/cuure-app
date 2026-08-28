import { Alert, Box, Button, Stack, Typography } from "@mui/material";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatusChip from "../components/StatusChip";
import type { Payment } from "../types";

const payments: Payment[] = [];

export default function PaymentsPage() {
  const totalRevenue = payments.reduce((sum, item) => sum + item.amount, 0);
  const totalCommission = payments.reduce((sum, item) => sum + item.commission, 0);
  const totalPayout = payments.reduce((sum, item) => sum + item.payout, 0);

  const columns: GridColDef[] = [
    { field: "id", headerName: "Txn ID", minWidth: 120 },
    { field: "patientName", headerName: "Patient", minWidth: 150 },
    { field: "providerName", headerName: "Provider", minWidth: 160 },
    { field: "amount", headerName: "Amount", minWidth: 100, valueFormatter: (value) => `$${value}` },
    { field: "commission", headerName: "Commission", minWidth: 110, valueFormatter: (value) => `$${value}` },
    { field: "payout", headerName: "Payout", minWidth: 100, valueFormatter: (value) => `$${value}` },
    { field: "paymentMethod", headerName: "Method", minWidth: 120 },
    { field: "date", headerName: "Date", minWidth: 120 },
    { field: "status", headerName: "Status", minWidth: 120, renderCell: (params) => <StatusChip status={params.value} /> },
  ];

  return (
    <Stack spacing={3}>
      <PageHeader title="Payments" eyebrow="Finance" subtitle="Monitor transactions, platform revenue, provider commission, payouts, and refunds with clean finance operations visibility." />
      <Alert severity="info">The backend does not expose a payments ledger yet, so no transaction data is shown.</Alert>
      <Box display="grid" gridTemplateColumns={{ xs: "1fr", md: "repeat(3, 1fr)" }} gap={3}>
        <SectionCard title="Revenue"><Typography variant="h4">${totalRevenue.toLocaleString()}</Typography><Typography color="text.secondary">Collected across active transactions</Typography></SectionCard>
        <SectionCard title="Commission"><Typography variant="h4">${totalCommission.toLocaleString()}</Typography><Typography color="text.secondary">Platform fee across bookings</Typography></SectionCard>
        <SectionCard title="Provider payouts"><Typography variant="h4">${totalPayout.toLocaleString()}</Typography><Typography color="text.secondary">Net payable to doctors and care staff</Typography></SectionCard>
      </Box>
      <SectionCard
        title="Transactions ledger"
        subtitle="Use this table for payout reviews, refund handling, and reconciliation workflow planning."
        action={<Button variant="contained">Export CSV</Button>}
      >
        <Box sx={{ height: 560 }}>
          <DataGrid rows={payments} columns={columns} getRowId={(row) => row.id} pageSizeOptions={[10]} />
        </Box>
      </SectionCard>
    </Stack>
  );
}