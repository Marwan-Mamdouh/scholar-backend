// Server-only: imported by Server Components, so the 850 KB JSON never reaches the client bundle.
import raw from "./data/systemverilog.json";
import type {
  Difficulty,
  PracticeFacets,
  Question,
  QuestionSummary,
  SectionInfo,
} from "./practice.type";

export const DIFFICULTY_ORDER: Difficulty[] = [
  "Easy",
  "Medium",
  "Hard",
  "Interview Challenge",
];

const questions = (raw as Question[]).toSorted((a, b) => a.id - b.id);
const byId = new Map(questions.map((q) => [q.id, q]));

export const getQuestions = (): Question[] => questions;

export const getQuestion = (id: number): Question | undefined => byId.get(id);

export const getSummaries = (): QuestionSummary[] =>
  questions.map(({ id, section, sectionSlug, topic, type, difficulty, title, code, skills }) => ({
    id,
    section,
    sectionSlug,
    topic,
    type,
    difficulty,
    title,
    skills,
    hasCode: Boolean(code?.trim()),
  }));

export const getFacets = (): PracticeFacets => {
  const sections = new Map<string, SectionInfo>();
  const types = new Map<string, number>();

  for (const q of questions) {
    const s = sections.get(q.sectionSlug);
    if (s) s.count++;
    else sections.set(q.sectionSlug, { slug: q.sectionSlug, name: q.section, count: 1 });
    types.set(q.type, (types.get(q.type) ?? 0) + 1);
  }

  return {
    sections: [...sections.values()],
    difficulties: DIFFICULTY_ORDER.filter((d) => questions.some((q) => q.difficulty === d)),
    types: [...types.entries()].toSorted((a, b) => b[1] - a[1]).map(([t]) => t),
  };
};

/** Previous / next question in id order, for the detail page's pager. */
export const getNeighbours = (id: number) => {
  const i = questions.findIndex((q) => q.id === id);
  return {
    prev: i > 0 ? questions[i - 1] : undefined,
    next: i >= 0 && i < questions.length - 1 ? questions[i + 1] : undefined,
  };
};

export const BANK = {
  slug: "systemverilog",
  name: "SystemVerilog",
  basePath: "/practice/systemverilog",
} as const;
