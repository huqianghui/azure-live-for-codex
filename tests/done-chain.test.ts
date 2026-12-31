import { describe, expect, it } from "vitest";
import { chainDecide } from "../src/main/planner/checker";

describe("chainDecide: the done check's deciders in turn (2026-12-31)", () => {
  const c = { task: "t", claim: "done", actions: [], app: "A", window: "W", texts: [], image: "JPEG" };
  const step = (name: string, p: number | null) => ({ name, ask: async () => ({ p, ms: 1, ...(p === null ? { error: "HTTP 451" } : {}) }) });
  it("a sure first answer ends it; the next is not asked", async () => {
    const asked: string[] = [];
    expect(await chainDecide(c, [step("decision-text", 0.9), step("luna", 0.1)], (n) => asked.push(n))).toBe(0.9);
    expect(asked).toEqual(["decision-text"]);
    expect(await chainDecide(c, [step("decision-text", 0.2), step("luna", 0.9)])).toBe(0.2);
  });
  it("not sure, or no answer (a refusal, a time-out): the next one decides", async () => {
    expect(await chainDecide(c, [step("decision-text", 0.5), step("luna", 0.95)])).toBe(0.95);
    expect(await chainDecide(c, [step("decision-text", null), step("jev", null), step("luna", 0.05)])).toBe(0.05);
  });
  it("no one sure: the last answer (the planner model then decides); no answers: null", async () => {
    expect(await chainDecide(c, [step("decision-text", 0.5), step("luna", 0.6)])).toBe(0.6);
    expect(await chainDecide(c, [step("decision-text", 0.5), step("luna", null)])).toBe(0.5);
    expect(await chainDecide(c, [step("decision-text", null), step("luna", null)])).toBeNull();
  });
  it("a stand-in is asked only when nothing before it answered, not when it was unsure", async () => {
    const asked: string[] = [];
    const steps = (first: number | null) => [step("decision-text", first), { ...step("jev", 0.9), onlyIfNoAnswer: true }, step("luna", 0.95)];
    expect(await chainDecide(c, steps(null), (n) => asked.push(n))).toBe(0.9);
    expect(asked).toEqual(["decision-text", "jev"]);
    asked.length = 0;
    expect(await chainDecide(c, steps(0.5), (n) => asked.push(n))).toBe(0.95);
    expect(asked).toEqual(["decision-text", "luna"]);
  });
});
