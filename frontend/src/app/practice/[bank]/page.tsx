import type { Metadata } from "next";
import { Suspense } from "react";
import { ToolsContainer, ToolsHero } from "@/src/features/tools";
import { BANK, PracticeExplorer, getFacets, getSummaries } from "@/src/features/practice";

export const metadata: Metadata = {
  title: `NEXUS | ${BANK.name} Interview Practice`,
  description:
    "325 SystemVerilog interview questions with hints and common mistakes: data types, OOP, randomization, assertions, race conditions and debugging.",
};

export default function SystemVerilogBankPage() {
  const questions = getSummaries();
  const facets = getFacets();

  return (
    <>
      <ToolsHero
        intent="accent"
        eyebrow="Practice · SystemVerilog"
        title={
          <>
            SystemVerilog
            <br />
            <em>interview bench</em>.
          </>
        }
        body="Work through a question, try it yourself, then open hints only if you need them. Tick it off when you've nailed it."
        stats={facets.difficulties.slice(0, 4).map((d) => ({
          value: String(questions.filter((q) => q.difficulty === d).length),
          label: d === "Interview Challenge" ? "Interview" : d,
        }))}
      />

      <ToolsContainer className="mt-14">
        {/* useSearchParams needs a Suspense boundary on a statically rendered page. */}
        <Suspense>
          <PracticeExplorer questions={questions} facets={facets} basePath={BANK.basePath} />
        </Suspense>
      </ToolsContainer>
    </>
  );
}
