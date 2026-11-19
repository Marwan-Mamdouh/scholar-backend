import type { Metadata } from "next";
import { Cpu } from "lucide-react";
import Card from "@/src/components/ui/Card/Card";
import { SectionHeading, ToolsContainer, ToolsHero } from "@/src/features/tools";
import { BANK, getFacets, getQuestions } from "@/src/features/practice";

export const metadata: Metadata = {
  title: "NEXUS | Practice",
  description:
    "Free interview-style practice banks for hardware engineers: predict the output, find the bug, write the code.",
};

export default function PracticeHubPage() {
  const questions = getQuestions();
  const { sections } = getFacets();
  const withCode = questions.filter((q) => q.code?.trim()).length;

  return (
    <>
      <ToolsHero
        eyebrow="NEXUS Practice"
        title={
          <>
            Sharpen your skills with
            <br />
            <em>real interview questions</em>.
          </>
        }
        body="Free, open question banks written the way interviewers actually ask: predict the output, find the bug, explain the compiler error, design the checker. Hints unlock one at a time and your progress stays in your browser."
        stats={[
          { value: String(questions.length), label: "Questions" },
          { value: String(sections.length), label: "Sections" },
          { value: String(withCode), label: "Code samples" },
          { value: "$0", label: "Forever free" },
        ]}
      />

      <ToolsContainer>
        <section className="mt-18 flex flex-col gap-8">
          <SectionHeading
            label="Question banks"
            title="Pick a bank"
            subtitle="Start with SystemVerilog. More banks (UVM, digital design, STA) can be added the same way."
          />
          <div className="grid gap-5 lg:grid-cols-2">
            <Card
              href={BANK.basePath}
              intent="accent"
              variant="outlined"
              icon={<Cpu className="h-11 w-11" />}
              title={`${BANK.name} Interview Bench`}
              description={`${questions.length} questions in ${sections.length} sections, from 2-state vs 4-state types to OOP, randomization, assertions and debugging challenges.`}
              callToAction="Start practising"
              className="h-full border!"
            />
          </div>
        </section>
      </ToolsContainer>
    </>
  );
}
