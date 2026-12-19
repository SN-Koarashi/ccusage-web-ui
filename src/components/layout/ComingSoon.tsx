import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import { getTranslations } from "next-intl/server";

import type { NavKey } from "./navItems";

/** Placeholder for pages scheduled in a later milestone. */
export async function ComingSoon({ page, milestone }: { page: NavKey; milestone: string }) {
  const tNav = await getTranslations("nav");
  const t = await getTranslations("comingSoon");
  return (
    <Card>
      <CardContent sx={{ p: 4 }}>
        <Typography variant="h5" gutterBottom>
          {t("title", { page: tNav(page) })}
        </Typography>
        <Typography color="text.secondary">{t("body", { milestone })}</Typography>
      </CardContent>
    </Card>
  );
}
