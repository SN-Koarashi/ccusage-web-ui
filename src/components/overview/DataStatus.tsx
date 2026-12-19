"use client";

import { useMemo } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Grid from "@mui/material/Grid";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { useLocale, useTranslations } from "next-intl";

import { formatCost, formatInteger, formatTokens } from "@/lib/format";
import { agentLabel } from "@/lib/usage/agents";
import type { UsagePayload } from "@/lib/usage/types";
import { useUsage } from "@/lib/usage/useUsage";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          {label}
        </Typography>
        <Typography variant="h5">{value}</Typography>
      </CardContent>
    </Card>
  );
}

function summarize(data: UsagePayload) {
  let cost = 0;
  let tokens = 0;
  const days = new Set<string>();
  const byProject = new Map<string, { cost: number; tokens: number }>();
  for (const f of data.facts) {
    const t = f.input + f.output + f.cacheCreate + f.cacheRead + f.reasoning;
    cost += f.cost;
    tokens += t;
    days.add(f.date);
    const p = byProject.get(f.projectId) ?? { cost: 0, tokens: 0 };
    p.cost += f.cost;
    p.tokens += t;
    byProject.set(f.projectId, p);
  }
  const projects = data.projects
    .map((p) => ({ ...p, ...(byProject.get(p.id) ?? { cost: 0, tokens: 0 }) }))
    .sort((a, b) => b.cost - a.cost);
  return { cost, tokens, days: days.size, projects };
}

/** M1 placeholder for the overview: proves the ccusage → API → UI pipeline. */
export function DataStatus() {
  const t = useTranslations();
  const locale = useLocale();
  const { data, error, isPending, refetch } = useUsage();
  const summary = useMemo(() => (data ? summarize(data) : null), [data]);

  if (isPending) {
    return (
      <Grid container spacing={2}>
        {Array.from({ length: 4 }, (_, i) => (
          <Grid key={i} size={{ xs: 6, md: 3 }}>
            <Skeleton variant="rounded" height={96} />
          </Grid>
        ))}
      </Grid>
    );
  }

  if (error) {
    return (
      <Alert
        severity="error"
        action={<Button color="inherit" onClick={() => refetch()}>{t("common.retry")}</Button>}
      >
        <Typography variant="subtitle2">{t("common.loadFailed")}</Typography>
        <Typography variant="body2" sx={{ fontFamily: "monospace", whiteSpace: "pre-wrap" }}>
          {error.message}
        </Typography>
      </Alert>
    );
  }

  if (!data || !summary) return null;

  if (data.facts.length === 0) {
    return <Alert severity="info">{t("common.noData")}</Alert>;
  }

  const range =
    data.range.first === data.range.last
      ? data.range.first
      : `${data.range.first} – ${data.range.last}`;

  return (
    <Stack spacing={3}>
      <div>
        <Typography variant="h5">{t("status.title")}</Typography>
        <Typography color="text.secondary">{t("status.subtitle")}</Typography>
      </div>

      <Grid container spacing={2}>
        <Grid size={{ xs: 6, md: 3 }}>
          <Stat label={t("status.totalCost")} value={formatCost(summary.cost, locale)} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <Stat label={t("status.totalTokens")} value={formatTokens(summary.tokens, locale)} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <Stat label={t("status.days")} value={formatInteger(summary.days, locale)} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <Stat label={t("status.projects")} value={formatInteger(data.projects.length, locale)} />
        </Grid>
      </Grid>

      <Card>
        <CardContent>
          <Table size="small">
            <TableBody>
              {[
                [t("status.range"), range],
                [t("status.rows"), formatInteger(data.facts.length, locale)],
                [t("status.timezone"), data.config.timezone],
                [
                  t("status.pricing"),
                  data.config.offline ? t("status.pricingOffline") : t("status.pricingOnline"),
                ],
                [t("status.version"), data.config.ccusageVersion],
              ].map(([label, value]) => (
                <TableRow key={label}>
                  <TableCell sx={{ color: "text.secondary", width: 180 }}>{label}</TableCell>
                  <TableCell>{value}</TableCell>
                </TableRow>
              ))}
              <TableRow>
                <TableCell sx={{ color: "text.secondary" }}>{t("status.agents")}</TableCell>
                <TableCell>
                  <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                    {data.agents.map((a) => <Chip key={a} label={agentLabel(a)} size="small" />)}
                  </Stack>
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell sx={{ color: "text.secondary", borderBottom: 0 }}>
                  {t("status.models")}
                </TableCell>
                <TableCell sx={{ borderBottom: 0 }}>
                  <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                    {data.models.map((m) => (
                      <Chip key={m} label={m} size="small" variant="outlined" />
                    ))}
                  </Stack>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="subtitle1" gutterBottom>
            {t("status.projectList")}
          </Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("status.projects")}</TableCell>
                <TableCell>{t("status.agents")}</TableCell>
                <TableCell align="right">{t("status.totalTokens")}</TableCell>
                <TableCell align="right">{t("status.projectCost")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {summary.projects.map((p) => (
                <TableRow key={p.id} hover>
                  <TableCell title={p.unattributed ? undefined : p.raw}>
                    {p.unattributed ? t("common.unattributed") : p.name}
                  </TableCell>
                  <TableCell>{agentLabel(p.agent)}</TableCell>
                  <TableCell align="right">{formatTokens(p.tokens, locale)}</TableCell>
                  <TableCell align="right">{formatCost(p.cost, locale)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </Stack>
  );
}
