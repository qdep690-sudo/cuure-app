import { Box, Button, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";

type Props = {
  eyebrow?: string;
  title: string;
  subtitle: string;
  actions?: ReactNode;
};

export default function PageHeader({ eyebrow, title, subtitle, actions }: Props) {
  return (
    <Stack direction={{ xs: "column", md: "row" }} spacing={2} justifyContent="space-between" alignItems={{ xs: "stretch", md: "flex-end" }} mb={3}>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        {eyebrow && <Typography variant="overline" color="primary.main">{eyebrow}</Typography>}
        <Typography variant="h4" gutterBottom sx={{ overflowWrap: "anywhere" }}>{title}</Typography>
        <Typography color="text.secondary" maxWidth={780}>{subtitle}</Typography>
      </Box>
      <Box sx={{ width: { xs: "100%", md: "auto" }, flexShrink: 0 }}>
        {actions ?? <Button variant="contained" fullWidth>Export snapshot</Button>}
      </Box>
    </Stack>
  );
}