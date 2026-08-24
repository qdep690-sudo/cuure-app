import { Box, Button, Divider, List, ListItem, ListItemText, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { BarChart, LineChart, PieChart } from "@mui/x-charts";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import StatCard from "../components/StatCard";
import StatusChip from "../components/StatusChip";
import { bookingRevenueSeries, bookings, bookingStatusBreakdown, summaryMetrics } from "../data/mockData";

export default function DashboardPage() {
  return (
    <Stack spacing={3}>
      <PageHeader
        eyebrow="Overview"
        title="Medical Healthcare Admin Panel"
        subtitle="Track growth, operational load, provider health, and sensitive patient workflows from one responsive command center."
        actions={
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <TextField size="small" select defaultValue="today" sx={{ minWidth: 160 }}>
              <MenuItem value="today">Today</MenuItem>
              <MenuItem value="week">This week</MenuItem>
              <MenuItem value="month">This month</MenuItem>
            </TextField>
            <Button variant="contained">Generate operations report</Button>
          </Stack>
        }
      />

      <Box display="grid" gridTemplateColumns={{ xs: "1fr", sm: "repeat(2, 1fr)", xl: "repeat(4, 1fr)" }} gap={3}>
        {summaryMetrics.map((metric) => (
          <StatCard key={metric.label} metric={metric} />
        ))}
      </Box>

      <Box display="grid" gridTemplateColumns={{ xs: "1fr", xl: "1.7fr 1fr" }} gap={3}>
        <SectionCard title="Booking and revenue performance" subtitle="Monthly service growth across doctor appointments and home care verticals.">
          <LineChart
            height={320}
            xAxis={[{ scaleType: "point", data: bookingRevenueSeries.map((item) => item.month) }]}
            series={[
              { data: bookingRevenueSeries.map((item) => item.bookings), label: "Bookings", color: "#1976d2" },
              { data: bookingRevenueSeries.map((item) => item.revenue), label: "Revenue", color: "#0097a7" },
            ]}
          />
        </SectionCard>

        <SectionCard title="Live booking status mix" subtitle="Today across doctor, nursing, and caretaker flows.">
          <PieChart
            height={320}
            series={[{ data: bookingStatusBreakdown.map((item, index) => ({ id: index, value: item.value, label: item.label, color: item.color })) }]}
          />
        </SectionCard>
      </Box>

      <Box display="grid" gridTemplateColumns={{ xs: "1fr", xl: "1.3fr 1fr" }} gap={3}>
        <SectionCard title="Today's bookings load" subtitle="Operational volume by service lane.">
          <BarChart
            height={300}
            xAxis={[{ scaleType: "band", data: ["Doctor", "Home Nursing", "Elder Care", "Baby Care", "Medication"] }]}
            series={[{ data: [124, 66, 58, 24, 37], color: "#1976d2", label: "Today's bookings" }]}
          />
        </SectionCard>

        <SectionCard title="Recent appointments" subtitle="Most recent patient activity with current status badges.">
          <List disablePadding>
            {bookings.slice(0, 5).map((booking, index) => (
              <Box key={booking.id}>
                <ListItem disableGutters sx={{ py: 1.25, alignItems: "flex-start" }}>
                  <ListItemText
                    primary={`${booking.patientName} · ${booking.providerName}`}
                    secondary={`${booking.type} • ${booking.date} • ${booking.slot}`}
                    primaryTypographyProps={{ fontWeight: 700 }}
                  />
                  <StatusChip status={booking.status} />
                </ListItem>
                {index < 4 && <Divider />}
              </Box>
            ))}
          </List>
        </SectionCard>
      </Box>
    </Stack>
  );
}