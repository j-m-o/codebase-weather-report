// Tests for the Codebase Weather Report. Run: node --test test/
// Codebase Weather Report, created by Jessica Mosley | LinkedIn: https://www.linkedin.com/in/jessmosley/ | GitHub: https://github.com/j-m-o/

import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { check, loadSources } from "../src/contract.ts";
import { buildReport, regionsForPaths } from "../src/report.ts";
import { RULES, conditionsFor, trend } from "../src/rules.ts";
import { MARKER, markdown, page } from "../src/render.ts";
import { collectChurn, regionsFromFolders, weeksEnding } from "../src/collect.ts";
import { isFork, run } from "../src/action.ts";
import { main } from "../src/cli.ts";
import type { Sources } from "../src/types.ts";

const DEMO = join(import.meta.dirname, "..", "skills", "codebase-weather", "assets", "demo");
const demo = () => loadSources(DEMO);
const weeks = ["2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09"];
const tmp = () => mkdtempSync(join(tmpdir(), "weather-"));

/** One region with exactly the evidence a test wants. */
function one(extra: Partial<Sources>): Sources {
  return { manifest: { weeks, as_of: "2026-11-13T22:00:00Z" }, regions: { regions: [{ id: "r", paths: ["r"] }] }, ...extra };
}
const latest = (s: Sources) => conditionsFor("r", 3, weeks, s, true, Date.parse("2026-11-13T22:00:00Z")).map((f) => f.condition);

describe("the data contract", () => {
  it("accepts the demo", () => {
    const { problems } = demo();
    assert.deepEqual(problems, {});
  });
  it("catches bad records", () => {
    assert.ok(check("regions", { regions: [] }).length);
    assert.ok(check("churn", { weeks, regions: { a: { weekly: [1, 2], last_commit_at: null } } }).length);
    assert.ok(check("coverage", { weeks, regions: { a: [0.5, 0.5, 0.5, 1.5] } }).length);
    assert.ok(check("incidents", { incidents: [{ id: "X", region: "a", opened_at: "yesterday" }] }).length);
    assert.ok(check("dependencies", { regions: { a: { outdated: "lots" } } }).length);
  });
  it("sets a bad file aside", () => {
    const dir = tmp();
    for (const f of readdirSync(DEMO)) writeFileSync(join(dir, f), readFileSync(join(DEMO, f)));
    writeFileSync(join(dir, "coverage.json"), "{ nope");
    const { sources, problems } = loadSources(dir);
    assert.ok(problems.coverage);
    assert.equal(sources.coverage, undefined);
    rmSync(dir, { recursive: true });
  });
});

describe("the rules", () => {
  it("storm for an incident open during the week", () => {
    assert.deepEqual(latest(one({ incidents: { incidents: [{ id: "I", region: "r", opened_at: "2026-11-10T00:00:00Z" }] } })), ["storm"]);
  });
  it("an incident resolved before the week does not count", () => {
    assert.deepEqual(latest(one({ incidents: { incidents: [{ id: "I", region: "r", opened_at: "2026-10-01T00:00:00Z", resolved_at: "2026-10-02T00:00:00Z" }] } })), []);
  });
  it("rain for failing tests and partly cloudy for flaky ones", () => {
    assert.deepEqual(latest(one({ tests: { weeks, regions: { r: { test_files: 4, failing: [0, 0, 0, 2], flaky: [0, 0, 0, 1] } } } })), ["rain", "partly"]);
  });
  it("heat needs both the floor and the multiple", () => {
    const churn = (w: number[]) => one({ churn: { weeks, regions: { r: { weekly: w, last_commit_at: "2026-11-12T00:00:00Z" } } } });
    assert.deepEqual(latest(churn([10, 10, 10, 30])), ["heat"]);
    assert.deepEqual(latest(churn([10, 10, 10, 14])), []);
    assert.deepEqual(latest(churn([20, 20, 20, 30])), []);
  });
  it("fog below the coverage line", () => {
    assert.deepEqual(latest(one({ coverage: { weeks, regions: { r: [0.6, 0.6, 0.6, RULES.fogBelow - 0.01] } } })), ["fog"]);
    assert.deepEqual(latest(one({ coverage: { weeks, regions: { r: [0.6, 0.6, 0.6, RULES.fogBelow] } } })), []);
  });
  it("snow after 90 quiet days, counted to the report date", () => {
    const s = one({ churn: { weeks, regions: { r: { weekly: [0, 0, 0, 0], last_commit_at: "2026-07-12T10:00:00Z" } } } });
    const f = conditionsFor("r", 3, weeks, s, true, Date.parse("2026-11-13T22:00:00Z"));
    assert.equal(f[0]!.condition, "snow");
    assert.equal(f[0]!.reason, "no commits in 124 days");
  });
  it("wind only in the latest week, because dependencies are a snapshot", () => {
    const s = one({ dependencies: { regions: { r: { outdated: 3 } } } });
    assert.deepEqual(latest(s), ["wind"]);
    assert.deepEqual(conditionsFor("r", 2, weeks, s, false).map((f) => f.condition), []);
  });
  it("a missing source cannot fire", () => {
    assert.deepEqual(latest(one({})), []);
  });
  it("worst condition first", () => {
    const s = one({
      incidents: { incidents: [{ id: "I", region: "r", opened_at: "2026-11-10T00:00:00Z" }] },
      coverage: { weeks, regions: { r: [0.3, 0.3, 0.3, 0.3] } },
      tests: { weeks, regions: { r: { test_files: 4, failing: [0, 0, 0, 1], flaky: [0, 0, 0, 1] } } },
    });
    assert.deepEqual(latest(s), ["storm", "rain", "fog", "partly"]);
  });
  it("trends count from the first week that moved", () => {
    assert.deepEqual(trend([0, 0, 0, 5]), { direction: "worsening", weeks: 1 });
    assert.deepEqual(trend([1, 6, 7, 7]), { direction: "worsening", weeks: 3 });
    assert.deepEqual(trend([7, 7, 1, 0]), { direction: "improving", weeks: 2 });
    assert.deepEqual(trend([3, 3, 3, 3]), { direction: "steady", weeks: 0 });
  });
});

describe("the report", () => {
  const { sources, problems } = demo();
  const report = buildReport(sources, problems);
  const by = Object.fromEntries(report.regions.map((r) => [r.id, r]));

  it("matches the approved mockup", () => {
    const want: Record<string, string> = {
      search: "sunny", catalog: "partly", cart: "partly", notifications: "sunny", checkout: "storm", payments: "fog",
      accounts: "rain", inventory: "sunny", recommend: "heat", "api-gateway": "wind", shipping: "rain", admin: "snow",
    };
    assert.deepEqual(Object.fromEntries(report.regions.map((r) => [r.id, r.condition])), want);
    assert.equal(report.featured, "checkout");
    assert.deepEqual(report.counts, { warnings: 4, advisories: 3, fair: 5 });
    assert.deepEqual(report.missing, []);
  });
  it("states the evidence in the headline", () => {
    assert.equal(by.checkout!.headline, "Thunderstorms. INC-07 is open, and 3 tests are failing this week.");
    assert.equal(by.recommend!.headline, "Heat wave. 69 commits this week, against a usual 11.");
    assert.equal(by.admin!.headline, "Snow. No commits in 124 days.");
    assert.equal(by.checkout!.readings.temperature, 92);
    assert.equal(by.checkout!.trend.text, "Worsening for 3 weeks.");
    assert.equal(by["api-gateway"]!.trend.direction, "steady");
  });
  it("says no reading instead of guessing", () => {
    const { coverage, ...rest } = sources;
    void coverage;
    const r = buildReport(rest);
    const pay = r.regions.find((x) => x.id === "payments")!;
    assert.equal(pay.condition, "sunny");
    assert.equal(pay.readings.visibility, null);
    assert.ok(pay.noReading.includes("coverage"));
    assert.deepEqual(r.missing, ["coverage"]);
  });
  it("sets aside a weekly source on a different calendar", () => {
    const r = buildReport({ ...sources, tests: { ...sources.tests!, weeks: ["2026-01-05", "2026-01-12", "2026-01-19", "2026-01-26"] } });
    assert.ok(r.problems.tests);
    assert.ok(r.missing.includes("tests"));
  });
  it("needs regions", () => {
    assert.throws(() => buildReport({ churn: sources.churn }), /regions.json is required/);
  });
  it("maps changed paths to regions by the longest prefix", () => {
    const r = buildReport({ ...sources, regions: { regions: [...sources.regions!.regions, { id: "checkout-ui", paths: ["services/checkout/ui"] }] } });
    assert.deepEqual(regionsForPaths(r, ["services/checkout/ui/Button.tsx", "README.md"]).map((x) => x.id), ["checkout-ui"]);
    assert.deepEqual(regionsForPaths(r, ["services/checkout/pay.ts", "services/search/a.ts"]).map((x) => x.id), ["search", "checkout"]);
  });
  it("is deterministic", () => {
    assert.equal(page(report), page(buildReport(demo().sources)));
  });
});

describe("the page and the comment", () => {
  const report = buildReport(demo().sources);
  it("renders an offline page with every region", () => {
    const html = page(report);
    assert.equal((html.match(/class="hex"/g) ?? []).length, 12);
    assert.equal((html.match(/class="panel( default)?"/g) ?? []).length, 12);
    assert.doesNotMatch(html, /(src|href)="https?:\/\//);
    assert.ok(html.includes("STORM WARNING") || html.includes("Storm warning"));
    assert.ok(!html.includes(String.fromCharCode(0x2014)));
  });
  it("writes a PR comment, worst region first", () => {
    const md = markdown(report, regionsForPaths(report, ["services/search/a.ts", "services/checkout/b.ts"]));
    assert.ok(md.startsWith(MARKER));
    assert.match(md, /flies into \*\*thunderstorms over `checkout`\*\*/);
    assert.ok(md.indexOf("`checkout`", md.indexOf("| Region")) < md.indexOf("`search`", md.indexOf("| Region")));
  });
  it("is calm about a change outside the map", () => {
    assert.match(markdown(report, []), /does not touch any region/);
  });
});

describe("the git collector", () => {
  it("counts commits per region per week from real history, without authors", () => {
    const repo = tmp();
    const g = (args: string[], date?: string) => execFileSync("git", ["-C", repo, ...args], {
      env: { ...process.env, GIT_AUTHOR_NAME: "Somebody Secret", GIT_AUTHOR_EMAIL: "s@example.com", GIT_COMMITTER_NAME: "Somebody Secret",
        GIT_COMMITTER_EMAIL: "s@example.com", ...(date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}) },
    });
    g(["init", "-q", "-b", "main"]);
    const commit = (file: string, date: string) => {
      mkdirSync(join(repo, file, ".."), { recursive: true });
      writeFileSync(join(repo, file), date);
      g(["add", "-A"]);
      g(["commit", "-q", "-m", `touch ${file}`], date);
    };
    commit("services/old/a.txt", "2026-06-01T12:00:00Z");
    commit("services/hot/a.txt", "2026-10-20T12:00:00Z");
    commit("services/hot/b.txt", "2026-11-10T12:00:00Z");
    commit("services/hot/c.txt", "2026-11-11T12:00:00Z");
    const regions = regionsFromFolders(repo, "services");
    assert.deepEqual(regions.regions.map((r) => r.id), ["hot", "old"]);
    const churn = collectChurn(repo, regions, new Date("2026-11-13T22:00:00Z"));
    assert.deepEqual(churn.weeks, weeks);
    assert.deepEqual(churn.regions.hot!.weekly, [1, 0, 0, 2]);
    assert.deepEqual(churn.regions.old!.weekly, [0, 0, 0, 0]);
    assert.equal(churn.regions.old!.last_commit_at, "2026-06-01T12:00:00.000Z");
    assert.ok(!JSON.stringify(churn).includes("Somebody"));
    rmSync(repo, { recursive: true });
  });
  it("weeks start on Mondays", () => {
    assert.deepEqual(weeksEnding(new Date("2026-11-15T23:00:00Z"), 2), ["2026-11-02", "2026-11-09"]);
  });
});

describe("the GitHub Action", () => {
  const event = (fork: boolean) => ({ pull_request: { number: 7, head: { repo: { full_name: fork ? "someone/fork" : "j-m-o/app" } }, base: { repo: { full_name: "j-m-o/app" } } } });
  function harness(existing: { id: number; body: string; user: { type: string } }[] = []) {
    const calls: { method: string; url: string; body?: string }[] = [];
    const f = (async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      calls.push({ method, url, body: init.body as string | undefined });
      const json = url.includes("/files") ? [{ filename: "services/checkout/pay.ts" }] : url.includes("/comments?") ? existing : {};
      return new Response(JSON.stringify(json), { status: 200 });
    }) as typeof fetch;
    return { calls, f };
  }
  function env(fork: boolean) {
    const dir = tmp();
    writeFileSync(join(dir, "event.json"), JSON.stringify(event(fork)));
    return { dir, env: { "INPUT_DATA-DIR": DEMO, "INPUT_OUT-DIR": join(dir, "out"), "INPUT_GITHUB-TOKEN": "t", GITHUB_REPOSITORY: "j-m-o/app",
      GITHUB_EVENT_PATH: join(dir, "event.json"), GITHUB_STEP_SUMMARY: join(dir, "summary.md") } };
  }
  it("creates one comment, then updates it in place", async () => {
    const a = env(false);
    const first = harness();
    assert.equal(await run(a.env, first.f), "created");
    const post = first.calls.find((c) => c.method === "POST")!;
    assert.match(JSON.parse(post.body!).body, /thunderstorms over `checkout`/);
    const second = harness([{ id: 99, body: `${MARKER}\nold`, user: { type: "Bot" } }]);
    assert.equal(await run(a.env, second.f), "updated");
    assert.ok(second.calls.some((c) => c.method === "PATCH" && c.url.endsWith("/issues/comments/99")));
    assert.ok(!second.calls.some((c) => c.method === "POST"));
    rmSync(a.dir, { recursive: true });
  });
  it("never edits a person's comment that quotes the marker", async () => {
    const a = env(false);
    const h = harness([{ id: 5, body: `${MARKER} quoted by a human`, user: { type: "User" } }]);
    assert.equal(await run(a.env, h.f), "created");
    rmSync(a.dir, { recursive: true });
  });
  it("sends fork pull requests to the job summary", async () => {
    const a = env(true);
    const h = harness();
    assert.equal(await run(a.env, h.f), "fork-summary");
    assert.ok(!h.calls.some((c) => c.method !== "GET"));
    assert.match(readFileSync(a.env.GITHUB_STEP_SUMMARY, "utf8"), /thunderstorms/);
    assert.ok(isFork(event(true)) && !isFork(event(false)));
    rmSync(a.dir, { recursive: true });
  });
});

describe("the command line", () => {
  it("runs the demo and checks data", () => {
    const out = tmp();
    const write = process.stdout.write;
    process.stdout.write = (() => true) as typeof process.stdout.write;
    try {
      assert.equal(main(["demo", "--out", out]), 0);
      assert.equal(main(["check", "--data", DEMO]), 0);
    } finally {
      process.stdout.write = write;
    }
    assert.ok(readFileSync(join(out, "weather.html"), "utf8").includes("checkout"));
    rmSync(out, { recursive: true });
  });
});

describe("hygiene", () => {
  const src = join(import.meta.dirname, "..", "src");
  it("only the Action touches the network", () => {
    for (const f of readdirSync(src)) {
      if (f === "action.ts") continue;
      assert.doesNotMatch(readFileSync(join(src, f), "utf8"), /\bfetch\(|node:https?|node:net\b/, f);
    }
  });
  it("no people in the demo", () => {
    const text = readdirSync(DEMO).map((f) => readFileSync(join(DEMO, f), "utf8")).join("").toLowerCase();
    for (const w of ["author", "assignee", "email", "owner"]) assert.ok(!text.includes(w), w);
  });
});
