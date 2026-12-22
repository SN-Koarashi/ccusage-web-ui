"use client";

import { Fragment, useLayoutEffect, useState, type ReactNode } from "react";

/**
 * Remounts its children each time Next.js hides the page (pages are kept in a
 * hidden React <Activity> instead of unmounting on navigation).
 *
 * For buttons that navigate away: MUI's ripple starts its exit timer on mouse
 * up, the page is hidden before the timer fires (which cancels it), and when
 * the page is shown again the ripple never restarts it. The ripple then stays
 * in the DOM and replays its fade every time the page comes back. A fresh
 * button has no ripples.
 */
export function RemountOnHide({ children }: { children: ReactNode }) {
  const [generation, setGeneration] = useState(0);
  // Layout effect cleanups run when Activity hides the subtree.
  useLayoutEffect(() => () => setGeneration((g) => g + 1), []);
  return <Fragment key={generation}>{children}</Fragment>;
}
