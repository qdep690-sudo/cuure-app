import { useMemo, useState } from "react";
import {
  AppBar,
  Avatar,
  Box,
  Chip,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Select,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import {
  AdminPanelSettings,
  CalendarMonth,
  DarkMode,
  HealthAndSafety,
  HomeRepairService,
  LightMode,
  LocalHospital,
  Logout,
  Menu,
  Paid,
  People,
  RateReview,
  ReceiptLong,
  SpaceDashboard,
} from "@mui/icons-material";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../state/AuthContext";
import type { UserRole } from "../types";

const drawerWidth = 286;

const navItems = [
  { label: "Dashboard", path: "/dashboard", icon: <SpaceDashboard /> },
  { label: "Patients", path: "/patients", icon: <People /> },
  { label: "Doctors", path: "/doctors", icon: <LocalHospital /> },
  { label: "Nurses & Care", path: "/care-team", icon: <HealthAndSafety /> },
  { label: "Services", path: "/services", icon: <HomeRepairService /> },
  { label: "Bookings", path: "/bookings", icon: <CalendarMonth /> },
  { label: "Payments", path: "/payments", icon: <Paid /> },
  { label: "Reviews", path: "/reviews", icon: <RateReview /> },
  { label: "Reports", path: "/reports", icon: <ReceiptLong /> },
  { label: "Admin", path: "/admin", icon: <AdminPanelSettings /> },
];

export default function AdminLayout() {
  const { pathname } = useLocation();
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up("lg"));
  const [open, setOpen] = useState(false);
  const { user, mode, toggleMode, switchRole, logout } = useAuth();
  const navigate = useNavigate();

  const title = useMemo(() => navItems.find((item) => pathname.startsWith(item.path))?.label ?? "Dashboard", [pathname]);

  const drawer = (
    <Box sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <Box px={3} pt={3} pb={2}>
        <Typography variant="overline" sx={{ color: "rgba(255,255,255,0.7)", letterSpacing: 1.4 }}>
          Cuure Health
        </Typography>
        <Typography variant="h5" sx={{ color: "white", mt: 0.5 }}>
          Admin Control Center
        </Typography>
        <Typography variant="body2" sx={{ color: "rgba(255,255,255,0.68)", mt: 1.5 }}>
          Healthcare SaaS operations for patients, providers, bookings, payouts, and governance.
        </Typography>
      </Box>
      <Divider sx={{ borderColor: "rgba(255,255,255,0.08)" }} />
      <List sx={{ px: 2, py: 2, gap: 0.5, display: "grid" }}>
        {navItems.map((item) => {
          const active = pathname.startsWith(item.path);
          return (
            <ListItemButton
              key={item.path}
              component={NavLink}
              to={item.path}
              onClick={() => setOpen(false)}
              sx={{
                borderRadius: 3,
                py: 1.2,
                color: "rgba(255,255,255,0.78)",
                backgroundColor: active ? "rgba(255,255,255,0.12)" : "transparent",
                "&:hover": { backgroundColor: "rgba(255,255,255,0.08)" },
              }}
            >
              <ListItemIcon sx={{ color: active ? "#7dd3fc" : "rgba(255,255,255,0.74)", minWidth: 40 }}>
                {item.icon}
              </ListItemIcon>
              <ListItemText primary={item.label} primaryTypographyProps={{ fontWeight: active ? 800 : 600 }} />
            </ListItemButton>
          );
        })}
      </List>
      <Box mt="auto" px={3} pb={3}>
        <Stack spacing={1.5} sx={{ p: 2, borderRadius: 4, bgcolor: "rgba(255,255,255,0.08)" }}>
          <Typography variant="subtitle2" sx={{ color: "white" }}>Security posture</Typography>
          <Chip label="PHI access masked at UI layer" size="small" sx={{ width: "fit-content", bgcolor: "rgba(255,255,255,0.12)", color: "white" }} />
          <Typography variant="body2" sx={{ color: "rgba(255,255,255,0.7)" }}>
            Audit logging, protected routes, and role-aware modules are built in so a secure backend can be connected later.
          </Typography>
        </Stack>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: "flex", minHeight: "100vh", bgcolor: "background.default" }}>
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        sx={{
          ml: { lg: `${drawerWidth}px` },
          width: { lg: `calc(100% - ${drawerWidth}px)` },
          bgcolor: theme.palette.mode === "light" ? "rgba(244,247,251,0.86)" : "rgba(11,18,32,0.9)",
        }}
      >
        <Toolbar sx={{ gap: 2, alignItems: { xs: "flex-start", sm: "center" }, py: { xs: 1, sm: 0 } }}>
          {!isDesktop && (
            <IconButton color="inherit" onClick={() => setOpen(true)}>
              <Menu />
            </IconButton>
          )}
          <Box flex={1} minWidth={0}>
            <Typography variant="overline" color="primary.main">
              Healthcare Operations
            </Typography>
            <Typography variant="h6" sx={{ overflowWrap: "anywhere" }}>{title}</Typography>
          </Box>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            alignItems={{ xs: "stretch", sm: "center" }}
            spacing={1.25}
            sx={{ width: { xs: "100%", sm: "auto" } }}
          >
            <Select
              size="small"
              value={user.role}
              onChange={(e) => switchRole(e.target.value as UserRole)}
              sx={{ minWidth: { xs: "100%", sm: 168 }, bgcolor: "background.paper" }}
            >
              <MenuItem value="super_admin">Super Admin</MenuItem>
              <MenuItem value="ops_manager">Ops Manager</MenuItem>
              <MenuItem value="finance_admin">Finance Admin</MenuItem>
              <MenuItem value="clinical_admin">Clinical Admin</MenuItem>
              <MenuItem value="support_admin">Support Admin</MenuItem>
            </Select>
            <Tooltip title={mode === "light" ? "Dark mode" : "Light mode"}>
              <IconButton color="inherit" onClick={toggleMode}>
                {mode === "light" ? <DarkMode /> : <LightMode />}
              </IconButton>
            </Tooltip>
            <Chip
              icon={<Logout />}
              label="Sign out"
              color="primary"
              variant="outlined"
              onClick={() => {
                logout();
                navigate("/login", { replace: true });
              }}
              sx={{ alignSelf: { xs: "flex-start", sm: "center" }, cursor: "pointer" }}
            />
            <Stack direction="row" spacing={1.2} alignItems="center" sx={{ pl: 1 }}>
              <Avatar sx={{ bgcolor: "primary.main" }}>{user.name[0]}</Avatar>
              <Box display={{ xs: "none", md: "block" }}>
                <Typography variant="subtitle2">{user.name}</Typography>
                <Typography variant="caption" color="text.secondary">{user.role.replaceAll("_", " ")}</Typography>
              </Box>
            </Stack>
          </Stack>
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { lg: drawerWidth }, flexShrink: { lg: 0 } }}>
        <Drawer
          variant={isDesktop ? "permanent" : "temporary"}
          open={isDesktop ? true : open}
          onClose={() => setOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: "block" },
            "& .MuiDrawer-paper": { width: drawerWidth, boxSizing: "border-box" },
          }}
        >
          {drawer}
        </Drawer>
      </Box>

      <Box component="main" sx={{ flexGrow: 1, p: { xs: 2, md: 3 }, pt: { xs: 11, md: 12 } }}>
        <Outlet />
      </Box>
    </Box>
  );
}