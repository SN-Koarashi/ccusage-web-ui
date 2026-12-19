import { Suspense } from "react";

import { PageSkeleton } from "@/components/dashboard/DataStates";
import { ProjectsPage } from "@/components/projects/ProjectsPage";

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProjectsPage />
    </Suspense>
  );
}
