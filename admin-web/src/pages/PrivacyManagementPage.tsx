import { useEffect, useState } from "react";
import { Alert, Button, Chip, Stack, Typography } from "@mui/material";
import PageHeader from "../components/PageHeader";
import SectionCard from "../components/SectionCard";
import { adminApi, type AdminIncident, type AdminPrivacyRequest } from "../services/adminApi";

export default function PrivacyManagementPage() {
  const [requests, setRequests] = useState<AdminPrivacyRequest[]>([]);
  const [incidents, setIncidents] = useState<AdminIncident[]>([]);
  const [error, setError] = useState("");

  const load = async () => {
    try {
      const [requestRows, incidentRows] = await Promise.all([
        adminApi.getPrivacyRequests(),
        adminApi.getIncidents(),
      ]);
      setRequests(Array.isArray(requestRows) ? requestRows : []);
      setIncidents(incidentRows);
      setError("");
    } catch (value) {
      setError(value instanceof Error ? value.message : "Could not load privacy records");
    }
  };

  useEffect(() => { void load(); }, []);

  const review = async (item: AdminPrivacyRequest, status: string) => {
    await adminApi.reviewPrivacyRequest(item.id, status);
    await load();
  };

  return (
    <Stack spacing={3}>
      <PageHeader title="Privacy Management" eyebrow="DPDP Governance" subtitle="Review authenticated data-rights requests, consent history, privacy audit events, and security incidents." />
      {error ? <Alert severity="error">{error}</Alert> : null}
      <SectionCard title="Patient privacy requests" subtitle="Do not export or delete retained clinical or financial records without an approved retention review.">
        <Stack spacing={1.5}>
          {requests.length === 0 ? <Typography color="text.secondary">No requests.</Typography> : requests.map((item) => (
            <Stack key={item.id} direction={{ xs: "column", md: "row" }} spacing={2} alignItems={{ md: "center" }}>
              <Typography sx={{ flex: 1 }}>{item.request_type.toUpperCase()} #{item.id} · {item.description || "No description"}</Typography>
              <Chip size="small" label={item.status.replaceAll("_", " ")} />
              {item.status !== "completed" && <Button size="small" variant="outlined" onClick={() => review(item, "in_review")}>Start review</Button>}
              {item.status === "in_review" && <Button size="small" variant="contained" onClick={() => review(item, "completed")}>Complete</Button>}
            </Stack>
          ))}
        </Stack>
      </SectionCard>
      <SectionCard title="Security incidents" subtitle="Notification status is a review state; no notifications are sent automatically.">
        <Stack spacing={1.5}>
          {incidents.length === 0 ? <Typography color="text.secondary">No incidents.</Typography> : incidents.map((item) => (
            <Stack key={item.id} spacing={0.5}>
              <Typography variant="subtitle1">{item.reference} · {item.severity}</Typography>
              <Typography variant="body2">{item.description}</Typography>
              <Typography variant="body2" color="text.secondary">Status: {item.status} · Notification: {item.notification_status}</Typography>
            </Stack>
          ))}
        </Stack>
      </SectionCard>
    </Stack>
  );
}
