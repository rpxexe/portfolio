import { PROJECTS, type ArchitectureNode, type ProjectCaseStudy, type ProjectTier } from "@/data/projects";

export interface PortfolioSyncProject {
  id: string;
  name: string;
  slug?: string;
  description?: string | null;
  aiSummary?: string | null;
  detectedStack?: string[] | null;
  repoUrl?: string | null;
  liveUrl?: string | null;
  homepageUrl?: string | null;
  homepage_url?: string | null;
  homepage?: string | null;
  demoUrl?: string | null;
  category?: string | null;
  tier?: string | null;
  year?: string | number | null;
  runtime?: string | null;
  order?: number | null;
  featured?: boolean | null;
  updatedAt?: string | null;
}

interface PortfolioSyncResponse {
  projects?: PortfolioSyncProject[];
}

export interface SyncedWorkResult {
  projects: ProjectCaseStudy[];
  source: "portfoliosync" | "static";
  syncedCount: number;
}

const DEFAULT_API_URL = "http://localhost:3000";
const REQUEST_TIMEOUT_MS = 3000;

function normalizeRepoUrl(url?: string | null): string {
  if (!url) return "";
  return url
    .trim()
    .toLowerCase()
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "project";
}

function safeExternalUrl(url?: string | null): string | undefined {
  const trimmed = url?.trim();
  if (!trimmed) return undefined;
  const candidate =
    !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && /^[^\s/]+\.[^\s]+/.test(trimmed)
      ? `https://${trimmed}`
      : trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function resolveLiveUrl(remote: PortfolioSyncProject): string | undefined {
  for (const candidate of [
    remote.liveUrl,
    remote.homepageUrl,
    remote.homepage_url,
    remote.homepage,
    remote.demoUrl,
  ]) {
    const valid = safeExternalUrl(candidate);
    if (valid) return valid;
  }
  return undefined;
}

function mergeStack(detected: string[] = [], existing: string[] = []): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const item of [...detected, ...existing]) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(clean);
  }
  return merged;
}

function inferTier(rawTier?: string | null, stack: string[] = [], text = ""): ProjectTier {
  if (rawTier === "systems" || rawTier === "ai" || rawTier === "fullstack" || rawTier === "web") {
    return rawTier;
  }
  const haystack = `${stack.join(" ")} ${text}`.toLowerCase();
  if (/\b(electron|win32|c\+\+|c#|rust|webrtc|udp|tcp|ipc|kernel|native)\b/.test(haystack)) {
    return "systems";
  }
  if (/\b(llm|openai|gemini|anthropic|langchain|inngest|agent|ai|rag|ml|pytorch)\b/.test(haystack)) {
    return "ai";
  }
  if (/\b(prisma|drizzle|postgres|postgresql|mongodb|supabase|trpc|sql|auth)\b/.test(haystack)) {
    return "fullstack";
  }
  return "web";
}

const TIER_CATEGORY: Record<ProjectTier, string> = {
  systems: "Systems & Desktop",
  ai: "AI & Automation",
  fullstack: "Full-Stack SaaS",
  web: "Mobile & Web",
};

// Screenshots in public/projects for repos that have no curated entry, keyed by slugified name or repo name.
const SYNCED_SCREENSHOTS: Record<string, string> = {
  portfoliosync: "/projects/portfoliosync.png",
  "github-portfolio-sync": "/projects/portfoliosync.png",
  portfolio: "/projects/Rishabh Vishwakarma_ Full-Stack & Systems Engineer.png",
  upnotify: "/projects/Upnotify.png",
  "ai-workforce": "/projects/ai-workforce.png",
  footnote: "/projects/Footnote-chatbot.png",
  "footnote-chatbot": "/projects/Footnote-chatbot.png",
};

function findScreenshot(name: string, repoUrl?: string | null): string | undefined {
  const repoName = normalizeRepoUrl(repoUrl).split("/").pop() ?? "";
  return SYNCED_SCREENSHOTS[slugify(name)] ?? (repoName ? SYNCED_SCREENSHOTS[slugify(repoName)] : undefined);
}

function buildSyncedArchitectureFlow(name: string, stack: string[], liveUrl?: string): ArchitectureNode[] {
  const primaryStack = stack.slice(0, 3).join(" · ") || "TypeScript / GitHub";
  return [
    {
      id: "source",
      label: name,
      role: "GitHub Repo",
      detail: "Synced automatically via PortfolioSync",
      layer: "person",
    },
    {
      id: "stack",
      label: primaryStack,
      role: "Detected Stack",
      detail: stack.length > 0 ? `Detected ${stack.join(", ")}` : "Repository stack analysis",
      layer: "instrument",
    },
    {
      id: "delivery",
      label: liveUrl ? "Production App" : "Source Release",
      role: liveUrl ? "Deployment" : "Repository",
      detail: liveUrl ?? "Hosted on GitHub",
      layer: "instrument",
    },
  ];
}

function findCuratedMatch(remote: PortfolioSyncProject): ProjectCaseStudy | undefined {
  const remoteRepo = normalizeRepoUrl(remote.repoUrl);
  const remoteName = (remote.name ?? "").trim();
  const remoteSlug = slugify(remote.slug ?? remoteName);

  return PROJECTS.find((p) => {
    if (remoteRepo && normalizeRepoUrl(p.repoUrl) === remoteRepo) return true;
    return p.slug === remoteSlug || (remoteName.length > 0 && p.name.toLowerCase() === remoteName.toLowerCase());
  });
}

function mergeWithCurated(
  remote: PortfolioSyncProject,
  curated: ProjectCaseStudy,
  rank: number,
): ProjectCaseStudy {
  const detectedStack = Array.isArray(remote.detectedStack) ? remote.detectedStack : [];
  const summary = remote.aiSummary?.trim() || remote.description?.trim() || curated.summary;
  const repoUrl = safeExternalUrl(remote.repoUrl) ?? curated.repoUrl;
  const liveUrl = resolveLiveUrl(remote) ?? curated.liveUrl;

  return {
    ...curated,
    rank,
    featured: typeof remote.featured === "boolean" ? remote.featured : curated.featured,
    name: remote.name?.trim() || curated.name,
    summary,
    repoUrl,
    liveUrl,
    stack: detectedStack.length > 0 ? mergeStack(detectedStack, curated.stack) : curated.stack,
  };
}

function mapRemoteToProject(
  remote: PortfolioSyncProject,
  rank: number,
  usedSlugs: Set<string>,
): ProjectCaseStudy {
  const name = remote.name?.trim() || `Project ${rank}`;
  const baseSlug = slugify(remote.slug ?? name);
  let slug = baseSlug;
  let suffix = 2;
  while (usedSlugs.has(slug)) {
    slug = `${baseSlug}-${suffix++}`;
  }
  usedSlugs.add(slug);

  const stack = mergeStack(Array.isArray(remote.detectedStack) ? remote.detectedStack : []);
  const summary =
    remote.aiSummary?.trim() ||
    remote.description?.trim() ||
    `${name} synced from GitHub via PortfolioSync.`;
  const tagline =
    remote.description?.trim() ||
    (summary.length > 110 ? `${summary.slice(0, 107).trimEnd()}...` : summary);
  const tier = inferTier(remote.tier, stack, `${name} ${summary}`);
  const category = remote.category?.trim() || TIER_CATEGORY[tier];
  const liveUrl = resolveLiveUrl(remote);
  const repoUrl = safeExternalUrl(remote.repoUrl) ?? "https://github.com";
  const parsedYear =
    remote.year != null
      ? String(remote.year)
      : remote.updatedAt && !Number.isNaN(Date.parse(remote.updatedAt))
        ? String(new Date(remote.updatedAt).getFullYear())
        : String(new Date().getFullYear());
  const runtime = remote.runtime?.trim() || stack.slice(0, 3).join(" + ") || "GitHub Repository";

  return {
    slug,
    rank,
    name,
    tagline,
    category,
    tier,
    featured: typeof remote.featured === "boolean" ? remote.featured : true,
    repoUrl,
    liveUrl,
    screenshotPath: findScreenshot(name, remote.repoUrl),
    year: parsedYear,
    runtime,
    stack,
    complexityFocus: "Synced repository metadata and detected stack",
    summary,
    problem: remote.description?.trim() || `${name} repository synced from GitHub.`,
    architectureSummary: summary,
    highlights: [
      remote.aiSummary?.trim() || `${name} synced from GitHub via PortfolioSync.`,
      ...(stack.length > 0 ? [`Detected stack: ${stack.join(", ")}.`] : []),
    ],
    modules: [
      {
        path: repoUrl.replace(/^https?:\/\/github\.com\//i, "") || name,
        responsibility: "Source repository synced via PortfolioSync",
      },
    ],
    architectureFlow: buildSyncedArchitectureFlow(name, stack, liveUrl),
  };
}

export async function getSyncedWorkProjects(): Promise<SyncedWorkResult> {
  const apiKey = process.env.PORTFOLIOSYNC_API_KEY?.trim();
  if (!apiKey) {
    return { projects: PROJECTS, source: "static", syncedCount: 0 };
  }

  const baseUrl = (process.env.PORTFOLIOSYNC_API_URL?.trim() || DEFAULT_API_URL).replace(/\/+$/, "");

  try {
    const res = await fetch(`${baseUrl}/api/v1/projects?sort=order`, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!res.ok) {
      return { projects: PROJECTS, source: "static", syncedCount: 0 };
    }

    const data = (await res.json()) as PortfolioSyncResponse;
    if (!Array.isArray(data.projects) || data.projects.length === 0) {
      return { projects: PROJECTS, source: "static", syncedCount: 0 };
    }

    const usedSlugs = new Set<string>(PROJECTS.map((p) => p.slug));
    const matchedCuratedSlugs = new Set<string>();
    const syncedList: ProjectCaseStudy[] = [];

    for (const remote of data.projects) {
      const rank = syncedList.length + 1;
      const curated = findCuratedMatch(remote);
      if (curated && !matchedCuratedSlugs.has(curated.slug)) {
        matchedCuratedSlugs.add(curated.slug);
        syncedList.push(mergeWithCurated(remote, curated, rank));
      } else {
        syncedList.push(mapRemoteToProject(remote, rank, usedSlugs));
      }
    }

    const remainingCurated = PROJECTS.filter((p) => !matchedCuratedSlugs.has(p.slug)).map((p, idx) => ({
      ...p,
      rank: syncedList.length + idx + 1,
    }));

    return {
      projects: [...syncedList, ...remainingCurated],
      source: "portfoliosync",
      syncedCount: syncedList.length,
    };
  } catch {
    return { projects: PROJECTS, source: "static", syncedCount: 0 };
  }
}
