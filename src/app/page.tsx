import { Hero } from "@/components/Hero";
import { HomeSections } from "@/components/HomeSections";
import { GitHubPulse } from "@/components/GitHubPulse";
import { getSyncedWorkProjects } from "@/lib/portfoliosync";

// Re-render at most every 60s so PortfolioSync stays fresh (GitHubPulse caches at 1h)
export const revalidate = 60;

export default async function HomePage() {
  const { projects } = await getSyncedWorkProjects();

  return (
    <>
      <Hero projectCount={projects.length} />
      <HomeSections projects={projects} pulse={<GitHubPulse />} />
    </>
  );
}
