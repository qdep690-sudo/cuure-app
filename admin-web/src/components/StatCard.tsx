import { Avatar, Card, CardContent, Stack, Typography } from "@mui/material";
import { ArrowDownward, ArrowUpward, DragHandle } from "@mui/icons-material";
import type { SummaryMetric } from "../types";

export default function StatCard({ metric }: { metric: SummaryMetric }) {
  const TrendIcon = metric.trend === "up" ? ArrowUpward : metric.trend === "down" ? ArrowDownward : DragHandle;
  return (
    <Card>
      <CardContent>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
          <Stack spacing={1}>
            <Typography variant="body2" color="text.secondary">{metric.label}</Typography>
            <Typography variant="h5">{metric.value}</Typography>
            <Stack direction="row" spacing={0.75} alignItems="center">
              <TrendIcon fontSize="inherit" color={metric.trend === "down" ? "error" : "success"} />
              <Typography variant="body2" color={metric.trend === "down" ? "error.main" : "success.main"}>
                {metric.delta}
              </Typography>
            </Stack>
          </Stack>
          <Avatar sx={{ bgcolor: "primary.main", width: 52, height: 52 }}>{metric.label[0]}</Avatar>
        </Stack>
      </CardContent>
    </Card>
  );
}