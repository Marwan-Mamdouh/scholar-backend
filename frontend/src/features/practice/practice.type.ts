export type Difficulty = "Easy" | "Medium" | "Hard" | "Interview Challenge";

export interface Question {
  id: number;
  section: string;
  sectionSlug: string;
  topic: string;
  subtopic: string;
  type: string;
  difficulty: Difficulty;
  title: string;
  code: string | null;
  problem: string;
  requirements: string[];
  constraints: string[];
  skills: string[];
  hints: string[];
  mistakes: string[];
  notes: string;
}

/** The slice of a question the list page needs — keeps the client payload small. */
export type QuestionSummary = Pick<
  Question,
  "id" | "section" | "sectionSlug" | "topic" | "type" | "difficulty" | "title"
> & { hasCode: boolean; skills: string[] };

export interface SectionInfo {
  slug: string;
  name: string;
  count: number;
}

export interface PracticeFacets {
  sections: SectionInfo[];
  difficulties: Difficulty[];
  types: string[];
}
