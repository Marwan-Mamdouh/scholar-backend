import type { HubStats } from "@/src/components/hub";

export interface StatItem {
  value: string | null;
  label: string;
}

/**
 * The three headline numbers on the home page, taken from the database counts
 * served by GET /api/stats. Without a response the counters show a dash.
 */
export const homeStats = (stats: HubStats | null): StatItem[] => [
  {
    value: stats ? String(stats.research.researchers) : null,
    label: "Researchers",
  },
  {
    value: stats ? String(stats.industry.companies) : null,
    label: "Companies",
  },
  {
    value: stats ? String(stats.research.projects) : null,
    label: "Projects",
  },
];
