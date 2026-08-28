import type { ReactNode } from "react";
import { Alert, Box, Button, CircularProgress, Stack, Typography } from "@mui/material";

type Props = {
  loading: boolean;
  error: string | null;
  isEmpty?: boolean;
  emptyMessage?: string;
  onRetry?: () => void;
  children: ReactNode;
};

// Shared loading / error / empty presentation so every admin page fetching
// real data behaves consistently and never silently falls back to fake rows.
export default function QueryState({ loading, error, isEmpty, emptyMessage = "No records found yet.", onRetry, children }: Props) {
  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" py={6}>
        <CircularProgress size={32} />
      </Box>
    );
  }

  if (error) {
    return (
      <Stack spacing={2} py={2}>
        <Alert severity="error">{error}</Alert>
        {onRetry && (
          <Button variant="outlined" onClick={onRetry} sx={{ width: "fit-content" }}>
            Retry
          </Button>
        )}
      </Stack>
    );
  }

  if (isEmpty) {
    return (
      <Box py={6} textAlign="center">
        <Typography color="text.secondary">{emptyMessage}</Typography>
      </Box>
    );
  }

  return <>{children}</>;
}
