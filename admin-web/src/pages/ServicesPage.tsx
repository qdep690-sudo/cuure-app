import { useState } from "react";
import { Alert, Box, Button, Card, CardActions, CardContent, Chip, Stack, Typography, useMediaQuery, useTheme } from "@mui/material";
import PageHeader from "../components/PageHeader";
import ViewModeToggle, { type ViewMode } from "../components/ViewModeToggle";
import { services } from "../data/mockData";

// The backend has no service-catalog model yet, so this page still shows sample data.

export default function ServicesPage() {
  const theme = useTheme();
  const isCompact = useMediaQuery(theme.breakpoints.down("md"));
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const activeViewMode = isCompact && viewMode === "table" ? "list" : viewMode;

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Services"
        eyebrow="Service Catalog"
        subtitle="Healthcare home services are managed as reusable commercial offerings with pricing, provider capacity, and monthly booking demand."
        actions={<ViewModeToggle value={activeViewMode} onChange={setViewMode} allowTable={false} />}
      />
      <Alert severity="info">Demo data — the backend does not have a service catalog model yet, so this page is not connected to real data.</Alert>
      {activeViewMode === "grid" ? (
        <Box display="grid" gridTemplateColumns={{ xs: "1fr", md: "repeat(2, 1fr)", xl: "repeat(3, 1fr)" }} gap={3}>
          {services.map((service) => (
            <Card key={service.id}>
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={2}>
                  <Box>
                    <Typography variant="h6">{service.name}</Typography>
                    <Typography color="text.secondary">{service.category}</Typography>
                  </Box>
                  <Chip label={service.status} color={service.status === "Active" ? "success" : "default"} />
                </Stack>
                <Stack spacing={1}>
                  <Typography><strong>Hourly pricing:</strong> ${service.hourlyPrice}</Typography>
                  <Typography><strong>Daily pricing:</strong> ${service.dailyPrice}</Typography>
                  <Typography><strong>Active providers:</strong> {service.activeProviders}</Typography>
                  <Typography><strong>Monthly bookings:</strong> {service.bookingsThisMonth}</Typography>
                </Stack>
              </CardContent>
              <CardActions sx={{ px: 2, pb: 2 }}>
                <Button size="small">Edit pricing</Button>
                <Button size="small" variant="contained">View providers</Button>
              </CardActions>
            </Card>
          ))}
        </Box>
      ) : (
        <Stack spacing={2}>
          {services.map((service) => (
            <Box key={service.id} p={2.5} borderRadius={3} bgcolor="background.paper">
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2} justifyContent="space-between">
                <Box>
                  <Typography fontWeight={700}>{service.name}</Typography>
                  <Typography color="text.secondary">{service.category}</Typography>
                </Box>
                <Chip label={service.status} color={service.status === "Active" ? "success" : "default"} sx={{ alignSelf: "flex-start" }} />
              </Stack>
              <Stack direction={{ xs: "column", md: "row" }} spacing={2} mt={2}>
                <Typography variant="body2"><strong>Hourly:</strong> ${service.hourlyPrice}</Typography>
                <Typography variant="body2"><strong>Daily:</strong> ${service.dailyPrice}</Typography>
                <Typography variant="body2"><strong>Providers:</strong> {service.activeProviders}</Typography>
                <Typography variant="body2"><strong>Bookings:</strong> {service.bookingsThisMonth}</Typography>
              </Stack>
              <Stack direction="row" spacing={1} mt={2}>
                <Button size="small">Edit pricing</Button>
                <Button size="small" variant="contained">View providers</Button>
              </Stack>
            </Box>
          ))}
        </Stack>
      )}
    </Stack>
  );
}