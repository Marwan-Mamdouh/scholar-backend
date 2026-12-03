// Maps SiliconDV's practice data (vendor/silicondv, a git subtree of
// github.com/AbinayaS-19/silicondv) onto our Question shape at load time, so a
// `git subtree pull` is all it takes to pick up new problems.
import type { Difficulty, Question } from "./practice.type";

export const SILICONDV_AUTHOR = "Abinaya";
export const SILICONDV_URL = "https://silicondv.com";
export const SILICONDV_CREDIT = `${SILICONDV_AUTHOR}, SiliconDV (silicondv.com)`;

interface SdvTrack {
  id: string;
  title: string;
}

interface SdvProblem {
  id: string;
  track: string;
  level: string;
  /** "<track number>.<position>", e.g. "2.6". */
  num: string;
  title: string;
  statement: string;
  starter?: string | null;
  solution?: string | null;
  /** "code" solutions are SystemVerilog; the others are prose. */
  solution_kind?: string;
  details?: string | null;
  example?: string | null;
  constraints?: string[];
  hints?: string[];
  takeaway?: string | null;
}

export interface SdvData {
  tracks: SdvTrack[];
  problems: SdvProblem[];
}

const LEVELS: Record<string, Difficulty> = {
  beginner: "Easy",
  intermediate: "Medium",
  advanced: "Hard",
};

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Stable numeric id from "<track>.<n>": 2.6 -> 206. Our routes need numbers; hers are strings. */
export const sdvNumericId = (num: string): number | null => {
  const m = /^(\d+)\.(\d+)$/.exec(num.trim());
  if (!m) return null;
  const [major, minor] = [Number(m[1]), Number(m[2])];
  return minor < 100 ? major * 100 + minor : null;
};

const text = (s: string | null | undefined) => s?.trim() ?? "";

export const fromSiliconDV = (data: SdvData): Question[] => {
  const tracks = new Map(data.tracks.map((t) => [t.id, t.title]));
  const seen = new Set<number>();

  return data.problems.flatMap((p): Question[] => {
    const id = sdvNumericId(p.num);
    // Skip rather than crash the bank if upstream changes its numbering.
    if (id === null || seen.has(id)) return [];
    seen.add(id);

    const section = tracks.get(p.track) ?? p.track;
    const isCode = p.solution_kind === "code";
    const explanation = [text(p.details), text(p.example) && `Example:\n${text(p.example)}`]
      .filter(Boolean)
      .join("\n\n");

    return [
      {
        id,
        section,
        sectionSlug: slugify(p.track),
        topic: section,
        subtopic: p.level ? p.level[0]!.toUpperCase() + p.level.slice(1) : "",
        type: isCode ? "Coding" : "Design",
        difficulty: LEVELS[p.level] ?? null,
        title: p.title,
        code: text(p.starter) || null,
        problem: text(p.statement),
        requirements: [],
        constraints: p.constraints ?? [],
        skills: [],
        hints: p.hints ?? [],
        mistakes: [],
        notes: text(p.takeaway),
        solution: (isCode ? explanation : [text(p.solution), explanation].filter(Boolean).join("\n\n")) || null,
        solutionCode: isCode ? text(p.solution) || null : null,
        credit: SILICONDV_CREDIT,
      },
    ];
  });
};
