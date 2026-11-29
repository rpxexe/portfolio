import type { Metadata } from "next";
import { WorkCatalog } from "@/components/WorkCatalog";
import { FitLens } from "@/components/FitLens";
import { PROFILE } from "@/data/profile";
import { SectionHeading } from "@/components/SectionHeading";
import { getSyncedWorkProjects } from "@/lib/portfoliosync";

export const revalidate = 60;

export const metadata: Metadata = {
  title: `Work: ${PROFILE.name}`,
  description:
    "Projects by Rishabh Vishwakarma ranked by architectural complexity, from Electron/Win32 systems to AI workflow orchestration.",
};

export default async function WorkPage() {
  const { projects, source, syncedCount } = await getSyncedWorkProjects();

  return (
    <section className="band-section--tight" aria-labelledby="work-page-heading">
      <div className="container flex flex-col gap-10">
        <div className="flex flex-col gap-4 max-w-3xl">
          <SectionHeading as="h1" index="W" kicker="index/work" title="Systems & *production* work" id="work-page-heading" />
          <p data-reveal className="lead text-ink-2">
            Ranked from native Windows protocols to multi-LLM orchestration and SaaS platforms.
          </p>
          {source === "portfoliosync" && (
            <p className="measured text-xs text-accent">
              github sync active · {syncedCount} repo{syncedCount === 1 ? "" : "s"} refreshed via PortfolioSync
            </p>
          )}
        </div>

        <FitLens />

        <WorkCatalog projects={projects} />
      </div>
    </section>
  );
}
