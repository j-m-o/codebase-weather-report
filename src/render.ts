// Renders the report: an offline HTML page with the honeycomb map, a markdown PR comment
// and a console summary.
// Codebase Weather Report, created by Jessica Mosley | LinkedIn: https://www.linkedin.com/in/jessmosley/ | GitHub: https://github.com/j-m-o/

import { C, TILE, hexPath, icon, iconSvg } from "./icons.ts";
import { CONDITION_MEANS, CONDITION_NAME, CONDITIONS, SEVERITY, type Condition, type RegionReport, type Report } from "./types.ts";

export const MARKER = "<!-- codebase-weather -->";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

const ALERT: Record<Condition, string> = {
  storm: "Storm warning", rain: "Rain warning", heat: "Heat warning",
  fog: "Fog advisory", wind: "Wind advisory", snow: "Freeze advisory",
  partly: "Fair weather", sunny: "Fair weather",
};

const PHRASE: Record<Condition, string> = {
  storm: "thunderstorms", rain: "rain", heat: "a heat wave", fog: "fog",
  wind: "high winds", snow: "a deep freeze", partly: "partly cloudy skies", sunny: "sunny skies",
};

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const longDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

function readingCards(r: RegionReport): string {
  const x = r.readings;
  const none = "No reading";
  const cards: [string, string, string][] = [
    ["Temperature", x.temperature === null ? none : `${x.temperature}&#176;`,
      x.commits === null ? "no commit history" : `${plural(x.commits, "commit")} this week, usually ${Math.round(x.commitsBaseline ?? 0)}`],
    ["Humidity", x.humidity === null ? none : `${x.humidity}%`,
      x.flaky === null ? "no test results" : `${x.flaky} of ${plural(x.testFiles ?? 0, "test file")} flaky`],
    ["Visibility", x.visibility === null ? none : `${x.visibility}%`, x.visibility === null ? "no coverage report" : "line coverage"],
    ["Wind", x.wind === null ? none : `${x.wind} mph`,
      x.wind === null ? "no dependency report" : plural(x.wind, "outdated dependency", "outdated dependencies")],
  ];
  return cards.map(([l, v, why]) =>
    `<div class="stat"><div class="lbl">${l}</div><div class="val">${v}</div><div class="why">${esc(why)}</div></div>`).join("");
}

const TRACK_NAME = { heat: "Heat", fog: "Fog", snow: "Snow", wind: "Wind" } as const;

/** "Heat warnings here came true 3 of 4 times." From calibration, when a track record was given. */
export function trackSentences(r: RegionReport): string[] {
  return Object.entries(r.track ?? {}).filter(([, t]) => t && t.warned)
    .map(([k, t]) => `${TRACK_NAME[k as keyof typeof TRACK_NAME]} warnings here came true ${t!.hit} of ${t!.warned} time${t!.warned === 1 ? "" : "s"}.`);
}

function trackLine(r: RegionReport): string {
  const s = trackSentences(r);
  return s.length ? `<p class="why"><b>Track record:</b> ${esc(s.join(" "))}</p>\n` : "";
}

function panel(r: RegionReport, featured: boolean): string {
  const weeks = r.history.map((h) =>
    `<div class="wk">${iconSvg(h.condition, 62, `${CONDITION_NAME[h.condition]}, week of ${shortDate(h.week)}`)}<span>${shortDate(h.week)}</span></div>`).join("");
  const also = r.reasons.slice(1);
  const evidence = [
    `<li><b>Paths:</b> ${r.paths.map((p) => `<code>${esc(p)}</code>`).join(", ")}</li>`,
    ...(also.length ? [`<li><b>Also this week:</b> ${esc(also.join("; "))}</li>`] : []),
    ...(r.noReading.length ? [`<li><b>No reading:</b> ${esc(r.noReading.join(", "))}</li>`] : []),
  ].join("");
  return `<section class="panel${featured ? " default" : ""}" id="r-${esc(r.id)}" aria-label="${esc(r.id)} forecast">
<div class="alert ${r.level}"><div class="badge" style="background:${TILE[r.condition]}">${iconSvg(r.condition, 66)}</div><div><div class="kind">${ALERT[r.condition]}</div>
<h2>${esc(r.id)}</h2><p>${esc(r.headline)}</p></div></div>
<div class="stats">${readingCards(r)}</div>
<div class="sub">The last ${r.history.length} weeks</div>
<div class="weeks">${weeks}<p class="trend"><b>Trend:</b> ${esc(r.trend.text)}</p></div>
${trackLine(r)}<ul class="evidence">${evidence}</ul>
</section>`;
}

function hexMap(report: Report): { svg: string; w: number; h: number } {
  const n = report.regions.length;
  const cols = n <= 12 ? 3 : Math.ceil(Math.sqrt(n * 0.8));
  const rows = Math.ceil(n / cols);
  const R = 92, w = Math.sqrt(3) * R;
  const ox = w / 2 + 6, oy = R + 6;
  const W = Math.ceil(ox + cols * w + w / 2), H = Math.ceil(oy + 1.5 * R * (rows - 1) + R + 6);
  const tiles = report.regions.map((r, i) => {
    const row = Math.floor(i / cols), col = i % cols;
    const cx = ox + col * w + (row % 2 ? w / 2 : 0), cy = oy + row * 1.5 * R;
    const label = `${r.id}: ${CONDITION_NAME[r.condition]}. ${r.headline}`;
    const temp = r.readings.temperature === null ? "no reading" : `${r.readings.temperature}&#176;`;
    return `<a href="#r-${esc(r.id)}" class="hex" data-region="${esc(r.id)}" aria-label="${esc(label)}">
<path d="${hexPath(cx, cy, R - 3)}" fill="${TILE[r.condition]}" stroke="${C.navy}" stroke-width="4" stroke-linejoin="round" class="tile"/>
${icon(r.condition, cx, cy - 20)}
<text x="${cx.toFixed(1)}" y="${(cy + 30).toFixed(1)}" text-anchor="middle" class="hname">${esc(r.id)}</text>
<text x="${cx.toFixed(1)}" y="${(cy + 50).toFixed(1)}" text-anchor="middle" class="htemp">${temp}</text></a>`;
  }).join("\n");
  return { svg: `<svg viewBox="0 0 ${W} ${H}" class="map" role="group" aria-label="Weather map, one hexagon per region">${tiles}</svg>`, w: W, h: H };
}

export function page(report: Report): string {
  const featured = report.regions.find((r) => r.id === report.featured)!;
  const ordered = [featured, ...report.regions.filter((r) => r !== featured)];
  const map = hexMap(report);
  const legend = CONDITIONS.slice().reverse().map((c) =>
    `<div class="leg">${iconSvg(c, 52)}<div><b>${CONDITION_NAME[c]}</b><br>${CONDITION_MEANS[c]}</div></div>`).join("");
  const record = [...report.regions].sort((a, b) => SEVERITY[b.condition] - SEVERITY[a.condition] || a.id.localeCompare(b.id)).map((r) => {
    const x = r.readings;
    const cell = (v: number | null, unit: string) => (v === null ? "no reading" : `${v}${unit}`);
    return `<tr><th scope="row"><a href="#r-${esc(r.id)}">${esc(r.id)}</a></th><td>${CONDITION_NAME[r.condition]}</td>
<td>${cell(x.commits, "")}</td><td>${cell(x.failing, "")} / ${cell(x.flaky, "")}</td><td>${cell(x.visibility, "%")}</td>
<td>${cell(x.wind, "")}</td><td>${esc(r.reasons.join("; ") || "nothing fired")}</td></tr>`;
  }).join("");
  const missing = report.missing.length
    ? `<p class="static">No reading for: ${esc(report.missing.join(", "))}. Conditions that need them cannot fire, so the map says less rather than guessing.</p>` : "";
  const problems = Object.entries(report.problems).map(([k, v]) => `<li><code>${esc(k)}.json</code> set aside: ${esc(v.join("; "))}</li>`).join("");
  const { warnings, advisories, fair } = report.counts;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Codebase Weather Report: ${esc(report.subject)}</title>
<style>
:root { --navy:${C.navy}; --soft:${C.soft}; --sky:${C.sky}; --paper:${C.paper}; --gold:${C.gold}; --purple:${C.purple}; }
* { box-sizing:border-box; }
body { margin:0; background:${C.page}; color:var(--navy); font:16px/1.5 "Atkinson Hyperlegible", system-ui, sans-serif; }
main { max-width:1320px; margin:28px auto; padding:30px 34px; background:var(--paper); border:4px solid var(--navy); border-radius:28px; }
h1, h2, .kind, .lbl, .val, .sub, .hname, b { font-family:Lexend, system-ui, sans-serif; }
header { display:flex; align-items:center; gap:16px; flex-wrap:wrap; }
h1 { font-size:40px; margin:0; letter-spacing:.02em; line-height:1.1; }
h1 span { color:var(--purple); }
.subtitle { color:var(--soft); margin:2px 0 0; font-size:17px; }
.chips { margin-left:auto; display:flex; gap:8px; flex-wrap:wrap; }
.chip { padding:4px 14px; border:2px solid var(--navy); border-radius:999px; font-weight:700; font-family:Lexend, system-ui, sans-serif; }
.grid { display:grid; grid-template-columns:minmax(0,620px) 1fr; gap:34px; margin-top:16px; align-items:start; }
.map { width:100%; height:auto; }
.hex { cursor:pointer; outline:none; }
.hex .tile { transition:stroke-width .15s; }
.hex:hover .tile, .hex:focus-visible .tile, .hex.on .tile { stroke:${C.gold}; stroke-width:9; }
.hname { font-size:16px; font-weight:700; fill:var(--navy); }
.htemp { font-size:15px; fill:var(--soft); }
.panel { display:none; }
.panel.default, .panel:target { display:block; }
.panels:has(.panel:target) .panel.default:not(:target) { display:none; }
.alert { display:flex; gap:14px; align-items:center; background:var(--navy); color:var(--paper); border-radius:20px; padding:16px 22px; }
.badge { flex:none; width:84px; height:84px; border-radius:20px; border:3px solid var(--paper); display:flex; align-items:center; justify-content:center; }
.alert .kind { font-size:12px; letter-spacing:.16em; color:var(--gold); font-weight:700; text-transform:uppercase; }
.alert h2 { margin:0; font-size:30px; }
.alert p { margin:0; color:var(--sky); }
.stats { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-top:14px; }
.stat { border:3px solid var(--navy); border-radius:14px; padding:10px 14px; background:#fff; }
.lbl { font-size:12px; letter-spacing:.12em; color:var(--purple); font-weight:700; text-transform:uppercase; }
.val { font-size:28px; font-weight:800; }
.why { font-size:14px; color:var(--soft); }
.sub { font-size:13px; letter-spacing:.12em; color:var(--purple); font-weight:700; text-transform:uppercase; margin:16px 0 4px; }
.weeks { display:flex; gap:16px; align-items:flex-end; flex-wrap:wrap; }
.wk { display:flex; flex-direction:column; align-items:center; font-size:13px; color:var(--soft); }
.trend { max-width:220px; margin:0 0 6px 6px; }
.evidence { margin:12px 0 0; padding-left:18px; color:var(--soft); }
.legend { display:flex; flex-wrap:wrap; gap:6px 18px; border-top:3px solid var(--navy); margin-top:22px; padding-top:12px; }
.leg { display:flex; align-items:center; gap:8px; width:290px; font-size:14px; line-height:1.25; }
.record { margin-top:26px; }
.record h2 { font-size:24px; margin:0 0 8px; }
table { width:100%; border-collapse:collapse; font-size:15px; }
th, td { text-align:left; padding:6px 10px; border-bottom:2px solid var(--sky); vertical-align:top; }
thead th { font-family:Lexend, system-ui, sans-serif; color:var(--purple); font-size:12px; letter-spacing:.1em; text-transform:uppercase; }
a { color:var(--navy); }
.static { background:#fff; border:2px dashed var(--purple); border-radius:12px; padding:10px 14px; }
footer { margin-top:20px; font-size:14px; color:var(--soft); }
@media (max-width:900px) { .grid { grid-template-columns:1fr; } main { margin:0; border-radius:0; } .leg { width:100%; } }
@media (prefers-reduced-motion:reduce) { .hex .tile { transition:none; } }
</style></head>
<body><main>
<header>${iconSvg("partly", 74)}<div><h1>THE CODEBASE <span>WEATHER REPORT</span></h1>
<p class="subtitle">${esc(report.subject)} &middot; week ending ${longDate(report.asOf)} &middot; ${plural(report.regions.length, "region")}</p></div>
<div class="chips"><span class="chip" style="background:#FBD3C8">${plural(warnings, "warning")}</span>
<span class="chip" style="background:#C9D3E6">${plural(advisories, "advisory", "advisories")}</span><span class="chip" style="background:#FCE7B8">${fair} fair</span></div></header>
${missing}
<div class="grid"><div>${map.svg}<p class="subtitle">Select a region to read its forecast.</p></div>
<div class="panels">${ordered.map((r) => panel(r, r === featured)).join("\n")}</div></div>
<div class="legend">${legend}</div>
<section class="record"><h2>The Record</h2>
<table><thead><tr><th scope="col">Region</th><th scope="col">Weather</th><th scope="col">Commits</th><th scope="col">Failing / flaky</th><th scope="col">Coverage</th><th scope="col">Outdated deps</th><th scope="col">What fired</th></tr></thead>
<tbody>${record}</tbody></table>
${problems ? `<ul>${problems}</ul>` : ""}</section>
<footer>Every reading comes from a fixed rule over the evidence in The Record. Advisory only: a person decides what it means.
Codebase Weather Report by Jessica Mosley.</footer>
</main>
<script>
function mark() {
  const id = decodeURIComponent(location.hash.replace('#r-', '')) || ${JSON.stringify(report.featured)};
  document.querySelectorAll('.hex').forEach(h => h.classList.toggle('on', h.dataset.region === id));
}
addEventListener('hashchange', mark); mark();
</script>
</body></html>
`;
}

export function markdown(report: Report, touched: RegionReport[] | null = null, runUrl?: string): string {
  const lines = [MARKER];
  const { warnings, advisories, fair } = report.counts;
  const row = (r: RegionReport) => {
    const x = r.readings;
    const read = [
      x.temperature === null ? null : `${x.temperature}° (${plural(x.commits ?? 0, "commit")})`,
      x.visibility === null ? null : `${x.visibility}% coverage`,
    ].filter(Boolean).join(", ");
    return `| \`${r.id}\` | **${CONDITION_NAME[r.condition]}** | ${esc(r.headline.replace(/^[^.]+\.\s*/, ""))} | ${read || "no reading"} | ${r.trend.text} |`;
  };
  if (touched) {
    lines.push("### The Codebase Weather Report for this pull request", "");
    if (!touched.length) {
      lines.push("This change does not touch any region on the map. Clear skies, as far as it goes.");
    } else {
      const worst = [...touched].sort((a, b) => SEVERITY[b.condition] - SEVERITY[a.condition])[0]!;
      const verb = worst.level === "fair" ? "flies through" : "flies into";
      const sorted = [...touched].sort((a, b) => SEVERITY[b.condition] - SEVERITY[a.condition] || a.id.localeCompare(b.id));
      lines.push(`This change ${verb} **${PHRASE[worst.condition]} over \`${worst.id}\`**. ${worst.headline.replace(/^[^.]+\.\s*/, "")}`, "",
        "| Region | Weather | Why | Readings | Trend |", "|---|---|---|---|---|", ...sorted.map(row));
    }
    lines.push("", `Across the codebase: ${plural(warnings, "warning")}, ${plural(advisories, "advisory", "advisories")} and ${fair} fair out of ${plural(report.regions.length, "region")}.`);
  } else {
    lines.push(`### The Codebase Weather Report: ${report.subject}`, "",
      `${plural(warnings, "warning")}, ${plural(advisories, "advisory", "advisories")} and ${fair} fair. Week ending ${longDate(report.asOf)}.`, "",
      "| Region | Weather | Why | Readings | Trend |", "|---|---|---|---|---|",
      ...[...report.regions].sort((a, b) => SEVERITY[b.condition] - SEVERITY[a.condition]).map(row));
  }
  if (report.missing.length) lines.push("", `No reading for: ${report.missing.join(", ")}. Conditions that need them cannot fire.`);
  lines.push("", `<sub>Advisory only: a person decides what it means. Every reading comes from a fixed rule over the evidence.${runUrl ? ` [The full map](${runUrl})` : ""} · Codebase Weather Report</sub>`);
  return lines.join("\n") + "\n";
}

export function consoleSummary(report: Report): string {
  const out = [`THE CODEBASE WEATHER REPORT  ${report.subject}  (week ending ${longDate(report.asOf)})`,
    `${plural(report.counts.warnings, "warning")}, ${plural(report.counts.advisories, "advisory", "advisories")}, ${report.counts.fair} fair`];
  for (const r of [...report.regions].sort((a, b) => SEVERITY[b.condition] - SEVERITY[a.condition] || a.id.localeCompare(b.id))) {
    out.push(`  ${r.id.padEnd(16)} ${CONDITION_NAME[r.condition].padEnd(14)} ${r.headline.replace(/^[^.]+\.\s*/, "")}`);
  }
  if (report.missing.length) out.push(`  no reading: ${report.missing.join(", ")}`);
  return out.join("\n");
}
