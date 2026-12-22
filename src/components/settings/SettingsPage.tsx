"use client";

import { useMemo, useState, type ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Paper from "@mui/material/Paper";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import RestartAltOutlined from "@mui/icons-material/RestartAltOutlined";
import { useLocale, useTranslations } from "next-intl";

import { DashboardStates, LoadError, PageSkeleton } from "@/components/dashboard/DataStates";
import { useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { formatDateTime } from "@/lib/format";
import { agentLabel } from "@/lib/usage/agents";
import type {
  CostMode,
  EffectiveSettings,
  PeerStatus,
  SettingsPayload,
  UsagePayload,
  UserSettings,
} from "@/lib/usage/types";
import { useDashboard } from "@/lib/usage/useDashboard";
import { SettingsSaveError, useSaveSettings, useSettings } from "@/lib/usage/useUsage";
import { buildProjectNames } from "@/server/ccusage/projectName";
import { m3 } from "@/theme/m3Tokens.generated";

const MODES: CostMode[] = ["auto", "calculate", "display"];

type Patch = { [K in keyof UserSettings]?: UserSettings[K] | null };

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <Card>
      <CardContent sx={{ p: { xs: 2, md: 3 } }}>
        <Typography variant="subtitle1" component="h2">
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {subtitle}
          </Typography>
        )}
        {!subtitle && <Box sx={{ mb: 2 }} />}
        {children}
      </CardContent>
    </Card>
  );
}

/** "Default: x" under a field that differs from its default, with a reset button. */
function DefaultHint({ isDefault, value, onReset }: { isDefault: boolean; value: string; onReset: () => void }) {
  const t = useTranslations("settings");
  if (isDefault) return null;
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", mt: 0.5 }}>
      <Typography variant="caption" color="text.secondary">
        {t("default", { value })}
      </Typography>
      <Tooltip title={t("resetField")}>
        <IconButton size="small" aria-label={t("resetField")} onClick={onReset}>
          <RestartAltOutlined sx={{ fontSize: 16 }} />
        </IconButton>
      </Tooltip>
    </Stack>
  );
}

/** PEERS from .env (read-only here) and whether each one answers. */
function PeersSection({ peers }: { peers: PeerStatus[] }) {
  const t = useTranslations("settings.peers");
  const locale = useLocale();
  const state = (p: PeerStatus) =>
    p.error
      ? { text: t(p.ok ? "outdated" : "failed", { message: p.error }), color: p.ok ? "warning.main" : "error.main" }
      : p.ok
        ? { text: t("ok"), color: "text.primary" }
        : { text: t(p.loading ? "loading" : "waiting"), color: "text.secondary" };

  return (
    <Section title={t("title")} subtitle={t("subtitle")}>
      {peers.length === 0 ? (
        <Typography color="text.secondary">{t("empty")}</Typography>
      ) : (
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                {(["name", "url", "state", "fetchedAt"] as const).map((k) => (
                  <TableCell key={k} sx={{ color: "text.secondary" }}>
                    {t(k)}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {peers.map((p) => {
                const s = state(p);
                return (
                  <TableRow key={p.url}>
                    <TableCell>{p.name}</TableCell>
                    <TableCell sx={{ fontFamily: "monospace", fontSize: 13 }}>{p.url}</TableCell>
                    <TableCell sx={{ color: s.color, wordBreak: "break-word" }}>{s.text}</TableCell>
                    <TableCell>{p.fetchedAt ? formatDateTime(p.fetchedAt, locale) : "—"}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Box>
      )}
    </Section>
  );
}

function SettingsForm({
  settings,
  data,
  onSaved,
}: {
  settings: SettingsPayload;
  data: UsagePayload;
  /** Called after a save. The form remounts with the new values right after, so it cannot own the toast. */
  onSaved: () => void;
}) {
  const t = useTranslations("settings");
  const tAll = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const save = useSaveSettings();
  const { effective, defaults } = settings;

  const [draft, setDraft] = useState<EffectiveSettings>(effective);
  const [ttlText, setTtlText] = useState(String(effective.cacheTtlSeconds));
  const set = <K extends keyof EffectiveSettings>(key: K, value: EffectiveSettings[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const timezones = useMemo(() => {
    const list = Intl.supportedValuesOf("timeZone");
    return list.includes(draft.timezone) ? list : [draft.timezone, ...list];
  }, [draft.timezone]);

  // Folder projects with the name they get without any alias.
  const projects = useMemo(() => {
    const folders = data.projects.filter((p) => !p.unattributed);
    const auto = buildProjectNames(
      folders.map((p) => p.raw),
      new Map(),
    );
    return folders.map((p) => ({ raw: p.raw, auto: auto.get(p.raw) ?? p.raw }));
  }, [data.projects]);

  const ttlValid = /^\d+$/.test(ttlText) && Number(ttlText) <= 86_400;
  const aliasesOf = (d: EffectiveSettings) =>
    Object.fromEntries(Object.entries(d.projectAliases).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()]));
  const dirty =
    draft.timezone !== effective.timezone ||
    draft.mode !== effective.mode ||
    draft.offline !== effective.offline ||
    ttlText !== String(effective.cacheTtlSeconds) ||
    JSON.stringify(aliasesOf(draft)) !== JSON.stringify(aliasesOf(effective));

  const fieldErrors = save.error instanceof SettingsSaveError ? save.error.fields : {};

  const submit = () => {
    const ttl = Number(ttlText);
    // A value equal to its default is sent as null, so the file only keeps real overrides.
    const pick = <K extends keyof EffectiveSettings>(key: K, value: EffectiveSettings[K]) =>
      value === defaults[key] ? null : value;
    const aliases = aliasesOf(draft);
    const changedAliases = Object.fromEntries(
      Object.entries(aliases).filter(([k, v]) => defaults.projectAliases[k] !== v),
    );
    const patch: Patch = {
      timezone: pick("timezone", draft.timezone),
      mode: pick("mode", draft.mode),
      offline: pick("offline", draft.offline),
      cacheTtlSeconds: pick("cacheTtlSeconds", ttl),
      projectAliases: Object.keys(changedAliases).length ? changedAliases : null,
    };
    save.mutate(patch, { onSuccess: onSaved });
  };

  const discard = () => {
    setDraft(effective);
    setTtlText(String(effective.cacheTtlSeconds));
    save.reset();
  };

  return (
    <Stack spacing={2} sx={{ pb: dirty ? 10 : 0 }}>
      {!settings.storage.writable && <Alert severity="warning">{t("notWritable")}</Alert>}

      <Section title={t("data.title")} subtitle={t("data.subtitle")}>
        <Stack spacing={3} sx={{ maxWidth: 640 }}>
          <div>
            <Autocomplete
              options={timezones}
              value={draft.timezone}
              onChange={(_, v) => v && set("timezone", v)}
              disableClearable
              renderInput={(params) => (
                <TextField
                  {...params}
                  label={t("timezone.label")}
                  helperText={fieldErrors.timezone ? t("invalid") : t("timezone.help")}
                  error={!!fieldErrors.timezone}
                />
              )}
            />
            <DefaultHint
              isDefault={draft.timezone === defaults.timezone}
              value={defaults.timezone}
              onReset={() => set("timezone", defaults.timezone)}
            />
          </div>

          <div>
            <Typography variant="subtitle2" component="h3" id="mode-label">
              {t("mode.label")}
            </Typography>
            <RadioGroup
              aria-labelledby="mode-label"
              value={draft.mode}
              onChange={(e) => set("mode", e.target.value as CostMode)}
            >
              {MODES.map((m) => (
                <FormControlLabel
                  key={m}
                  value={m}
                  control={<Radio />}
                  sx={{ alignItems: "flex-start", mt: 1, "& .MuiRadio-root": { pt: 0.25 } }}
                  label={
                    <div>
                      <Typography variant="body1">{t(`mode.${m}`)}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {t(`mode.${m}Help`)}
                      </Typography>
                    </div>
                  }
                />
              ))}
            </RadioGroup>
            <Typography variant="caption" color="text.secondary">
              {t("mode.note")}
            </Typography>
            <DefaultHint
              isDefault={draft.mode === defaults.mode}
              value={t(`mode.${defaults.mode}`)}
              onReset={() => set("mode", defaults.mode)}
            />
          </div>

          <div>
            <FormControlLabel
              control={<Switch checked={draft.offline} onChange={(e) => set("offline", e.target.checked)} />}
              label={
                <div>
                  <Typography variant="body1">{t("offline.label")}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {t("offline.help")}
                  </Typography>
                </div>
              }
              sx={{ alignItems: "flex-start", "& .MuiSwitch-root": { mt: -0.5 } }}
            />
          </div>

          <div>
            <TextField
              label={t("ttl.label")}
              value={ttlText}
              onChange={(e) => setTtlText(e.target.value.trim())}
              error={!ttlValid || !!fieldErrors.cacheTtlSeconds}
              helperText={!ttlValid || fieldErrors.cacheTtlSeconds ? t("invalid") : t("ttl.help")}
              slotProps={{
                htmlInput: { inputMode: "numeric" },
                input: { endAdornment: <InputAdornment position="end">{t("ttl.unit")}</InputAdornment> },
              }}
              sx={{ maxWidth: 240 }}
            />
            <DefaultHint
              isDefault={ttlText === String(defaults.cacheTtlSeconds)}
              value={`${defaults.cacheTtlSeconds} ${t("ttl.unit")}`}
              onReset={() => setTtlText(String(defaults.cacheTtlSeconds))}
            />
          </div>
        </Stack>
      </Section>

      <Section title={t("aliases.title")} subtitle={t("aliases.subtitle")}>
        {projects.length === 0 ? (
          <Typography color="text.secondary">{t("aliases.empty")}</Typography>
        ) : (
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ color: "text.secondary" }}>{t("aliases.folder")}</TableCell>
                  <TableCell sx={{ color: "text.secondary" }}>{t("aliases.auto")}</TableCell>
                  <TableCell sx={{ color: "text.secondary", minWidth: 220 }}>{t("aliases.alias")}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {projects.map((p) => (
                  <TableRow key={p.raw}>
                    <TableCell sx={{ fontFamily: "monospace", fontSize: 13, color: "text.secondary" }}>{p.raw}</TableCell>
                    <TableCell>{p.auto}</TableCell>
                    <TableCell>
                      <TextField
                        size="small"
                        fullWidth
                        value={draft.projectAliases[p.raw] ?? ""}
                        placeholder={p.auto}
                        onChange={(e) => set("projectAliases", { ...draft.projectAliases, [p.raw]: e.target.value })}
                        slotProps={{ htmlInput: { "aria-label": `${t("aliases.alias")}: ${p.raw}`, maxLength: 120 } }}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </Section>

      <PeersSection peers={data.peers} />

      <Section title={t("language.title")}>
        <RadioGroup
          row
          aria-label={t("language.title")}
          value={locale}
          onChange={(e) => {
            const { pathname, search } = window.location;
            const rest = pathname.replace(new RegExp(`^/${locale}(?=/|$)`), "") || "/";
            router.replace(`${rest}${search}`, { locale: e.target.value as (typeof routing.locales)[number] });
          }}
        >
          {routing.locales.map((l) => (
            <FormControlLabel key={l} value={l} control={<Radio />} label={tAll(`locales.${l}`)} lang={l} />
          ))}
        </RadioGroup>
      </Section>

      <Section title={t("status.title")}>
        <Table size="small" sx={{ "& td": { borderBottomColor: m3.outlineVariant } }}>
          <TableBody>
            {[
              [t("status.version"), data.config.ccusageVersion],
              [t("status.fetchedAt"), formatDateTime(data.fetchedAt, locale)],
              [t("status.range"), data.range.first ? `${data.range.first} – ${data.range.last}` : "—"],
              [t("status.agents"), data.agents.map(agentLabel).join(", ") || "—"],
              [
                t("status.file"),
                `${settings.storage.path}${settings.storage.writable ? "" : ` (${t("status.notWritable")})`}`,
              ],
            ].map(([label, value]) => (
              <TableRow key={label}>
                <TableCell sx={{ color: "text.secondary", width: 200 }}>{label}</TableCell>
                <TableCell sx={{ wordBreak: "break-all" }}>{value}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>

      {dirty && (
        <Paper
          elevation={0}
          sx={{
            position: "sticky",
            bottom: 16,
            zIndex: 2,
            p: 1.5,
            pl: 2.5,
            borderRadius: 4,
            bgcolor: m3.surfaceContainerHigh,
            display: "flex",
            alignItems: "center",
            gap: 1,
            flexWrap: "wrap",
          }}
          role="region"
          aria-label={t("unsaved")}
        >
          <Typography sx={{ flexGrow: 1 }}>
            {save.isError && !(save.error instanceof SettingsSaveError && Object.keys(save.error.fields).length)
              ? t("saveFailed", { message: save.error.message })
              : t("unsaved")}
          </Typography>
          <Button onClick={discard} disabled={save.isPending}>
            {t("discard")}
          </Button>
          <Button
            variant="contained"
            onClick={submit}
            disabled={!ttlValid || save.isPending || !settings.storage.writable}
          >
            {t("save")}
          </Button>
        </Paper>
      )}
    </Stack>
  );
}

export function SettingsPage() {
  const t = useTranslations("settings");
  const dash = useDashboard();
  const settings = useSettings();
  const [saved, setSaved] = useState(false);

  return (
    <>
      <DashboardStates dash={dash}>
        {({ data }) =>
          settings.error ? (
            <LoadError error={settings.error} onRetry={() => settings.refetch()} />
          ) : !settings.data ? (
            <PageSkeleton />
          ) : (
            // Remount with fresh state whenever the saved settings change.
            <SettingsForm
              key={JSON.stringify(settings.data.effective)}
              settings={settings.data}
              data={data}
              onSaved={() => setSaved(true)}
            />
          )
        }
      </DashboardStates>
      <Snackbar
        open={saved}
        autoHideDuration={3000}
        onClose={() => setSaved(false)}
        message={t("saved")}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      />
    </>
  );
}
