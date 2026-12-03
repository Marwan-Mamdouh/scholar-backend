import { describe, expect, it } from "vitest";
import upstream from "../../../vendor/silicondv/practice/data/problems.json";
import { SILICONDV_CREDIT, fromSiliconDV, sdvNumericId, type SdvData } from "./silicondv.adapter";

const base = {
  tracks: [{ id: "sva", title: "SVA and Assertions" }],
  problems: [
    {
      id: "sva-b1",
      track: "sva",
      level: "beginner",
      num: "1.1",
      title: "One hot check",
      statement: " Write it. ",
      starter: "module m; endmodule",
      solution: "assert property (p);",
      solution_kind: "code",
      details: "Why it works.",
      example: "cycle 3 -> OK",
      constraints: ["On posedge clk."],
      hints: ["Use $onehot."],
      takeaway: "One line lesson.",
    },
  ],
} satisfies SdvData;

describe("sdvNumericId", () => {
  it("packs track and position into a stable number", () => {
    expect(sdvNumericId("1.1")).toBe(101);
    expect(sdvNumericId("2.13")).toBe(213);
  });
  it("rejects anything else", () => {
    expect(sdvNumericId("1")).toBeNull();
    expect(sdvNumericId("a.b")).toBeNull();
    expect(sdvNumericId("1.100")).toBeNull();
  });
});

describe("fromSiliconDV", () => {
  it("maps a code problem, keeping the solution as code and crediting the author", () => {
    const [q] = fromSiliconDV(base);
    expect(q).toMatchObject({
      id: 101,
      section: "SVA and Assertions",
      sectionSlug: "sva",
      subtopic: "Beginner",
      type: "Coding",
      difficulty: "Easy",
      code: "module m; endmodule",
      problem: "Write it.",
      solutionCode: "assert property (p);",
      solution: "Why it works.\n\nExample:\ncycle 3 -> OK",
      notes: "One line lesson.",
      credit: SILICONDV_CREDIT,
    });
  });

  it("puts a prose solution ahead of its explanation", () => {
    const [q] = fromSiliconDV({
      ...base,
      problems: [{ ...base.problems[0], solution_kind: "keypoints", solution: "Key points: 1. A" }],
    });
    expect(q.solutionCode).toBeNull();
    expect(q.type).toBe("Design");
    expect(q.solution).toMatch(/^Key points: 1\. A\n\nWhy it works\./);
  });

  it("skips problems with unusable or duplicate numbers", () => {
    const qs = fromSiliconDV({
      ...base,
      problems: [base.problems[0], { ...base.problems[0], id: "dup" }, { ...base.problems[0], num: "x" }],
    });
    expect(qs).toHaveLength(1);
  });

  it("converts every upstream problem with a unique id", () => {
    const data = upstream as SdvData;
    const qs = fromSiliconDV(data);
    expect(qs).toHaveLength(data.problems.length);
    expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length);
    expect(qs.every((q) => q.difficulty && q.problem && q.credit)).toBe(true);
  });
});
