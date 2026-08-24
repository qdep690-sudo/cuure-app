import { Card, CardContent, CardHeader, type CardProps } from "@mui/material";
import type { ReactNode } from "react";

type Props = CardProps & {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
};

export default function SectionCard({ title, subtitle, action, children, ...rest }: Props) {
  return (
    <Card {...rest}>
      <CardHeader
        title={title}
        subheader={subtitle}
        action={action}
        titleTypographyProps={{ sx: { overflowWrap: "anywhere" } }}
        subheaderTypographyProps={{ sx: { overflowWrap: "anywhere" } }}
        sx={{
          alignItems: "flex-start",
          "& .MuiCardHeader-action": {
            mt: { xs: 1, sm: 0 },
            ml: 0,
          },
        }}
      />
      <CardContent>{children}</CardContent>
    </Card>
  );
}