"use client";

import { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import CloseOutlined from "@mui/icons-material/CloseOutlined";
import ContentCopyOutlined from "@mui/icons-material/ContentCopyOutlined";
import { useLocale, useTranslations } from "next-intl";

import { ChartCard } from "@/components/charts/ChartCard";
import { ContextChart } from "@/components/charts/ContextChart";
import { DataTable } from "@/components/charts/DataTable";
import { PartsTable } from "@/components/charts/PartsTable";
import { RankedBars } from "@/components/charts/RankedBars";
import { Link } from "@/i18n/navigation";
import { formatCost, formatDateTimeShort, formatInteger, formatSpan, formatTokens } from "@/lib/format";
import type { Filters } from "@/lib/usage/filters";
import { projectHref } from "@/lib/usage/links";
import type { SessionInfo } from "@/lib/usage/types";
import { useSessionDetail } from "@/lib/usage/useUsage";
import { m3 } from "@/theme/m3Tokens.generated";

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <Typography variant="caption" color="text.secondary" component="div">
        {label}
      </Typography>
      <Typography variant="body1" component="div" sx={{ fontWeight: 500 }}>
        {children}
      </Typography>
    </div>
  );
}

/** M3 side sheet with one session: facts, model split, context size per request. */
export function SessionSheet({
  session,
  missing,
  projectName,
  filters,
  onClose,
}: {
  /** The open session, or null when none is open. */
  session: SessionInfo | null;
  /** An id is in the URL but not in the data. */
  missing: boolean;
  projectName: (id: string) => string;
  filters: Filters;
  onClose: () => void;
}) {
  const t = useTranslations("sessions.detail");
  const tc = useTranslations("columns");
  const locale = useLocale();
  const detail = useSessionDetail(session?.id ?? null);
  const [copied, setCopied] = useState(false);
  const open = session != null || missing;

  const copy = async () => {
    if (!session) return;
    await navigator.clipboard.writeText(session.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const requests = detail.data?.requests ?? [];
  const parts = session?.modelBreakdown.map((m) => ({ key: m.model, value: m.cost })) ?? [];

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          sx: { width: { xs: "100%", sm: 600 }, bgcolor: m3.surfaceContainerLow, borderRadius: { sm: "16px 0 0 16px" } },
          role: "dialog",
          "aria-label": t("title"),
        },
      }}
    >
      <Stack direction="row" sx={{ alignItems: "center", px: 3, pt: 2, pb: 1 }}>
        <Typography variant="h6" component="h2" sx={{ flexGrow: 1 }}>
          {t("title")}
        </Typography>
        <IconButton aria-label={t("close")} onClick={onClose}>
          <CloseOutlined />
        </IconButton>
      </Stack>

      {missing && !session ? (
        <Box sx={{ px: 3 }}>
          <Alert severity="warning">{t("notFound")}</Alert>
        </Box>
      ) : (
        session && (
          <Stack spacing={2} sx={{ px: 3, pb: 3 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <Typography variant="body2" sx={{ fontFamily: "monospace", color: "text.secondary", wordBreak: "break-all" }}>
                {session.id}
              </Typography>
              <Tooltip title={copied ? t("copied") : t("copy")}>
                <IconButton size="small" aria-label={t("copy")} onClick={copy}>
                  <ContentCopyOutlined fontSize="small" />
                </IconButton>
              </Tooltip>
            </Stack>

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(3, 1fr)" }, gap: 2 }}>
              <Fact label={t("project")}>
                <Box
                  component={Link}
                  href={projectHref(session.projectId, filters)}
                  sx={{ color: m3.primary, textDecoration: "none", "&:hover": { textDecoration: "underline" } }}
                >
                  {projectName(session.projectId)}
                </Box>
              </Fact>
              <Fact label={t("started")}>{formatDateTimeShort(session.firstActivity, locale)}</Fact>
              <Fact label={t("lastActivity")}>{formatDateTimeShort(session.lastActivity, locale)}</Fact>
              <Fact label={t("span")}>
                {formatSpan(new Date(session.lastActivity).getTime() - new Date(session.firstActivity).getTime(), locale)}
              </Fact>
              <Fact label={tc("cost")}>{formatCost(session.cost, locale)}</Fact>
              <Fact label={tc("tokens")}>{formatTokens(session.tokens, locale)}</Fact>
              <Fact label={t("requests")}>
                {detail.data ? formatInteger(requests.length, locale) : <Skeleton width={48} />}
              </Fact>
              <Fact label={tc("cacheRead")}>{formatTokens(session.cacheRead, locale)}</Fact>
              <Fact label={tc("output")}>{formatTokens(session.output, locale)}</Fact>
            </Box>

            {parts.length > 0 && (
              <ChartCard
                title={t("models.title")}
                subtitle={t("models.subtitle")}
                fill={false}
                chart={<RankedBars parts={parts} metric="cost" labelOf={(k) => k} />}
                table={() => <PartsTable parts={parts} metric="cost" labelOf={(k) => k} />}
              />
            )}

            <ChartCard
              title={t("context.title")}
              subtitle={t("context.subtitle")}
              fill={false}
              chart={
                detail.error ? (
                  <Alert severity="error">
                    {t("loadFailed")}: {detail.error.message}
                  </Alert>
                ) : detail.data ? (
                  <ContextChart requests={requests} label={t("context.title")} />
                ) : (
                  <Skeleton variant="rounded" height={240} />
                )
              }
              table={
                detail.data
                  ? () => (
                      <DataTable
                        rows={requests}
                        rowKey={(_, i) => String(i)}
                        maxHeight={320}
                        columns={[
                          { key: "time", label: tc("time"), render: (r) => formatDateTimeShort(r.timestamp, locale) },
                          { key: "model", label: tc("model"), render: (r) => r.model },
                          {
                            key: "context",
                            label: tc("context"),
                            numeric: true,
                            render: (r) => formatTokens(r.input + r.cacheCreate + r.cacheRead, locale),
                          },
                          { key: "output", label: tc("output"), numeric: true, render: (r) => formatTokens(r.output, locale) },
                        ]}
                      />
                    )
                  : undefined
              }
            />
          </Stack>
        )
      )}
    </Drawer>
  );
}
