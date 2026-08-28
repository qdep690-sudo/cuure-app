import { Alert, Box, Button, Stack, Typography } from "@mui/material";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../state/AuthContext";
import type { UserRole } from "../types";

type Props = {
  allowedRoles?: UserRole[];
};

export default function ProtectedRoute({ allowedRoles }: Props) {
  const location = useLocation();
  const { hasAccess, isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!location.pathname.startsWith("/")) {
    return <Navigate to="/dashboard" replace />;
  }

  if (!hasAccess(allowedRoles)) {
    return (
      <Box minHeight="100vh" display="grid" px={3} sx={{ placeItems: "center" }}>
        <Stack spacing={2} maxWidth={540}>
          <Alert severity="warning">You do not have permission to view this module.</Alert>
          <Typography variant="h4">Role-based access is enforced</Typography>
          <Typography color="text.secondary">
            This admin panel uses protected routes and module-level authorization so a secure API can be connected later without changing the UI contract.
          </Typography>
          <Button href="/dashboard" variant="contained">Back to dashboard</Button>
        </Stack>
      </Box>
    );
  }

  return <Outlet />;
}