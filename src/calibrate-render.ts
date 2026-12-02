// Renders calibration: "Did the weather come true?" and "Recalibrating the forecast", as offline
// HTML, markdown and console text.
// Codebase Weather Report, created by Jessica Mosley | LinkedIn: https://www.linkedin.com/in/jessmosley/ | GitHub: https://github.com/j-m-o/

import { C, TILE, iconSvg } from "./icons.ts";
import { CONDITION_NAME } from "./types.ts";
import { bump, settingText, type ConditionCard, type Entry, type Graded, type Result, type Run, type Scorecard } from "./calibrate.ts";
import type { Rules } from "./rules.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const date = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const MINT = C.mint, CORAL = C.coral, GOLD = C.gold;
const GOOD = "#1E7A5C", BAD = "#B4442A";

const VERDICT = {
  trusted: { label: "TRUSTED", bg: MINT, means: "Its warnings usually come true." },
  noisy: { label: "TOO NOISY", bg: GOLD, means: "Fewer than half of its warnings came true." },
  quiet: { label: "TOO QUIET", bg: CORAL, means: "Too many escaped bugs came out of clear skies." },
  learning: { label: "STILL LEARNING", bg: "#fff", means: "Not enough weeks recorded to judge yet." },
} as const;

const RULE_WORDS: Record<keyof Rules, string> = {
  heatMin: "the heat floor", heatRatio: "the surge line", fogBelow: "the fog line", freezeDays: "the freeze line", windAt: "the wind line",
};
function value(rule: string, v: number): string {
  if (rule === "fogBelow") return `${Math.round(v * 100)}% coverage`;
  if (rule === "heatRatio") return `${v}x a usual week`;
  if (rule === "heatMin") return `${v} commits`;
  if (rule === "freezeDays") return `${v} frozen days`;
  return `${v} outdated dependencies`;
}
/** "from 2x to 2.5x a usual week": the unit once, at the end. */
function span(rule: string, a: number, b: number): string {
  if (rule === "fogBelow") return `${Math.round(a * 100)}% to ${Math.round(b * 100)}% coverage`;
  if (rule === "heatRatio") return `${a}x to ${b}x a usual week`;
  return `${a} to ${value(rule, b)}`;
}
const title = (r: Result) => r.condition && typeof r.from === "number" && typeof r.to === "number"
  ? `${r.to > r.from ? "Raise" : "Lower"} ${RULE_WORDS[r.rule as keyof Rules]} from ${span(r.rule, r.from, r.to)}`
  : "A proposal the rules could not weigh";

const CSS = `:root { --navy:${C.navy}; --soft:${C.soft}; --sky:${C.sky}; --paper:${C.paper}; --purple:${C.purple}; }
* { box-sizing:border-box; }
body { margin:0; background:${C.page}; color:var(--navy); font:16px/1.5 "Atkinson Hyperlegible", system-ui, sans-serif; }
main { max-width:1360px; margin:28px auto; padding:30px 34px; background:var(--paper); border:4px solid var(--navy); border-radius:28px; }
h1, h2, h3, .lbl, .chip, .big, b { font-family:Lexend, system-ui, sans-serif; }
header { display:flex; justify-content:space-between; gap:20px; flex-wrap:wrap; align-items:flex-start; }
h1 { font-size:40px; margin:0; line-height:1.1; }
h1 span { color:var(--purple); }
.subtitle { color:var(--soft); margin:4px 0 0; font-size:17px; }
.chips { display:flex; gap:8px; flex-wrap:wrap; justify-content:flex-end; }
.chip { font-size:12px; font-weight:700; letter-spacing:.08em; padding:4px 12px; border:2px solid var(--navy); border-radius:999px; white-space:nowrap; }
.lbl { font-size:12px; letter-spacing:.12em; color:var(--purple); font-weight:700; text-transform:uppercase; }
.air { display:flex; gap:16px; align-items:center; background:var(--navy); color:var(--paper); border-radius:20px; padding:16px 22px; margin:22px 0; }
.air .tile { flex:none; width:64px; height:64px; border-radius:16px; border:3px solid var(--paper); display:flex; align-items:center; justify-content:center; }
.air .lbl { color:${GOLD}; letter-spacing:.16em; }
.air q { font-family:Lexend, system-ui, sans-serif; font-size:20px; display:block; margin:2px 0; }
.air p { margin:0; color:var(--sky); }
.cards { display:grid; grid-template-columns:repeat(auto-fill, minmax(280px, 1fr)); gap:16px; }
.card { background:#fff; border:3px solid var(--navy); border-radius:20px; padding:18px 20px; display:flex; flex-direction:column; gap:10px; }
.head { display:flex; gap:14px; align-items:center; }
.tile { flex:none; border:3px solid var(--navy); border-radius:18px; display:flex; align-items:center; justify-content:center; }
.card h2 { font-size:24px; margin:0; }
.why { font-size:14px; color:var(--soft); margin:0; }
.big { font-size:34px; font-weight:700; }
.bar { height:14px; border:2px solid var(--navy); border-radius:999px; background:var(--sky); overflow:hidden; }
.bar span { display:block; height:100%; background:var(--navy); }
.two { display:grid; grid-template-columns:minmax(0, 1.5fr) minmax(0, 1fr); gap:22px; margin-top:22px; }
.scroll { overflow-x:auto; }
table { width:100%; border-collapse:collapse; font-size:15px; }
th, td { text-align:left; padding:8px 10px; border-bottom:2px solid var(--sky); }
thead th { font-family:Lexend, system-ui, sans-serif; color:var(--purple); font-size:12px; letter-spacing:.1em; text-transform:uppercase; }
td.num, th.num { text-align:right; }
.pill { font-family:Lexend, system-ui, sans-serif; font-weight:700; border:2px solid var(--navy); border-radius:999px; padding:2px 10px; font-size:14px; white-space:nowrap; }
.how { background:#fff; border:2px dashed var(--purple); border-radius:14px; padding:14px 18px; align-self:start; }
.how ul { margin:8px 0 0; padding-left:18px; color:var(--soft); font-size:15px; }
.props { display:grid; grid-template-columns:repeat(auto-fill, minmax(520px, 1fr)); gap:18px; margin-top:22px; }
.guard { display:flex; gap:10px; align-items:flex-start; margin:7px 0; font-size:15px; }
.guard svg { flex:none; margin-top:1px; }
.mono { font-family:"JetBrains Mono", Menlo, Consolas, monospace; font-size:13.5px; }
.move { background:var(--navy); color:var(--paper); border-radius:20px; padding:18px 22px; }
.move .lbl { color:${GOLD}; }
.cmd { background:#0F1E40; border:2px solid var(--sky); border-radius:12px; padding:12px 14px; white-space:pre-wrap; word-break:break-word; }
footer { margin-top:20px; font-size:14px; color:var(--soft); }
@media (max-width:900px) { main { margin:0; border-radius:0; padding:22px 18px; } .two { grid-template-columns:1fr; } .props { grid-template-columns:1fr; } }`;

function shell(heading: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(heading)}</title><style>${CSS}</style></head>
<body><main>
${body}
<footer>Advisory only: a person decides what it means. Codebase Weather Report by Jessica Mosley.</footer>
</main></body></html>
`;
}

const chip = (text: string, bg: string, color: string = C.navy, border: string = C.navy) =>
  `<span class="chip" style="background:${bg};color:${color};border-color:${border}">${esc(text)}</span>`;

function conditionCard(c: ConditionCard): string {
  const k = c.counts, warned = k.hit + k.false_alarm, v = VERDICT[c.verdict];
  const pct = warned ? Math.round((100 * k.hit) / warned) : 0;
  const misses = c.countsMisses ? `${k.miss} missed` : "misses not graded";
  const note = c.verdict === "learning" ? `Only ${c.weeksWithData} weeks recorded; needs 8.` : v.means;
  return `<section class="card" aria-label="${CONDITION_NAME[c.condition]}">
<div class="head"><div class="tile" style="width:76px;height:76px;background:${TILE[c.condition]}">${iconSvg(c.condition, 56, CONDITION_NAME[c.condition])}</div>
<div style="display:flex;flex-direction:column;gap:6px"><h2>${CONDITION_NAME[c.condition]}</h2><div style="display:flex;gap:6px;flex-wrap:wrap">${chip(v.label, v.bg, c.verdict === "learning" ? C.soft : C.navy)}${c.guardian ? chip("GUARDIAN", "#fff", C.purple, C.purple) : ""}</div></div></div>
<p class="why">Warns at: ${esc(c.setting)}</p>
${warned ? `<div><span class="big">${k.hit} of ${warned}</span> <span class="why" style="display:inline">warnings came true</span></div>` : `<div><span class="big" style="font-size:24px">No settled warnings yet</span></div>`}
<div class="bar" role="img" aria-label="${pct}% of warnings came true"><span style="width:${pct}%"></span></div>
${warned || k.miss ? `<p style="margin:0;font-size:14px"><b>${k.false_alarm} false alarm${k.false_alarm === 1 ? "" : "s"}</b> &middot; ${misses}</p>` : ""}
<p class="why" style="font-style:italic">${esc(note)} Came true when: ${esc(c.cameTrueWhen.toLowerCase())}.</p>
</section>`;
}

function regionTable(card: Scorecard): string {
  const regions = [...new Set(card.conditions.flatMap((c) => Object.keys(c.regions)))];
  const order = card.conditions.map((c) => c.condition);
  const cell = (c: Graded, id: string) => {
    const t = card.conditions.find((x) => x.condition === c)!.regions[id];
    if (!t || !t.warned) return `<td style="color:${C.soft}">no warnings</td>`;
    const r = t.hit / t.warned, bg = r >= 0.6 ? MINT : r >= 0.4 ? GOLD : CORAL;
    return `<td><span class="pill" style="background:${bg}">${t.hit} of ${t.warned}</span></td>`;
  };
  return `<div class="scroll"><table><thead><tr><th scope="col">Region</th>${order.map((c) => `<th scope="col">${CONDITION_NAME[c]}</th>`).join("")}</tr></thead>
<tbody>${regions.sort().map((id) => `<tr><th scope="row"><b>${esc(id)}</b></th>${order.map((c) => cell(c, id)).join("")}</tr>`).join("")}</tbody></table></div>`;
}

/** The line Clyde reads on WREL, from the best-known track record in the scorecard. */
export function onAir(card: Scorecard): { condition: Graded; region: string; line: string } | null {
  const words = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  const say = (n: number) => words[n] ?? String(n);
  for (const c of card.conditions) {
    if (c.verdict === "learning") continue;
    const best = Object.entries(c.regions).filter(([, t]) => t.warned >= 2).sort((a, b) => b[1].warned - a[1].warned || b[1].hit - a[1].hit)[0];
    if (!best) continue;
    const [region, t] = best;
    const name = CONDITION_NAME[c.condition].split(" ")[0]!;
    return { condition: c.condition, region,
      line: `A ${name.toLowerCase()} warning for ${region[0]!.toUpperCase()}${region.slice(1)}. ${name} warnings here have come true ${say(t.hit)} time${t.hit === 1 ? "" : "s"} in ${say(t.warned)}.` };
  }
  return null;
}

export function verificationPage(card: Scorecard): string {
  const t = card.totals, warned = t.hit + t.false_alarm;
  const air = onAir(card);
  const airHtml = air ? `<div class="air"><div class="tile" style="background:${TILE[air.condition]}">${iconSvg(air.condition, 46)}</div>
<div><div class="lbl">On the air at WREL</div><q>${esc(air.line)}</q><p>Clyde can read each warning with its own track record, for that region, from this page.</p></div></div>` : "";
  const body = `<header><div><h1>Did the weather <span>come true?</span></h1>
<p class="subtitle">${esc(card.subject)} &middot; ${card.weeks.length} weeks replayed from history, ${card.settledWeeks} settled &middot; each warning checked ${card.windowDays} days later &middot; rules ${esc(card.rulesVersion)}</p></div>
<div class="chips">${chip(`${t.hit} of ${warned} came true`, MINT)}${chip(`${t.false_alarm} false alarms`, GOLD)}${chip(`${t.miss} missed`, CORAL)}${chip("DRAFT · HUMAN REVIEW", "#fff", C.soft, C.soft)}</div></header>
${airHtml}
<div class="cards">${card.conditions.map(conditionCard).join("")}</div>
<div class="two"><div><div class="lbl">Track record by region</div>${regionTable(card)}</div>
<div class="how"><div class="lbl">How it is graded</div><ul>
<li>A warning came true if its trouble reached that region during its week or within ${card.windowDays} days after.</li>
<li>Fog is also graded on what it missed: escaped bugs are its whole job. Fog is a guardian, so it may never be tuned to miss more.</li>
<li>Heat, snow and wind are graded only on their warnings. Incidents have many causes; a quiet heat gauge is not a miss.</li>
<li>Storm and rain are not graded: they report what is happening, not what will.</li>
<li>Weeks still inside their ${card.windowDays} days are pending, not counted. Graded ${date(card.gradedAt)}.</li></ul></div></div>`;
  return shell(`Did the weather come true? ${card.subject}`, body);
}

function mark(ok: boolean): string {
  return ok
    ? `<svg width="20" height="20" viewBox="0 0 20 20" role="img" aria-label="passed"><circle cx="10" cy="10" r="8.5" fill="${MINT}" stroke="${C.navy}" stroke-width="2"/><path d="M6 10.4 L9 13 L14.2 7.4" fill="none" stroke="${C.navy}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    : `<svg width="20" height="20" viewBox="0 0 20 20" role="img" aria-label="failed"><circle cx="10" cy="10" r="8.5" fill="${CORAL}" stroke="${C.navy}" stroke-width="2"/><path d="M7 7 L13 13 M13 7 L7 13" stroke="${C.navy}" stroke-width="2.2" stroke-linecap="round"/></svg>`;
}

export function guardLines(r: Result): [boolean, string][] {
  const f = Object.fromEntries(r.failed.map((x) => [x.guard, x.detail]));
  if (f.invalid || f.budget) return [[false, f.invalid ?? f.budget!]];
  const b = r.before!, a = r.after!, out: [boolean, string][] = [];
  if (r.condition === "fog") out.push([!f.guardian, f.guardian ?? "Guardian check: fog misses no more bugs than before"]);
  out.push([!f.holdout, f.holdout ?? `The ${r.holdoutWeeks} hidden weeks held: ${b.holdout.correct} right before, ${a.holdout.correct} now`]);
  out.push([!f.regression, f.regression ?? "No region-week read right before is read wrong now"]);
  out.push([!f.no_gain, f.no_gain ?? `${a.train.correct - b.train.correct} more region-week${a.train.correct - b.train.correct === 1 ? "" : "s"} read right`]);
  return out;
}

function proposalCard(r: Result): string {
  const ok = r.decision === "passed";
  const status = ok ? chip("PASSED · AWAITING YOU", MINT) : chip("REJECTED BY THE RULES", CORAL);
  const icon = r.condition ? `<div class="tile" style="width:44px;height:44px;border-width:2px;border-radius:12px;background:${TILE[r.condition]}">${iconSvg(r.condition, 34)}</div>` : "";
  let table = "";
  if (r.before && r.after) {
    const b = r.before, a = r.after;
    const color = (x: number, y: number, lowerBetter: boolean) => (lowerBetter ? y < x : y > x) ? GOOD : (lowerBetter ? y > x : y < x) ? BAD : C.navy;
    const rows: [string, number | string, number | string, string][] = [
      ["Warnings that came true", b.train.hit, a.train.hit, color(b.train.hit, a.train.hit, false)],
      ["False alarms", b.train.false_alarm, a.train.false_alarm, color(b.train.false_alarm, a.train.false_alarm, true)],
      ...(r.condition === "fog" ? [["Escaped bugs missed", b.train.miss, a.train.miss, color(b.train.miss, a.train.miss, true)] as [string, number, number, string]] : []),
      [`Hidden weeks right (${r.holdoutWeeks} weeks, ${r.regionCount} regions)`, `${b.holdout.correct} of ${b.holdout.correct + b.holdout.wrong + b.holdout.unwarned}`,
        `${a.holdout.correct} of ${a.holdout.correct + a.holdout.wrong + a.holdout.unwarned}`, color(b.holdout.correct, a.holdout.correct, false)],
    ];
    table = `<div class="scroll"><table style="margin-top:12px"><thead><tr><th scope="col">Replayed over ${r.trainWeeks} weeks</th><th scope="col" class="num">Now</th><th scope="col" class="num">Proposed</th></tr></thead>
<tbody>${rows.map(([l, x, y, c]) => `<tr><td style="color:${C.soft}">${esc(l)}</td><td class="num"><b style="font-weight:400">${x}</b></td><td class="num"><b style="color:${c}">${y}</b></td></tr>`).join("")}</tbody></table></div>`;
  }
  return `<section class="card">
<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div style="display:flex;gap:10px;align-items:center">${icon}<span class="lbl">Proposal ${r.id} &middot; ${esc(r.condition ?? r.rule)}</span></div>${status}</div>
<h3 style="font-size:22px;margin:4px 0 0">${esc(title(r))}</h3>
<p class="why" style="font-style:italic;font-size:15px">Why: ${esc(r.why)}</p>
${table}<div>${guardLines(r).map(([g, text]) => `<div class="guard">${mark(g)}<span>${esc(text)}</span></div>`).join("")}</div></section>`;
}

function ledgerHtml(entries: Entry[]): string {
  return entries.map((e) => {
    if (e.kind === "baseline") return `#${e.seq} rules ${esc(String(e.rulesVersion))} &middot; baseline &middot; ${e.cameTrue} of ${e.warned} warnings came true`;
    if (e.kind === "promotion") return `#${e.seq} promoted to rules ${esc(String(e.toVersion))} by ${esc(String(e.by))}`;
    const rs = (e.results as { id: number; rule: string; from: number; to: number; decision: string; failed: string[] }[]).map((r) => {
      const ok = r.decision === "passed";
      return `&#160;&#160;${r.id}. ${esc(r.rule)} ${r.from} &#8594; ${r.to} &middot; <b style="color:${ok ? GOOD : BAD}">${ok ? "passed, awaiting a human" : `rejected: ${esc(r.failed.join(", ").replace(/_/g, " "))}`}</b>`;
    });
    return [`#${e.seq} run ${e.run} &middot; ${esc(String(e.proposer))}`, ...rs].join("<br>");
  }).join("<br>");
}

export function promoteCommand(run: Run): string {
  const ids = run.results.filter((r) => r.decision === "passed").map((r) => r.id).join(",");
  return `node skills/codebase-weather/scripts/cli.js promote --ledger ledger.jsonl --ids ${ids} --by "your name" --out weather-rules-${bump(run.rulesVersion)}.json`;
}

export function recalibrationPage(run: Run, card: Scorecard, entries: Entry[]): string {
  const passed = run.results.filter((r) => r.decision === "passed");
  const learning = card.conditions.filter((c) => c.verdict === "learning").map((c) => `${CONDITION_NAME[c.condition]} has no proposal it can be judged on: still learning, ${c.weeksWithData} of 8 weeks recorded.`);
  const move = passed.length
    ? `<p style="font-size:16px;margin:10px 0 12px">${passed.length} proposal${passed.length === 1 ? "" : "s"} passed every guard. Nothing changes the forecast by itself. Promote ${passed.length === 1 ? "it" : "them"} into rules ${bump(run.rulesVersion)}, or leave ${passed.length === 1 ? "it" : "them"}.</p>
<div class="cmd mono">${esc(promoteCommand(run))}</div>
<p style="color:${C.sky};font-size:14px;margin:10px 0 0">Promote some and not others by listing only their ids. Then read the weekly report with <span class="mono" style="white-space:nowrap">--rules</span> and the new file; the current rules are never overwritten.</p>`
    : `<p style="font-size:16px;margin:10px 0 0">Nothing passed. The forecast stays as it is.</p>`;
  const ordered = [...run.results].sort((a, b) => Number(b.decision === "passed") - Number(a.decision === "passed") || a.id - b.id);
  const body = `<header><div><h1>Recalibrating the <span>forecast</span></h1>
<p class="subtitle">Judged by AI Assurance Loop&#8217;s guards &middot; the AI proposes, the rules decide, a human promotes &middot; ${card.holdout.length} recent weeks hidden from the proposer</p></div>
<div class="chips">${chip(run.status.replace(/_/g, " "), passed.length ? MINT : "#fff")}</div></header>
<div class="props">${ordered.map(proposalCard).join("")}</div>
<div class="props" style="margin-top:18px">
<section class="card"><div class="lbl">The ledger</div><div class="mono" style="line-height:1.9">${ledgerHtml(entries)}</div>
<p class="why">${esc(learning.join(" "))} Append-only and hash-chained: check it with <span class="mono">cli.js verify</span>.</p></section>
<section class="move"><div class="lbl">Your move</div>${move}</section></div>
<p class="why" style="margin-top:16px">${esc(run.rule)} Proposals came from: ${esc(run.proposer)}.</p>`;
  return shell(`Recalibrating the forecast: ${card.subject}`, body);
}

export function verificationMarkdown(card: Scorecard): string {
  const t = card.totals;
  const lines = [`# Did the weather come true? ${card.subject}`, "",
    `${card.weeks.length} weeks replayed, ${card.settledWeeks} settled, each warning checked ${card.windowDays} days later. Rules ${card.rulesVersion}. Graded ${date(card.gradedAt)}.`, "",
    `**${t.hit} of ${t.hit + t.false_alarm} warnings came true.** ${t.false_alarm} false alarms, ${t.miss} escaped bugs missed by fog.`, "",
    "| Condition | Verdict | Came true | False alarms | Missed | Warns at |", "| --- | --- | --- | --- | --- | --- |",
    ...card.conditions.map((c) => `| ${CONDITION_NAME[c.condition]}${c.guardian ? " (guardian)" : ""} | ${VERDICT[c.verdict].label.toLowerCase()} | ${c.counts.hit} of ${c.counts.hit + c.counts.false_alarm} | ${c.counts.false_alarm} | ${c.countsMisses ? c.counts.miss : "not graded"} | ${c.setting} |`),
    "", "## What counts as coming true", "",
    ...card.conditions.map((c) => `- **${CONDITION_NAME[c.condition]}:** ${c.cameTrueWhen}.`),
    "", "Storm and rain are not graded: they report what is happening, not what will.", "",
    "> Advisory only. A human reviews this before it is shared or acted on.", ""];
  return lines.join("\n");
}

export function recalibrationMarkdown(run: Run): string {
  const lines = [`# Recalibrating the forecast`, "", `Status: **${run.status}**. ${run.rule}`, "", `Proposals came from: ${run.proposer}.`, ""];
  for (const r of run.results) {
    lines.push(`## ${r.id}. ${title(r)} (${r.decision === "passed" ? "passed, awaiting a human" : "rejected by the rules"})`, "", `*Why:* ${r.why}`, "");
    if (r.before && r.after) {
      lines.push(`| Replayed over ${r.trainWeeks} weeks | Now | Proposed |`, "| --- | --- | --- |",
        `| Warnings that came true | ${r.before.train.hit} | ${r.after.train.hit} |`,
        `| False alarms | ${r.before.train.false_alarm} | ${r.after.train.false_alarm} |`,
        ...(r.condition === "fog" ? [`| Escaped bugs missed | ${r.before.train.miss} | ${r.after.train.miss} |`] : []),
        `| Hidden weeks right | ${r.before.holdout.correct} | ${r.after.holdout.correct} |`, "");
    }
    lines.push(...guardLines(r).map(([ok, text]) => `- ${ok ? "Pass" : "Fail"}: ${text}`), "");
  }
  if (run.results.some((r) => r.decision === "passed")) lines.push("## To promote", "", "Nothing changes the forecast by itself. If you agree:", "", "```", promoteCommand(run), "```", "");
  return lines.join("\n");
}

export function calibrationConsole(card: Scorecard, run?: Run): string {
  const out = [`DID THE WEATHER COME TRUE?  ${card.subject}  (${card.weeks.length} weeks, rules ${card.rulesVersion})`];
  for (const c of card.conditions) {
    out.push(`  ${CONDITION_NAME[c.condition].padEnd(10)} ${VERDICT[c.verdict].label.padEnd(15)} ${(c.counts.hit + c.counts.false_alarm ? `${c.counts.hit} of ${c.counts.hit + c.counts.false_alarm}` : "none").padStart(8)} came true  ${c.counts.false_alarm} false${c.countsMisses ? `  ${c.counts.miss} missed` : ""}`);
  }
  if (run) {
    out.push("");
    for (const r of run.results) out.push(`  Proposal ${r.id} ${r.rule} ${r.from} -> ${r.to}: ${r.decision === "passed" ? "passed" : `rejected: ${r.failed.map((f) => f.detail).join("; ")}`}`);
    out.push("", `  ${run.status}. ${run.rule}`);
  }
  return out.join("\n");
}

export { settingText };
