import type { MetadataRoute } from "next";
import { profile } from "@/lib/data";
import { articles } from "@/lib/articles";
import { caseStudies } from "@/lib/case-studies";

// Section anchors are not separate URLs. Use reviewed content dates for lastModified,
// rather than a timestamp that changes on every build.
// The pages that restate the CV change when it does; bump this with every CV update.
const CV_UPDATED = new Date("2026-12-05");

export default function sitemap(): MetadataRoute.Sitemap {
  const newest = articles.map((a) => a.updated ?? a.published).sort().at(-1);
  return [
    {
      url: `${profile.url}/`,
      lastModified: CV_UPDATED,
      changeFrequency: "monthly",
      priority: 1,
      alternates: { languages: { en: `${profile.url}/`, ar: `${profile.url}/ar` } },
    },
    {
      url: `${profile.url}/work`,
      lastModified: CV_UPDATED,
      changeFrequency: "monthly" as const,
      priority: 0.9,
    },
    {
      url: `${profile.url}/articles`,
      ...(newest && { lastModified: new Date(newest) }),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    },
    {
      url: `${profile.url}/ar`,
      lastModified: CV_UPDATED,
      changeFrequency: "monthly" as const,
      priority: 0.7,
      alternates: { languages: { en: `${profile.url}/`, ar: `${profile.url}/ar` } },
    },
    ...["about", "hire", "lab", "frontend-developer", "dotnet-developer", "ai-engineer", "azure-developer", "visual-foxpro-migration", "certifications"].map((page) => ({
      url: `${profile.url}/${page}`,
      lastModified: CV_UPDATED,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    ...articles.map((a) => ({
      url: `${profile.url}/articles/${a.slug}`,
      lastModified: new Date(a.updated ?? a.published),
      changeFrequency: "yearly" as const,
      priority: 0.8,
    })),
    ...caseStudies.map((study) => ({
      url: `${profile.url}/work/${study.slug}`,
      ...(study.updated && { lastModified: new Date(study.updated) }),
      changeFrequency: "yearly" as const,
      priority: 0.8,
    })),
  ];
}
