// The data contract. A file that fails is set aside, and every reading that needed it
// becomes "no reading" instead of a guess.
// Codebase Weather Report, created by Jessica Mosley | LinkedIn: https://www.linkedin.com/in/jessmosley/ | GitHub: https://github.com/j-m-o/
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SOURCES } from "./types.js";
const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const isTime = (v) => typeof v === "string" && !Number.isNaN(Date.parse(v));
const isNums = (v, n) => Array.isArray(v) && v.every((x) => typeof x === "number" && Number.isFinite(x)) && (n === undefined || v.length === n);
/** Returns up to three problems with a source file, or an empty list when it is fine. */
export function check(name, data) {
    const p = [];
    if (!isObj(data))
        return ["must be a JSON object"];
    const weeks = data.weeks;
    const weeksOk = Array.isArray(weeks) && weeks.length > 0 && weeks.every(isTime);
    switch (name) {
        case "manifest":
            if (data.as_of !== undefined && !isTime(data.as_of))
                p.push("as_of is not an ISO time");
            break;
        case "regions": {
            const r = data.regions;
            if (!Array.isArray(r) || r.length === 0)
                return ["'regions' must be a non-empty list"];
            const ids = new Set();
            r.forEach((x, i) => {
                if (!isObj(x) || typeof x.id !== "string" || !x.id)
                    p.push(`regions[${i}] needs an id`);
                else if (ids.has(x.id))
                    p.push(`regions[${i}] repeats id ${x.id}`);
                else
                    ids.add(x.id);
                if (isObj(x) && (!Array.isArray(x.paths) || !x.paths.every((s) => typeof s === "string")))
                    p.push(`regions[${i}].paths must be a list of path prefixes`);
            });
            break;
        }
        case "churn":
        case "tests":
        case "coverage": {
            if (!weeksOk)
                p.push("'weeks' must be a non-empty list of ISO dates");
            if (!isObj(data.regions))
                return [...p, "'regions' must be an object keyed by region id"];
            const n = Array.isArray(weeks) ? weeks.length : undefined;
            for (const [id, v] of Object.entries(data.regions)) {
                if (name === "churn") {
                    if (!isObj(v) || !isNums(v.weekly, n))
                        p.push(`${id}.weekly must have one number per week`);
                    else if (v.last_commit_at !== null && !isTime(v.last_commit_at))
                        p.push(`${id}.last_commit_at is not an ISO time`);
                }
                else if (name === "tests") {
                    if (!isObj(v) || typeof v.test_files !== "number" || !isNums(v.failing, n) || !isNums(v.flaky, n))
                        p.push(`${id} needs test_files and one failing and flaky count per week`);
                }
                else if (!isNums(v, n) || !v.every((x) => x >= 0 && x <= 1)) {
                    p.push(`${id} needs one coverage ratio (0 to 1) per week`);
                }
                if (p.length >= 3)
                    break;
            }
            break;
        }
        case "incidents": {
            const inc = data.incidents;
            if (!Array.isArray(inc))
                return ["'incidents' must be a list"];
            inc.forEach((x, i) => {
                if (!isObj(x) || typeof x.id !== "string" || typeof x.region !== "string" || !isTime(x.opened_at))
                    p.push(`incidents[${i}] needs id, region and an ISO opened_at`);
                else if (x.resolved_at != null && !isTime(x.resolved_at))
                    p.push(`incidents[${i}].resolved_at is not an ISO time`);
            });
            break;
        }
        case "dependencies":
            if (!isObj(data.regions))
                return ["'regions' must be an object keyed by region id"];
            for (const [id, v] of Object.entries(data.regions)) {
                if (!isObj(v) || typeof v.outdated !== "number")
                    p.push(`${id}.outdated must be a number`);
            }
            break;
    }
    return p.slice(0, 3);
}
/** Loads every source in a folder. Missing files are simply absent; bad ones are set aside with their problems. */
export function loadSources(dir) {
    const sources = {};
    const problems = {};
    for (const name of ["manifest", ...SOURCES]) {
        const file = join(dir, `${name}.json`);
        if (!existsSync(file))
            continue;
        let data;
        try {
            data = JSON.parse(readFileSync(file, "utf8"));
        }
        catch (e) {
            problems[name] = [`not valid JSON (${e.message})`];
            continue;
        }
        const issues = check(name, data);
        if (issues.length)
            problems[name] = issues;
        else
            sources[name] = data;
    }
    return { sources: sources, problems };
}
