#!/usr/bin/env node
// The Codebase Weather Report command line. Read-only and offline: it reads the data folder
// (and, for `collect`, a git repository) and writes the report. No network.
//
//   codebase-weather demo     [--out DIR]
//   codebase-weather forecast --data DIR [--out DIR] [--as-of ISO]
//   codebase-weather pr       --data DIR --changed FILE [--out DIR]
//   codebase-weather collect  --repo PATH (--regions FILE | --folders ROOT) --out DIR [--weeks 4] [--as-of ISO]
//   codebase-weather check    --data DIR
//   Add --rules FILE to read with promoted rules, and --track FILE to add track records.
//
// Calibration (did the weather come true?):
//   codebase-weather calibrate-demo [--out DIR]
//   codebase-weather grade      --data DIR [--outcomes FILE] [--rules FILE] [--as-of ISO] [--out DIR]
//   codebase-weather train-view --data DIR [--outcomes FILE] [--rules FILE]
//   codebase-weather suggest    --data DIR [--outcomes FILE] [--rules FILE] [--out FILE]
//   codebase-weather judge      --data DIR --proposals FILE --ledger FILE [--outcomes FILE] [--rules FILE] [--out DIR]
//   codebase-weather promote    --ledger FILE --ids 1,4 --by NAME --out FILE [--rules FILE]
//   codebase-weather verify     --ledger FILE
//
// Codebase Weather Report, created by Jessica Mosley | LinkedIn: https://www.linkedin.com/in/jessmosley/ | GitHub: https://github.com/j-m-o/
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { check, loadSources } from "./contract.js";
import { collectChurn, regionsFromFolders } from "./collect.js";
import { buildReport, regionsForPaths } from "./report.js";
import { consoleSummary, markdown, page } from "./render.js";
import { CalibrationError, judge, loadRules, logRun, promote, readLedger, scorecard, suggest, trackRecords, trainView, verifyLedger } from "./calibrate.js";
import { calibrationConsole, recalibrationMarkdown, recalibrationPage, verificationMarkdown, verificationPage } from "./calibrate-render.js";
const HERE = dirname(fileURLToPath(import.meta.url));
/** The bundled demo: next to the compiled scripts in the skill, or under skills/ when run from the TypeScript source. */
export const DEMO = [resolve(HERE, "..", "assets", "demo"), resolve(HERE, "..", "skills", "codebase-weather", "assets", "demo")]
    .find((d) => existsSync(d)) ?? resolve(HERE, "..", "assets", "demo");
/** The bundled 26-week calibration history, found the same way. */
export const CALIBRATION_DEMO = [resolve(HERE, "..", "assets", "calibration-demo"), resolve(HERE, "..", "skills", "codebase-weather", "assets", "calibration-demo")]
    .find((d) => existsSync(d)) ?? resolve(HERE, "..", "assets", "calibration-demo");
function history(data, outcomes) {
    const { sources } = loadSources(data);
    const file = outcomes ?? join(data, "outcomes.json");
    if (!existsSync(file))
        throw new CalibrationError(`No outcomes found at ${file}: calibration needs the trouble that followed`);
    return { sources, outcomes: JSON.parse(readFileSync(file, "utf8")) };
}
/** Grade, judge the proposals, log the run and write both pages. Used by calibrate-demo and judge. */
export function calibrate(h, proposals, ledger, out, rules = loadRules(), asOf) {
    const card = scorecard(h, rules, asOf);
    const run = judge(proposals, h, rules, asOf);
    logRun(ledger, run, card);
    write(out, {
        "calibration.json": JSON.stringify(card, null, 2) + "\n", "track.json": JSON.stringify(trackRecords(card), null, 2) + "\n",
        "verification.html": verificationPage(card), "verification.md": verificationMarkdown(card),
        "recalibration.json": JSON.stringify(run, null, 2) + "\n", "recalibration.html": recalibrationPage(run, card, readLedger(ledger)),
        "recalibration.md": recalibrationMarkdown(run),
    });
    return { card, run };
}
function flags(argv) {
    const out = {};
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a.startsWith("--"))
            out[a.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
    }
    return out;
}
function write(out, files) {
    mkdirSync(out, { recursive: true });
    for (const [name, text] of Object.entries(files))
        writeFileSync(join(out, name), text);
}
export function main(argv) {
    const [cmd, ...rest] = argv;
    const f = flags(rest);
    const fail = (msg) => { process.stderr.write(`${msg}\n`); return 2; };
    if (cmd === "demo" || cmd === "forecast" || cmd === "pr") {
        const data = cmd === "demo" ? DEMO : f.data;
        if (!data || !existsSync(data))
            return fail(`Data folder not found: ${data ?? "(give --data DIR)"}`);
        const { sources, problems } = loadSources(data);
        let report;
        try {
            report = buildReport(sources, problems, f["as-of"], {
                rules: f.rules ? loadRules(f.rules) : undefined,
                track: f.track ? JSON.parse(readFileSync(f.track, "utf8")) : undefined,
            });
        }
        catch (e) {
            return fail(e.message);
        }
        const out = f.out ?? "weather";
        const touched = cmd === "pr"
            ? (f.changed && existsSync(f.changed) ? regionsForPaths(report, readFileSync(f.changed, "utf8").split("\n").map((s) => s.trim()).filter(Boolean)) : [])
            : null;
        if (cmd === "pr" && !f.changed)
            return fail("pr needs --changed FILE: the changed paths, one per line");
        write(out, {
            "report.json": JSON.stringify(report, null, 2) + "\n",
            "weather.html": page(report),
            [cmd === "pr" ? "pr-comment.md" : "weather.md"]: markdown(report, touched),
        });
        process.stdout.write(consoleSummary(report) + `\n\nWrote ${join(out, "weather.html")}\n`);
        return 0;
    }
    if (cmd === "collect") {
        if (!f.repo || !f.out)
            return fail("collect needs --repo PATH and --out DIR, plus --regions FILE or --folders ROOT");
        const regions = f.regions
            ? JSON.parse(readFileSync(f.regions, "utf8"))
            : f.folders ? regionsFromFolders(f.repo, f.folders) : (() => { throw new Error("give --regions FILE or --folders ROOT"); })();
        const asOf = f["as-of"] ? new Date(f["as-of"]) : new Date();
        const churn = collectChurn(f.repo, regions, asOf, Number(f.weeks ?? 4));
        const manifest = {
            subject: f.subject ?? f.repo.split("/").filter(Boolean).pop(), as_of: asOf.toISOString(), weeks: churn.weeks,
            provenance: { churn: { source: "git log (commit times and paths only)", fetched_at: new Date().toISOString() } },
        };
        write(f.out, {
            "regions.json": JSON.stringify(regions, null, 2) + "\n",
            "churn.json": JSON.stringify(churn, null, 2) + "\n",
            "manifest.json": JSON.stringify(manifest, null, 2) + "\n",
        });
        process.stdout.write(`Collected ${regions.regions.length} regions over ${churn.weeks.length} weeks into ${f.out}\n`);
        return 0;
    }
    if (["calibrate-demo", "grade", "train-view", "suggest", "judge", "promote", "verify"].includes(cmd ?? "")) {
        try {
            if (cmd === "verify") {
                if (!f.ledger)
                    return fail("verify needs --ledger FILE");
                const p = verifyLedger(f.ledger);
                process.stdout.write(p.length ? p.join("\n") + "\n" : `Ledger verified: ${readLedger(f.ledger).length} entries, chain intact.\n`);
                return p.length ? 1 : 0;
            }
            if (cmd === "promote") {
                if (!f.ledger || !f.ids || !f.out)
                    return fail("promote needs --ledger FILE, --ids 1,4, --by NAME and --out FILE");
                if (f.rules && resolve(f.rules) === resolve(f.out))
                    return fail("Write the new rules to a new file; the current rules are never overwritten");
                const next = promote(f.ledger, f.ids.split(",").map(Number), f.by === "true" ? "" : (f.by ?? ""), loadRules(f.rules), f.at ?? new Date().toISOString());
                writeFileSync(f.out, JSON.stringify(next, null, 2) + "\n");
                process.stdout.write(`Promoted to rules ${next.version}. Read with: cli.js forecast --data DIR --rules ${f.out}\n`);
                return 0;
            }
            const data = cmd === "calibrate-demo" ? CALIBRATION_DEMO : f.data;
            if (!data || !existsSync(data))
                return fail(`Data folder not found: ${data ?? "(give --data DIR)"}`);
            const h = history(data, f.outcomes);
            const rules = loadRules(f.rules);
            if (cmd === "calibrate-demo") {
                const out = f.out ?? "calibration";
                mkdirSync(out, { recursive: true });
                const ledger = join(out, "ledger.jsonl");
                writeFileSync(ledger, "");
                const { card, run } = calibrate(h, JSON.parse(readFileSync(join(data, "proposals.json"), "utf8")), ledger, out, rules, f["as-of"]);
                process.stdout.write(calibrationConsole(card, run) + `\n\nWrote ${join(out, "verification.html")} and ${join(out, "recalibration.html")}\n`);
                return 0;
            }
            if (cmd === "grade") {
                const card = scorecard(h, rules, f["as-of"]);
                const out = f.out ?? "calibration";
                write(out, { "calibration.json": JSON.stringify(card, null, 2) + "\n", "track.json": JSON.stringify(trackRecords(card), null, 2) + "\n",
                    "verification.html": verificationPage(card), "verification.md": verificationMarkdown(card) });
                process.stdout.write(calibrationConsole(card) + `\n\nWrote ${join(out, "verification.html")} and ${join(out, "track.json")}\n`);
                return 0;
            }
            if (cmd === "train-view") {
                process.stdout.write(JSON.stringify(trainView(h, rules, f["as-of"]), null, 2) + "\n");
                return 0;
            }
            if (cmd === "suggest") {
                const text = JSON.stringify(suggest(h, rules, f["as-of"]), null, 2) + "\n";
                if (f.out)
                    writeFileSync(f.out, text);
                process.stdout.write(text);
                return 0;
            }
            if (cmd === "judge") {
                if (!f.proposals || !f.ledger)
                    return fail("judge needs --proposals FILE and --ledger FILE");
                const { card, run } = calibrate(h, JSON.parse(readFileSync(f.proposals, "utf8")), f.ledger, f.out ?? "calibration", rules, f["as-of"]);
                process.stdout.write(calibrationConsole(card, run) + "\n");
                return 0;
            }
        }
        catch (e) {
            if (e instanceof CalibrationError)
                return fail(`Refused: ${e.message}`);
            throw e;
        }
    }
    if (cmd === "check") {
        if (!f.data)
            return fail("check needs --data DIR");
        let bad = 0;
        for (const name of ["manifest", "regions", "churn", "tests", "coverage", "incidents", "dependencies"]) {
            const file = join(f.data, `${name}.json`);
            if (!existsSync(file)) {
                process.stdout.write(`  -  ${name}.json not provided${name === "regions" ? " (required)" : " (no reading)"}\n`);
                bad += name === "regions" ? 1 : 0;
                continue;
            }
            let issues;
            try {
                issues = check(name, JSON.parse(readFileSync(file, "utf8")));
            }
            catch (e) {
                issues = [`not valid JSON (${e.message})`];
            }
            process.stdout.write(`${issues.length ? "FAIL" : "OK  "} ${name}.json${issues.length ? `: ${issues.join("; ")}` : ""}\n`);
            bad += issues.length ? 1 : 0;
        }
        return bad ? 1 : 0;
    }
    process.stdout.write(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 20).map((l) => l.replace(/^\/\/ ?/, "")).join("\n") + "\n");
    return cmd ? 2 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    process.exitCode = main(process.argv.slice(2));
}
