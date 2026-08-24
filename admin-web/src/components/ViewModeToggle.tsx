import { ToggleButton, ToggleButtonGroup } from "@mui/material";

export type ViewMode = "table" | "grid" | "list";

type Props = {
  value: ViewMode;
  onChange: (value: ViewMode) => void;
  allowTable?: boolean;
};

export default function ViewModeToggle({ value, onChange, allowTable = true }: Props) {
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={value}
      onChange={(_, nextValue: ViewMode | null) => {
        if (nextValue) {
          onChange(nextValue);
        }
      }}
      sx={{
        bgcolor: "background.paper",
        width: { xs: "100%", sm: "auto" },
        display: "grid",
        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
        "& .MuiToggleButtonGroup-grouped": {
          minWidth: 0,
          px: { xs: 1, sm: 1.5 },
        },
      }}
    >
      {allowTable && <ToggleButton value="table">Table</ToggleButton>}
      <ToggleButton value="grid">Grid</ToggleButton>
      <ToggleButton value="list">List</ToggleButton>
    </ToggleButtonGroup>
  );
}