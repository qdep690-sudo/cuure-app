import { Alert, Box, Button, Stack, Typography } from "@mui/material";
import { BarChart, PieChart } from "@mui/x-charts";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import type { ServiceOffering } from "../types";

type ReportHighlight = { label: string; value: string };
const reportHighlights: ReportHighlight[] = [];
const services: ServiceOffering[] = [];

const exportCsv = () => {
  const rows = [
    ["Metric", "Value"],
    ...reportHighlights.map((item) => [item.label, item.value]),
  ];
  const content = rows.map((row) => row.join(",")).join("\n");
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = "cuure-report-highlights.csv";
  link.click();
  URL.revokeObjectURL(href);
};

export default function ReportsPage() {
  return (
    <Stack spacing={3}>
      <PageHeader
        title="Reports"
        eyebrow="Analytics"
        subtitle="Operational and commercial reporting for patient growth, provider performance, bookings, revenue, and service demand."
        actions={
          <Stack direction="row" spacing={1.5}>
            <Button variant="outlined" onClick={exportCsv}>Export CSV</Button>
            <Button variant="contained" onClick={() => window.print()}>Export PDF</Button>
          </Stack>
        }
      />
      <Alert severity="info">The backend does not expose reporting data yet, so no report is available.</Alert>
      <Box display="grid" gridTemplateColumns={{ xs: "1fr", md: "repeat(4, 1fr)" }} gap={3}>
        {reportHighlights.map((item) => (
          <SectionCard key={item.label} title={item.label}><Typography variant="h5">{item.value}</Typography></SectionCard>
        ))}
      </Box>
      <Box display="grid" gridTemplateColumns={{ xs: "1fr", xl: "1.5fr 1fr" }} gap={3}>
        <SectionCard title="Popular services" subtitle="Monthly booking demand by service offering.">
          <BarChart
            height={320}
            xAxis={[{ scaleType: "band", data: services.map((service) => service.name) }]}
            series={[{ data: services.map((service) => service.bookingsThisMonth), label: "Bookings", color: "#1976d2" }]}
          />
        </SectionCard>
        <SectionCard title="Provider performance share" subtitle="A portfolio-style breakdown of active provider capacity.">
          <PieChart
            height={320}
            series={[{
              data: [
                { id: 1, value: 318, label: "Doctors", color: "#1976d2" },
                { id: 2, value: 126, label: "Nurses", color: "#26a69a" },
                { id: 3, value: 78, label: "Caretakers", color: "#00acc1" },
              ],
            }]}
          />
        </SectionCard>
      </Box>
    </Stack>
  );
}