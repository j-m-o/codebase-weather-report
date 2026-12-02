// Tests for calibration: did the weather come true, and the guarded retune loop. Run: node --test test/*.test.ts
// Codebase Weather Report, created by Jessica Mosley | LinkedIn: https://www.linkedin.com/in/jessmosley/ | GitHub: https://github.com/j-m-o/

import { strict as assert } from "node:assert";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { loadSources } from "../src/contract.ts";
import { RULES, RULES_VERSION, type Rules } from "../src/rules.ts";
import { buildReport } from "../src/report.ts";
import { page } from "../src/render.ts";
import {
  CalibrationError, grade, judge, logRun, promote, readLedger, scorecard, suggest, trackRecords, trainView, verdict, verifyLedger,
  type Counts, type History, type OutcomeEvent,
} from "../src/calibrate.ts";
import { onAir, recalibrationPage, verificationPage } from "../src/calibrate-render.ts";
import { main } from "../src/cli.ts";
import type { Sources } from "../src/types.ts";

const ROOT = join(import.meta.dirname, "..");
const CAL = join(ROOT, "skills", "codebase-weather", "assets", "calibration-demo");
const DEMO = join(ROOT, "skills", "codebase-weather", "assets", "demo");
const json = (f: string) => JSON.parse(readFileSync(join(CAL, f), "utf8"));
const history = (): History => ({ sources: loadSources(CAL).sources, outcomes: json("outcomes.json") });
const tmp = () => mkdtempSync(join(tmpdir(), "calib-"));
const base = () => ({ version: RULES_VERSION, rules: { ...RULES } });

/** One region, eight weeks of coverage, for checking the grading rules by hand. */
const W8 = Array.from({ length: 8 }, (_, k) => new Date(Date.parse("2026-01-05T00:00:00Z") + 7 * k * 86_400_000).toISOString().slice(0, 10));
function fogOnly(coverage: number[]): Sources {
  return { manifest: { weeks: W8 }, regions: { regions: [{ id: "r", paths: ["r"] }] }, coverage: { weeks: W8, regions: { r: coverage } } };
}
const ev = (id: string, at: string, conditions: OutcomeEvent["conditions"] = ["fog"]): OutcomeEvent => ({ id, region: "r", at, conditions, ref: "x" });
const fogRows = (cov: number[], events: OutcomeEvent[], gradedAt = "2026-04-30T00:00:00Z") =>
  grade("fog", fogOnly(cov), ["r"], W8, events, RULES, Date.parse(gradedAt));

describe("grading a warning", () => {
  it("counts a warning as come true when its trouble arrives within the window", () => {
    const { rows } = fogRows([0.4, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8], [ev("E1", "2026-01-20T00:00:00Z")]);
    assert.equal(rows[0]!.outcome, "hit");
  });
  it("counts a warning with no trouble as a false alarm once its window is over", () => {
    const { rows } = fogRows([0.4, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8], []);
    assert.equal(rows[0]!.outcome, "false_alarm");
  });
  it("charges fog for an escaped bug it did not warn about, on the week on watch", () => {
    const { rows, status } = fogRows([0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8], [ev("E1", "2026-01-14T00:00:00Z")]);
    assert.equal(rows[1]!.outcome, "miss");
    assert.equal(status.E1, "missed");
  });
  it("never charges heat for an incident it did not see: a quiet heat gauge is not a miss", () => {
    const s: Sources = { manifest: { weeks: W8 }, regions: { regions: [{ id: "r", paths: ["r"] }] },
      churn: { weeks: W8, regions: { r: { weekly: [5, 5, 5, 5, 5, 5, 5, 5], last_commit_at: "2026-02-20T00:00:00Z" } } } };
    const { rows, status } = grade("heat", s, ["r"], W8, [ev("E1", "2026-01-21T00:00:00Z", ["heat"])], RULES, Date.parse("2026-04-30T00:00:00Z"));
    assert.equal(status.E1, "unwarned");
    assert.ok(!rows.some((r) => r.outcome === "miss"));
  });
  it("leaves weeks still inside their window pending", () => {
    const { rows } = fogRows([0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.4], [], "2026-03-01T00:00:00Z");
    assert.equal(rows[7]!.outcome, "pending");
  });
  it("has no reading, rather than a guess, when a source is missing", () => {
    const { rows } = grade("snow", fogOnly([0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8]), ["r"], W8, [], RULES, Date.parse("2026-04-30T00:00:00Z"));
    assert.ok(rows.every((r) => r.outcome === "no_reading"));
  });
  it("gives the verdicts in order: learning, too quiet, too noisy, trusted", () => {
    const c = (o: Partial<Counts>): Counts => {
      const x = { hit: 0, false_alarm: 0, miss: 0, unwarned: 0, calm: 20, no_reading: 0, pending: 0, correct: 0, wrong: 0, ...o };
      return { ...x, correct: x.hit + x.calm, wrong: x.false_alarm + x.miss };
    };
    assert.equal(verdict("fog", c({ hit: 5 }), 4), "learning");
    assert.equal(verdict("fog", c({ hit: 4, miss: 2 }), 20), "quiet");
    assert.equal(verdict("heat", c({ hit: 4, miss: 2 }), 20), "trusted");
    assert.equal(verdict("heat", c({ hit: 2, false_alarm: 3 }), 20), "noisy");
    assert.equal(verdict("snow", c({ hit: 3, false_alarm: 1 }), 20), "trusted");
  });
});

describe("the calibration demo", () => {
  const card = scorecard(history());
  const by = Object.fromEntries(card.conditions.map((c) => [c.condition, c]));
  it("replays 26 weeks and ends on the weekly demo's four", () => {
    assert.equal(card.weeks.length, 26);
    const weekly = loadSources(DEMO).sources;
    assert.deepEqual(card.weeks.slice(-4), weekly.manifest!.weeks);
    const churn = loadSources(CAL).sources.churn!;
    for (const id of Object.keys(weekly.churn!.regions)) assert.deepEqual(churn.regions[id]!.weekly.slice(-4), weekly.churn!.regions[id]!.weekly);
  });
  it("gives each condition its verdict", () => {
    assert.deepEqual(Object.fromEntries(card.conditions.map((c) => [c.condition, c.verdict])),
      { heat: "noisy", fog: "quiet", snow: "trusted", wind: "learning" });
    assert.equal(by.fog!.guardian, true);
    assert.equal(by.heat!.counts.miss, 0);
  });
  it("hides the four most recent settled weeks from the proposer", () => {
    assert.deepEqual(card.holdout, ["2026-09-14", "2026-09-21", "2026-09-28", "2026-10-05"]);
    const view = trainView(history());
    for (const c of view.conditions) for (const w of c.weeks) assert.ok(!card.holdout.includes(w.week), `${c.condition} shows ${w.week}`);
  });
  it("writes track records for the weekly report, and leaves out conditions still learning", () => {
    const t = trackRecords(card);
    assert.deepEqual(t.checkout?.heat, { hit: 2, warned: 3 });
    assert.ok(!Object.values(t).some((r) => r.wind));
    const report = buildReport(loadSources(DEMO).sources, {}, undefined, { track: t });
    const checkout = report.regions.find((r) => r.id === "checkout")!;
    assert.deepEqual(checkout.track?.heat, { hit: 2, warned: 3 });
    assert.match(page(report), /Heat warnings here came true 2 of 3 times\./);
  });
  it("gives Clyde a line to read on air", () => {
    assert.equal(onAir(card)?.line, "A heat warning for Checkout. Heat warnings here have come true two times in three.");
  });
  it("refuses outcomes without a source reference", () => {
    const h = history();
    h.outcomes = { events: [{ id: "x", region: "cart", at: "2026-06-01T00:00:00Z", conditions: ["fog"], ref: "" }] };
    assert.throws(() => scorecard(h), CalibrationError);
  });
});

describe("judging proposals", () => {
  const run = judge(json("proposals.json"), history());
  const r = (id: number) => run.results.find((x) => x.id === id)!;
  it("passes the heat change: fewer false alarms, nothing that came true lost", () => {
    assert.equal(r(1).decision, "passed");
    assert.ok(r(1).after!.train.false_alarm < r(1).before!.train.false_alarm);
    assert.equal(r(1).after!.train.hit, r(1).before!.train.hit);
  });
  it("refuses to make the guardian blind, and names the bug it would have missed", () => {
    assert.equal(r(2).decision, "rejected");
    assert.equal(r(2).failed[0]!.guard, "guardian");
    assert.match(r(2).failed[0]!.detail, /escaped refund bug .* in payments on August 21/);
  });
  it("catches the snow change on the hidden weeks alone", () => {
    assert.deepEqual(r(3).failed.map((f) => f.guard), ["holdout"]);
  });
  it("passes the fog change that catches more escaped bugs", () => {
    assert.equal(r(4).decision, "passed");
    assert.ok(r(4).after!.all.miss < r(4).before!.all.miss);
  });
  it("waits for a human", () => assert.equal(run.status, "AWAITING_HUMAN_PROMOTION"));
  it("refuses stale, invalid and unexplained proposals, and caps the budget", () => {
    const one = (p: object) => judge({ proposals: [p as never] }, history()).results[0]!;
    assert.equal(one({ rule: "fogBelow", from: 0.6, to: 0.5, why: "x" }).failed[0]!.guard, "invalid");
    assert.equal(one({ rule: "stormAt", from: 1, to: 2, why: "x" }).failed[0]!.guard, "invalid");
    assert.equal(one({ rule: "fogBelow", from: 0.5, to: 1.5, why: "x" }).failed[0]!.guard, "invalid");
    assert.equal(one({ rule: "windAt", from: 3, to: 4, why: "  " }).failed[0]!.guard, "invalid");
    const many = judge({ proposals: Array.from({ length: 7 }, () => ({ rule: "heatRatio", from: 2, to: 2.5, why: "x" })) }, history());
    assert.deepEqual(many.results.slice(5).map((x) => x.failed[0]!.guard), ["budget", "budget"]);
  });
  it("lets the plain proposer be fooled only where the holdout catches it", () => {
    const s = suggest(history());
    assert.ok(s.proposals.length > 0);
    for (const p of s.proposals) assert.notEqual(p.rule, "windAt");
  });
});

describe("the ledger and promotion", () => {
  const setup = () => {
    const dir = tmp(), ledger = join(dir, "ledger.jsonl"), h = history();
    logRun(ledger, judge(json("proposals.json"), h), scorecard(h));
    return { dir, ledger };
  };
  it("verifies, and notices an edit", () => {
    const { ledger } = setup();
    assert.deepEqual(verifyLedger(ledger), []);
    writeFileSync(ledger, readFileSync(ledger, "utf8").replace('"to":2.5', '"to":3'));
    assert.ok(verifyLedger(ledger).length);
  });
  it("promotes passed proposals into a new rules version, with who approved it", () => {
    const { ledger } = setup();
    const next = promote(ledger, [1, 4], "Quality lead", base(), "2026-12-02T00:00:00Z");
    assert.equal(next.version, "1.1");
    assert.equal(next.rules.heatRatio, 2.5);
    assert.equal(next.rules.fogBelow, 0.55);
    assert.equal(RULES.heatRatio, 2);
    const last = readLedger(ledger).at(-1)!;
    assert.equal(last.kind, "promotion");
    assert.equal(last.by, "Quality lead");
    assert.deepEqual(verifyLedger(ledger), []);
  });
  it("refuses rejected proposals, a missing approver and a tampered ledger", () => {
    const { ledger } = setup();
    assert.throws(() => promote(ledger, [2], "Quality lead", base(), "x"), /rejected/);
    assert.throws(() => promote(ledger, [1], " ", base(), "x"), /who approved/);
    assert.throws(() => promote(ledger, [1, 1], "Quality lead", base(), "x"), /Two proposals/);
    writeFileSync(ledger, readFileSync(ledger, "utf8").replace("passed", "PASSED"));
    assert.throws(() => promote(ledger, [1], "Quality lead", base(), "x"), /does not verify/);
  });
  it("reads the weekly report with promoted rules", () => {
    const { dir, ledger } = setup();
    const next = promote(ledger, [1], "Quality lead", base(), "2026-12-02T00:00:00Z");
    const report = buildReport(loadSources(DEMO).sources, {}, undefined, { rules: next });
    assert.equal(report.rulesVersion, "1.1");
    const rules = join(dir, "rules.json");
    writeFileSync(rules, JSON.stringify(next));
    assert.equal(main(["forecast", "--data", DEMO, "--rules", rules, "--out", join(dir, "w")]), 0);
    assert.equal(JSON.parse(readFileSync(join(dir, "w", "report.json"), "utf8")).rulesVersion, "1.1");
  });
});

describe("the pages and the command line", () => {
  it("runs the calibration demo end to end and writes both pages", () => {
    const out = tmp();
    assert.equal(main(["calibrate-demo", "--out", out]), 0);
    for (const f of ["verification.html", "recalibration.html", "calibration.json", "track.json", "recalibration.md", "ledger.jsonl"]) {
      const text = readFileSync(join(out, f), "utf8");
      assert.ok(text.length > 0, f);
      assert.ok(!text.includes(String.fromCharCode(0x2014)), `${f} has an em dash`);
    }
    assert.equal(main(["verify", "--ledger", join(out, "ledger.jsonl")]), 0);
    const html = readFileSync(join(out, "recalibration.html"), "utf8");
    assert.match(html, /REJECTED BY THE RULES/);
    assert.match(html, /cli\.js promote --ledger ledger\.jsonl --ids 1,4/);
    assert.ok(!/<script/.test(verificationPage(scorecard(history()))));
  });
  it("refuses to promote over the current rules file", () => {
    const dir = tmp(), rules = join(dir, "rules.json");
    writeFileSync(rules, JSON.stringify(base()));
    assert.equal(main(["promote", "--ledger", join(dir, "l.jsonl"), "--ids", "1", "--by", "x", "--rules", rules, "--out", rules]), 2);
  });
  it("draws a recalibration page with every proposal", () => {
    const h = history(), run = judge(json("proposals.json"), h);
    const html = recalibrationPage(run, scorecard(h), []);
    assert.equal((html.match(/Proposal \d &middot;/g) ?? []).length, 4);
  });
  it("keeps rules a plain record of numbers", () => {
    const r: Rules = { ...RULES };
    for (const v of Object.values(r)) assert.equal(typeof v, "number");
  });
});
