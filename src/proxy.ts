import createMiddleware from "next-intl/middleware";

import { routing } from "./i18n/routing";

/** Redirects `/` and unprefixed paths to a locale, and remembers the choice. */
export default createMiddleware(routing);

export const config = {
  // Skip API routes, Next.js internals and files with an extension.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
