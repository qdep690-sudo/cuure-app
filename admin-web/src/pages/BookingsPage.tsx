import { useMemo, useState } from "react";
import { Box, Button, MenuItem, Stack, TextField, Typography, useMediaQuery, useTheme } from "@mui/material";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { DatePicker } from "@mui/x-date-pickers";
import dayjs, { type Dayjs } from "dayjs";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatusChip from "../components/StatusChip";
import ViewModeToggle, { type ViewMode } from "../components/ViewModeToggle";
import { bookings } from "../data/mockData";

export default function BookingsPage() {
  const theme = useTheme();
  const isCompact = useMediaQuery(theme.breakpoints.down("md"));
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [selectedDate, setSelectedDate] = useState<Dayjs | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const activeViewMode = isCompact && viewMode === "table" ? "list" : viewMode;

  const filtered = useMemo(
    () => {
      const normalizedQuery = query.trim().toLowerCase();

      return bookings.filter((booking) => {
        const searchableText = [
          booking.id,
          booking.type,
          booking.patientName,
          booking.providerName,
          booking.providerRole,
          booking.location,
          booking.status,
        ]
          .join(" ")
          .toLowerCase();
        const queryOk = normalizedQuery.length === 0 || searchableText.includes(normalizedQuery);
        const statusOk = status === "all" || booking.status === status;
        const dateOk = !selectedDate || booking.date === selectedDate.format("YYYY-MM-DD");
        return queryOk && statusOk && dateOk;
      });
    },
    [query, status, selectedDate]
  );

  const columns: GridColDef[] = [
    { field: "id", headerName: "Booking", minWidth: 120 },
    { field: "type", headerName: "Type", minWidth: 170 },
    { field: "patientName", headerName: "Patient", minWidth: 150 },
    { field: "providerName", headerName: "Provider", minWidth: 160 },
    { field: "slot", headerName: "Slot", minWidth: 110 },
    { field: "location", headerName: "Location", minWidth: 140, flex: 1 },
    { field: "amount", headerName: "Amount", minWidth: 100, valueFormatter: (value) => `$${value}` },
    { field: "status", headerName: "Status", minWidth: 130, renderCell: (params) => <StatusChip status={params.value} /> },
  ];

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Bookings"
        eyebrow="Scheduling Control"
        subtitle="Manage doctor appointments and care bookings with calendar-style filtering, status control, reassignment, reschedule, and cancellation workflows."
        actions={<ViewModeToggle value={activeViewMode} onChange={setViewMode} allowTable={!isCompact} />}
      />
      <Box display="grid" gridTemplateColumns={{ xs: "1fr", xl: "2fr 1fr" }} gap={3}>
        <SectionCard title="Booking operations queue" subtitle="Status-driven management for doctor and care bookings.">
          <Stack direction={{ xs: "column", md: "row" }} spacing={2} mb={2}>
            <TextField fullWidth label="Search bookings" value={query} onChange={(e) => setQuery(e.target.value)} />
            <DatePicker label="Booking date" value={selectedDate} onChange={setSelectedDate} />
            <TextField select label="Status" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 220 }}>
              <MenuItem value="all">All</MenuItem>
              <MenuItem value="pending">Pending</MenuItem>
              <MenuItem value="confirmed">Confirmed</MenuItem>
              <MenuItem value="assigned">Assigned</MenuItem>
              <MenuItem value="completed">Completed</MenuItem>
              <MenuItem value="cancelled">Cancelled</MenuItem>
              <MenuItem value="refunded">Refunded</MenuItem>
            </TextField>
            <Button variant="outlined" onClick={() => {
              setQuery("");
              setStatus("all");
              setSelectedDate(null);
            }}>
              Reset filters
            </Button>
          </Stack>
          <Typography variant="body2" color="text.secondary" mb={2}>
            Showing {filtered.length} of {bookings.length} bookings
          </Typography>
          {activeViewMode === "table" ? (
            <Box sx={{ height: 560 }}>
              <DataGrid rows={filtered} columns={columns} getRowId={(row) => row.id} pageSizeOptions={[10]} />
            </Box>
          ) : activeViewMode === "grid" ? (
            <Box display="grid" gridTemplateColumns={{ xs: "1fr", sm: "repeat(2, 1fr)" }} gap={2}>
              {filtered.map((booking) => (
                <SectionCard key={booking.id} title={booking.patientName} subtitle={`${booking.type} · ${booking.slot}`}>
                  <Stack spacing={1.25}>
                    <StatusChip status={booking.status} />
                    <Typography variant="body2"><strong>Provider:</strong> {booking.providerName}</Typography>
                    <Typography variant="body2"><strong>Location:</strong> {booking.location}</Typography>
                    <Typography variant="body2"><strong>Amount:</strong> ${booking.amount}</Typography>
                    <Typography variant="body2"><strong>Date:</strong> {booking.date}</Typography>
                  </Stack>
                </SectionCard>
              ))}
            </Box>
          ) : (
            <Stack spacing={2}>
              {filtered.map((booking) => (
                <Box key={booking.id} p={2} borderRadius={3} bgcolor="background.paper">
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={2} justifyContent="space-between">
                    <Box>
                      <Typography fontWeight={700}>{booking.patientName}</Typography>
                      <Typography color="text.secondary">{booking.type} · {booking.providerName}</Typography>
                      <Typography color="text.secondary">{booking.date} · {booking.slot} · {booking.location}</Typography>
                    </Box>
                    <StatusChip status={booking.status} />
                  </Stack>
                  <Typography sx={{ mt: 2 }} variant="body2"><strong>Amount:</strong> ${booking.amount}</Typography>
                </Box>
              ))}
            </Stack>
          )}
        </SectionCard>
        <SectionCard title="Calendar view" subtitle="A focused single-day schedule board for quick operational decisions.">
          <Stack spacing={2.5}>
            {filtered.map((booking) => (
              <Box key={booking.id} p={2} borderRadius={3} bgcolor="action.hover">
                <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
                  <Typography fontWeight={700}>{booking.slot}</Typography>
                  <StatusChip status={booking.status} />
                </Stack>
                <Typography fontWeight={700}>{booking.patientName}</Typography>
                <Typography color="text.secondary">{booking.providerName} · {booking.providerRole}</Typography>
                <Typography color="text.secondary">{booking.location}</Typography>
                <Stack direction="row" spacing={1} mt={2}>
                  <Button size="small">Assign</Button>
                  <Button size="small">Reschedule</Button>
                  <Button size="small" color="error">Cancel</Button>
                </Stack>
              </Box>
            ))}
          </Stack>
        </SectionCard>
      </Box>
    </Stack>
  );
}