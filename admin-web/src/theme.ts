import type {} from "@mui/x-data-grid/themeAugmentation";
import { alpha, createTheme, type PaletteMode } from "@mui/material/styles";

export const getAdminTheme = (mode: PaletteMode) =>
  createTheme({
    palette: {
      mode,
      primary: { main: "#1976d2" },
      secondary: { main: "#0097a7" },
      success: { main: "#2e7d32" },
      warning: { main: "#ed6c02" },
      error: { main: "#d32f2f" },
      background: {
        default: mode === "light" ? "#f4f7fb" : "#0b1220",
        paper: mode === "light" ? "#ffffff" : "#121a2b",
      },
    },
    shape: {
      borderRadius: 18,
    },
    typography: {
      fontFamily: '"Inter", "Segoe UI", sans-serif',
      h4: { fontWeight: 800, letterSpacing: -0.8 },
      h5: { fontWeight: 800, letterSpacing: -0.4 },
      h6: { fontWeight: 700 },
      button: { textTransform: "none", fontWeight: 700 },
    },
    components: {
      MuiAppBar: {
        styleOverrides: {
          root: {
            backdropFilter: "blur(16px)",
            backgroundImage: "none",
            borderBottom: `1px solid ${alpha("#9fb3c8", 0.14)}`,
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            borderRight: 0,
            backgroundImage:
              mode === "light"
                ? "linear-gradient(180deg, #10243b 0%, #133457 100%)"
                : "linear-gradient(180deg, #0a1627 0%, #10243b 100%)",
            color: "#fff",
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            boxShadow: mode === "light" ? "0 14px 36px rgba(16,36,59,0.08)" : "none",
            backgroundImage: "none",
          },
        },
      },
      MuiDialog: {
        defaultProps: {
          scroll: "paper",
          fullWidth: true,
        },
        styleOverrides: {
          container: {
            alignItems: "center",
            justifyContent: "center",
          },
          paper: {
            margin: 16,
            width: "calc(100% - 32px)",
            maxHeight: "calc(100% - 32px)",
            borderRadius: 24,
            backgroundImage: "none",
          },
        },
      },
      MuiDialogTitle: {
        styleOverrides: {
          root: {
            padding: "24px 24px 12px",
          },
        },
      },
      MuiDialogContent: {
        styleOverrides: {
          root: {
            padding: "12px 24px 16px",
          },
        },
      },
      MuiDialogActions: {
        styleOverrides: {
          root: {
            padding: "16px 24px 24px",
          },
        },
      },
      MuiDataGrid: {
        styleOverrides: {
          root: {
            border: 0,
          },
          columnHeaders: {
            backgroundColor: alpha("#1976d2", 0.06),
          },
        },
      },
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
      },
    },
  });