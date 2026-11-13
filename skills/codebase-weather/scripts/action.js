// The GitHub Action: runs the report on a pull request, finds the regions the change
// touches and posts the forecast as one advisory comment, updated in place on every push.
// Fork pull requests get a read-only token, so their forecast goes to the job summary
// instead. This is the only file that talks to the network, and only to the GitHub API.
// Codebase Weather Report, created by Jessica Mosley | LinkedIn: https://www.linkedin.com/in/jessmosley/ | GitHub: https://github.com/j-m-o/
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadSources } from "./contract.js";
import { buildReport, regionsForPaths } from "./report.js";
import { MARKER, markdown, page } from "./render.js";
const input = (env, name, fallback = "") => (env[`INPUT_${name.toUpperCase()}`] ?? env[`INPUT_${name.toUpperCase().replace(/-/g, "_")}`] ?? fallback).trim();
export function isFork(event) {
    const pr = event.pull_request;
    return !!pr && pr.head.repo?.full_name !== pr.base.repo.full_name;
}
async function gh(f, token, api, path, init = {}) {
    const res = await f(`${api}${path}`, {
        ...init,
        headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28",
            "content-type": "application/json", "user-agent": "codebase-weather-report" },
    });
    if (!res.ok)
        throw new Error(`GitHub API ${init.method ?? "GET"} ${path}: ${res.status} ${await res.text()}`);
    return res.status === 204 ? null : res.json();
}
export async function changedFiles(f, token, api, repo, n) {
    const files = [];
    for (let page = 1; page <= 30; page++) {
        const batch = (await gh(f, token, api, `/repos/${repo}/pulls/${n}/files?per_page=100&page=${page}`));
        files.push(...batch.map((x) => x.filename));
        if (batch.length < 100)
            break;
    }
    return files;
}
export async function upsertComment(f, token, api, repo, n, body) {
    const comments = (await gh(f, token, api, `/repos/${repo}/issues/${n}/comments?per_page=100`));
    const mine = comments.find((c) => c.user?.type === "Bot" && (c.body ?? "").includes(MARKER));
    if (mine) {
        await gh(f, token, api, `/repos/${repo}/issues/comments/${mine.id}`, { method: "PATCH", body: JSON.stringify({ body }) });
        return "updated";
    }
    await gh(f, token, api, `/repos/${repo}/issues/${n}/comments`, { method: "POST", body: JSON.stringify({ body }) });
    return "created";
}
export async function run(env = process.env, f = fetch) {
    const dataDir = input(env, "data-dir", "weather-data");
    const outDir = input(env, "out-dir", "weather");
    const token = input(env, "github-token", env.GITHUB_TOKEN ?? "");
    const api = env.GITHUB_API_URL ?? "https://api.github.com";
    const repo = env.GITHUB_REPOSITORY ?? "";
    const event = env.GITHUB_EVENT_PATH && existsSync(env.GITHUB_EVENT_PATH) ? JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, "utf8")) : {};
    const runUrl = env.GITHUB_SERVER_URL && env.GITHUB_RUN_ID ? `${env.GITHUB_SERVER_URL}/${repo}/actions/runs/${env.GITHUB_RUN_ID}` : undefined;
    const { sources, problems } = loadSources(dataDir);
    const report = buildReport(sources, problems);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, "weather.html"), page(report));
    writeFileSync(join(outDir, "report.json"), JSON.stringify(report, null, 2) + "\n");
    const pr = event.pull_request;
    if (!pr) {
        const body = markdown(report, null, runUrl);
        if (env.GITHUB_STEP_SUMMARY)
            appendFileSync(env.GITHUB_STEP_SUMMARY, body);
        return "summary";
    }
    const files = await changedFiles(f, token, api, repo, pr.number);
    const body = markdown(report, regionsForPaths(report, files), runUrl);
    writeFileSync(join(outDir, "pr-comment.md"), body);
    if (isFork(event)) {
        if (env.GITHUB_STEP_SUMMARY)
            appendFileSync(env.GITHUB_STEP_SUMMARY, body);
        return "fork-summary";
    }
    return upsertComment(f, token, api, repo, pr.number, body);
}
const entry = process.argv[1] ?? "";
if (entry.endsWith("action.js") || entry.endsWith("action.ts")) {
    run().then((r) => console.log(`Codebase Weather Report: ${r}`), (e) => {
        console.log(`::error::${e.message}`);
        process.exitCode = 1;
    });
}
