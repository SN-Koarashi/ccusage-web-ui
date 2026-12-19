"use client";

import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import RefreshOutlined from "@mui/icons-material/RefreshOutlined";
import { useLocale, useTranslations } from "next-intl";

import { formatDateTime } from "@/lib/format";
import { useRefreshUsage, useUsage } from "@/lib/usage/useUsage";

/** Shows when ccusage last ran, and re-runs it on demand. */
export function RefreshButton() {
  const t = useTranslations("common");
  const locale = useLocale();
  const { data, isFetching } = useUsage();
  const refresh = useRefreshUsage();
  const busy = refresh.isPending || isFetching || data?.stale;

  return (
    <>
      {data && (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ display: { xs: "none", sm: "block" } }}
        >
          {data.stale ? t("stale") : t("updatedAt", { time: formatDateTime(data.fetchedAt, locale) })}
        </Typography>
      )}
      <Tooltip title={busy ? t("refreshing") : t("refresh")}>
        <span>
          <IconButton
            aria-label={t("refresh")}
            onClick={() => refresh.mutate()}
            disabled={refresh.isPending}
          >
            {busy ? <CircularProgress size={20} /> : <RefreshOutlined />}
          </IconButton>
        </span>
      </Tooltip>
    </>
  );
}
