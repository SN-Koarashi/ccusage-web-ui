import { agentLabel } from "./agents";
import { OTHER_KEY } from "./aggregate";
import type { ProjectInfo } from "./types";

type T = (key: "common.unattributed" | "charts.other") => string;

/** Display name of a project; unattributed buckets are named after their agent. */
export function projectLabel(p: ProjectInfo, t: T): string {
  return p.unattributed ? `${agentLabel(p.agents[0] ?? "")} ${t("common.unattributed")}` : p.name;
}

/**
 * Labels for project ids, made unique (two folders can share a display name)
 * so chart legends, which key series by name, never merge them.
 */
export function projectLabels(projects: ProjectInfo[], t: T): Map<string, string> {
  const labels = new Map<string, string>([[OTHER_KEY, t("charts.other")]]);
  const seen = new Map<string, number>();
  for (const p of projects) {
    const base = projectLabel(p, t);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    labels.set(p.id, n === 1 ? base : `${base} (${n})`);
  }
  return labels;
}
