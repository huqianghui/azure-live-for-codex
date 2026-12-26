// Parity with freefall's own recorded line cases (a seeded sample: third_party/freefall-e2e/fixtures).
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LineParser, parseCombo, parseLine, type Elements } from "../src/main/planner/lines";

const fx = JSON.parse(readFileSync(path.join(__dirname, "../third_party/freefall-e2e/fixtures/lines_cases.sample.json"), "utf8"));

type Case = { l: string; w: number | null; h: number | null; i: number; e: number | null; o: any };
const norm = (o: any) => {
  if (o === null) return null;
  if (o.rejected) return { rejected: true };
  const args = { ...o.args };
  if ("element" in args) args.element = "<el>";
  if ("table" in args) args.table = "<table>";
  return { verb: o.verb, args };
};

describe("planner lines: parity with freefall", () => {
  it("verb and arguments match freefall's recorded output", () => {
    const mismatches: string[] = [];
    for (const c of fx.lines as Case[]) {
      const t = c.e === null ? null : fx.tables[String(c.e)];
      const elements: Elements | null = t ? { table: t.table, items: Object.fromEntries(Object.entries(t.items).map(([k, v]) => [Number(k), v as any])) } : null;
      const got = norm(parseLine(c.l, c.w, c.h, c.i, elements));
      const want = norm(c.o);
      if (JSON.stringify(got) !== JSON.stringify(want)) mismatches.push(`${JSON.stringify(c.l)} → got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
    }
    expect((fx.lines as Case[]).length).toBe(6000);
    expect(mismatches.slice(0, 15)).toEqual([]);
    expect(mismatches.length).toBe(0);
  });

  it("streams: a command comes out as soon as its line ends", () => {
    const p = new LineParser({ width: 1280, height: 800, elements: { table: "t1", items: { 3: { role: "AXButton", title: "New Note" } } } });
    expect(p.feed('press #3\ntype "Gift')).toMatchObject([{ verb: "el_press", args: { el: 3 } }]);
    expect(p.feed(' ideas"\npress cmd+s')).toMatchObject([{ verb: "type", args: { text: "Gift ideas" } }]);
    expect(p.flush()).toMatchObject([{ verb: "press", args: { keys: ["cmd", "s"] } }]);
  });

  it("keys and combos", () => {
    expect(parseCombo("cmd+shift+t")).toEqual(["cmd", "shift", "t"]);
    expect(parseCombo("cmd++")).toEqual(["cmd", "+"]);
    expect(parseCombo("+")).toBeNull();
    expect(parseCombo("Ctrl+Enter")).toEqual(["control", "return"]);
  });
});
