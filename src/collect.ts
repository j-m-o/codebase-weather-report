// Gathers churn.json from a real git repository: commits per region per week and each
// region's last commit. Reads only commit times and file paths, never authors.
// Codebase Weather Report, created by Jessica Mosley | LinkedIn: https://www.linkedin.com/in/jessmosley/ | GitHub: https://github.com/j-m-o/

import { execFileSync } from "node:child_process";
import type { ChurnFile, RegionsFile } from "./types.ts";

const DAY = 86_400_000;

/** Mondays (UTC) of the `count` weeks ending with the week that holds `asOf`. */
export function weeksEnding(asOf: Date, count = 4): string[] {
  const d = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate()));
  const monday = d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY;
  return Array.from({ length: count }, (_, i) => new Date(monday - (count - 1 - i) * 7 * DAY).toISOString().slice(0, 10));
}

const git = (repo: string, args: string[]) =>
  execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

const inRegion = (file: string, paths: string[]) =>
  paths.some((p) => { const pre = p.replace(/\/+$/, ""); return pre === "" || file === pre || file.startsWith(`${pre}/`); });

export function collectChurn(repo: string, regions: RegionsFile, asOf = new Date(), count = 4): ChurnFile {
  const weeks = weeksEnding(asOf, count);
  const start = Date.parse(weeks[0]!);
  const end = Date.parse(weeks.at(-1)!) + 7 * DAY;
  const log = git(repo, ["log", `--since=${new Date(start).toISOString()}`, `--until=${new Date(end).toISOString()}`,
    "--no-merges", "--format=@@%ct", "--name-only"]);
  const weekly: Record<string, number[]> = Object.fromEntries(regions.regions.map((r) => [r.id, weeks.map(() => 0)]));
  for (const block of log.split("@@").slice(1)) {
    const [ts, ...files] = block.trim().split("\n").filter(Boolean);
    const t = Number(ts) * 1000;
    const k = Math.floor((t - start) / (7 * DAY));
    if (k < 0 || k >= weeks.length) continue;
    for (const r of regions.regions) if (files.some((f) => inRegion(f, r.paths))) weekly[r.id]![k]!++;
  }
  const out: ChurnFile = { weeks, regions: {} };
  for (const r of regions.regions) {
    const last = git(repo, ["log", "-1", "--no-merges", "--format=%cI", `--until=${new Date(end).toISOString()}`, "--", ...(r.paths.length ? r.paths : ["."])]).trim();
    out.regions[r.id] = { weekly: weekly[r.id]!, last_commit_at: last ? new Date(last).toISOString() : null };
  }
  return out;
}

/** One region per top-level folder under `root` (for example services/ or packages/). */
export function regionsFromFolders(repo: string, root: string): RegionsFile {
  const listing = git(repo, ["ls-tree", "-d", "--name-only", "HEAD", `${root.replace(/\/+$/, "")}/`]).trim();
  const dirs = listing ? listing.split("\n") : [];
  return { regions: dirs.map((d) => ({ id: d.split("/").pop()!, paths: [d] })) };
}
