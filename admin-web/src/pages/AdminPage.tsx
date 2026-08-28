import { Alert, Box, FormControlLabel, Stack, Switch, Typography } from "@mui/material";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatusChip from "../components/StatusChip";
import { adminUsers, auditLogs } from "../data/mockData";

// There is no admin-user/audit-log model in the backend yet, so this page still shows sample data.

export default function AdminPage() {
  const adminColumns: GridColDef[] = [
    { field: "name", headerName: "Admin user", minWidth: 160, flex: 1 },
    { field: "email", headerName: "Email", minWidth: 220, flex: 1.1 },
    { field: "role", headerName: "Role", minWidth: 140 },
    { field: "lastActive", headerName: "Last active", minWidth: 120 },
    { field: "status", headerName: "Status", minWidth: 120, renderCell: (params) => <StatusChip status={params.value} /> },
  ];

  const logColumns: GridColDef[] = [
    { field: "actor", headerName: "Actor", minWidth: 160 },
    { field: "action", headerName: "Action", minWidth: 280, flex: 1 },
    { field: "module", headerName: "Module", minWidth: 120 },
    { field: "timestamp", headerName: "Timestamp", minWidth: 140 },
    { field: "riskLevel", headerName: "Risk", minWidth: 110 },
  ];

  return (
    <Stack spacing={3}>
      <PageHeader title="Admin & Governance" eyebrow="Platform Control" subtitle="Manage admin users, permissions, audit trails, operational notifications, and environment-level settings." />
      <Alert severity="info">Demo data — there is no admin-user/audit-log model in the backend yet, so this page is not connected to real data.</Alert>
      <Box display="grid" gridTemplateColumns={{ xs: "1fr", xl: "1.3fr 1fr" }} gap={3}>
        <SectionCard title="Admin users and roles" subtitle="Role-based access control is enforced at the route level.">
          <Box sx={{ height: 360 }}>
            <DataGrid rows={adminUsers} columns={adminColumns} getRowId={(row) => row.id} pageSizeOptions={[5]} />
          </Box>
        </SectionCard>
        <SectionCard title="Security settings" subtitle="Designed so secure APIs and server-side controls can take over later.">
          <Stack spacing={1}>
            <FormControlLabel control={<Switch defaultChecked />} label="Protected routes enabled" />
            <FormControlLabel control={<Switch defaultChecked />} label="Audit logging enabled" />
            <FormControlLabel control={<Switch defaultChecked />} label="Mask sensitive patient fields by default" />
            <FormControlLabel control={<Switch />} label="Allow export for support admins" />
            <Typography variant="body2" color="text.secondary" mt={1}>
              Backend integration should enforce permissions, token validation, PHI access logging, and data minimization.
            </Typography>
          </Stack>
        </SectionCard>
      </Box>
      <SectionCard title="Audit logs" subtitle="Track administrative actions, risk level, and module access.">
        <Box sx={{ height: 340 }}>
          <DataGrid rows={auditLogs} columns={logColumns} getRowId={(row) => row.id} pageSizeOptions={[5]} />
        </Box>
      </SectionCard>
    </Stack>
  );
}