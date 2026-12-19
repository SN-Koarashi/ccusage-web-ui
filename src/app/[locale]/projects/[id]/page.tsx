import { Suspense } from "react";

import { PageSkeleton } from "@/components/dashboard/DataStates";
import { ProjectDetail } from "@/components/projects/ProjectDetail";

/**
 * Project ids are only known at runtime, so this route has no static params.
 * The detail reads the id with useParams() inside the boundary; the app
 * shell around it stays prerendered.
 */
export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProjectDetail />
    </Suspense>
  );
}
