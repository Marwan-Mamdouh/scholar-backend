import { describe, expect, it } from "vitest";
import type { HubStats } from "@/src/components/hub";
import { homeStats } from "./homeStats";

const stats: HubStats = {
  research: {
    researchers: 879,
    universities: 12,
    faculties: 30,
    papers: 5000,
    authors: 700,
    publications: 400,
    publishers: 3,
    projects: 120,
    projectUniversities: 8,
  },
  industry: {
    jobs: 250,
    companies: 20,
    branches: 60,
    countries: 9,
    cities: 25,
  },
};

describe("homeStats", () => {
  it("maps the home page counters to the database counts", () => {
    expect(homeStats(stats)).toEqual([
      { value: "879", label: "Researchers" },
      { value: "20", label: "Companies" },
      { value: "120", label: "Projects" },
    ]);
  });

  it("falls back to dashes when the stats endpoint is unreachable", () => {
    expect(homeStats(null)).toEqual([
      { value: null, label: "Researchers" },
      { value: null, label: "Companies" },
      { value: null, label: "Projects" },
    ]);
  });
});
