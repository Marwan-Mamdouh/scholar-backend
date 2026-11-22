import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  BANK,
  QuestionDetail,
  getNeighbours,
  getQuestion,
  getQuestions,
} from "@/src/features/practice";

type Params = Promise<{ id: string }>;

// Every question is prerendered at build time; unknown ids 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return getQuestions().map((q) => ({ id: String(q.id) }));
}

export async function generateMetadata(props: { params: Params }): Promise<Metadata> {
  const q = getQuestion(Number((await props.params).id));
  if (!q) return {};
  return {
    title: `NEXUS | #${q.id} ${q.title} · ${BANK.name} Practice`,
    description: q.problem.slice(0, 160),
  };
}

export default async function QuestionPage(props: { params: Params }) {
  const { id } = await props.params;
  const question = getQuestion(Number(id));
  if (!question) notFound();

  const { prev, next } = getNeighbours(question.id);

  return (
    <QuestionDetail
      question={question}
      prev={prev && { id: prev.id, title: prev.title }}
      next={next && { id: next.id, title: next.title }}
      basePath={BANK.basePath}
      bankName={BANK.name}
    />
  );
}
