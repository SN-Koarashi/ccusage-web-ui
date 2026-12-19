import { describe, expect, it } from "vitest";

import { parseFilters } from "./filters";
import { projectHref, withFilters } from "./links";

describe("projectHref", () => {
  it("encodes the id and keeps range, metric and models but not agent/project filters", () => {
    const f = parseFilters(new URLSearchParams("range=7d&agents=claude&projects=x&models=opus&metric=tokens"));
    const href = projectHref("claude:-home-me-repo-a", f);
    expect(href).toBe("/projects/claude%3A-home-me-repo-a?range=7d&models=opus&metric=tokens");
  });

  it("omits an empty query", () => {
    expect(projectHref("codex:__unattributed__", parseFilters(new URLSearchParams()))).toBe(
      "/projects/codex%3A__unattributed__",
    );
    expect(withFilters("/projects", parseFilters(new URLSearchParams()))).toBe("/projects");
  });
});
