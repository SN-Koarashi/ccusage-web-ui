"use client";

import type { ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Grid from "@mui/material/Grid";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";

import type { Dashboard } from "@/lib/usage/useDashboard";

export function PageSkeleton() {
  return (
    <Stack spacing={2}>
      <Skeleton variant="rounded" height={32} sx={{ maxWidth: 520 }} />
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Skeleton variant="rounded" height={208} />
        </Grid>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Skeleton variant="rounded" height={208} />
        </Grid>
      </Grid>
      <Skeleton variant="rounded" height={420} />
    </Stack>
  );
}

export function LoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const t = useTranslations("common");
  return (
    <Alert
      severity="error"
      action={
        <Button color="inherit" onClick={onRetry}>
          {t("retry")}
        </Button>
      }
    >
      <Typography variant="subtitle2">{t("loadFailed")}</Typography>
      <Typography variant="body2" sx={{ fontFamily: "monospace", whiteSpace: "pre-wrap" }}>
        {error.message}
      </Typography>
    </Alert>
  );
}

/**
 * Loading / error / no-data states shared by every dashboard page.
 * Renders `children` only once the slice is ready.
 */
export function DashboardStates({
  dash,
  children,
}: {
  dash: Dashboard;
  children: (ready: { data: NonNullable<Dashboard["data"]>; derived: NonNullable<Dashboard["derived"]> }) => ReactNode;
}) {
  const t = useTranslations("common");
  const { query, data, derived } = dash;
  if (query.isPending) return <PageSkeleton />;
  if (query.error && !data) return <LoadError error={query.error} onRetry={() => query.refetch()} />;
  if (!data || !derived) return null;
  if (data.facts.length === 0) return <Alert severity="info">{t("noData")}</Alert>;
  return <>{children({ data, derived })}</>;
}
