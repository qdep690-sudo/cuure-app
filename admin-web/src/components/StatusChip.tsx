import { Chip } from "@mui/material";
import type { StatusTone } from "../types";

const toneMap: Record<StatusTone, "default" | "success" | "warning" | "error" | "info" | "secondary"> = {
  active: "success",
  inactive: "default",
  pending: "warning",
  confirmed: "info",
  assigned: "secondary",
  in_progress: "info",
  completed: "success",
  cancelled: "error",
  refunded: "warning",
  suspended: "error",
  approved: "success",
  rejected: "error",
};

export default function StatusChip({ status }: { status: StatusTone }) {
  return <Chip size="small" color={toneMap[status]} label={status.replaceAll("_", " ")} sx={{ fontWeight: 700, textTransform: "capitalize" }} />;
}