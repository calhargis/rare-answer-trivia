/**
 * pnpm setup:infra — create or reuse every piece of hosting this app needs.
 *
 * Safe to re-run: each step looks for what exists and reuses it.
 * Never prints secret values. Needs: `vercel` (signed in) and `gh` (signed in).
 *
 *   pnpm setup:infra            # do the setup
 *   pnpm setup:infra --json     # print the summary as JSON
 *   pnpm setup:infra --force-secrets   # re-copy GitHub secrets even if present
 */
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const TEAM_SLUG = "artesia-labs";
const TEAM_ID = "team_q6nlnFxhFTdb1DEbZlM8fA2B";
const PROJECT = "rare-answer-trivia";
const GITHUB_REPO = "calhargis/rare-answer-trivia";
const REDIS_RESOURCE = "upstash-kv-green-cable";
const REDIS_TARGETS = ["production", "preview"] as const;
/**
 * Names the Vercel Upstash integration sets on the project (see docs/DECISIONS.md).
 * `Redis.fromEnv()` in @upstash/redis reads KV_REST_API_URL and KV_REST_API_TOKEN.
 */
const REDIS_VARS = [
  "KV_REST_API_URL",
  "KV_REST_API_TOKEN",
  "KV_REST_API_READ_ONLY_TOKEN",
] as const;

const args = new Set(process.argv.slice(2));
const asJson = args.has("--json");
const forceSecrets = args.has("--force-secrets");

type Step = {
  step: string;
  result: "created" | "reused" | "updated" | "skipped" | "owner";
  note?: string;
};
const steps: Step[] = [];
const log = (s: Step) => {
  steps.push(s);
  if (!asJson)
    console.log(
      `${s.result.padEnd(8)} ${s.step}${s.note ? ` — ${s.note}` : ""}`,
    );
};

function run(cmd: string, argv: string[], input?: string): string {
  return execFileSync(cmd, argv, {
    encoding: "utf8",
    input,
    stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    maxBuffer: 16 * 1024 * 1024,
  });
}

function vercelApi<T>(path: string, method = "GET", body?: unknown): T {
  const sep = path.includes("?") ? "&" : "?";
  const argv = ["api", `${path}${sep}teamId=${TEAM_ID}`, "-X", method, "--raw"];
  if (body !== undefined) argv.push("--input", "-");
  const out = run(
    "vercel",
    argv,
    body === undefined ? undefined : JSON.stringify(body),
  );
  return JSON.parse(out) as T;
}

type Project = {
  id: string;
  name: string;
  accountId: string;
  link?: unknown;
  nodeVersion?: string;
};

function ensureProject(): Project {
  try {
    const p = vercelApi<Project>(`/v9/projects/${PROJECT}`);
    log({ step: `Vercel project ${PROJECT}`, result: "reused" });
    return p;
  } catch (e) {
    const msg = String((e as { stderr?: string }).stderr ?? e);
    if (!/not.?found|404/i.test(msg)) throw e;
  }
  const p = vercelApi<Project>("/v11/projects", "POST", {
    name: PROJECT,
    framework: "nextjs",
  });
  log({ step: `Vercel project ${PROJECT}`, result: "created" });
  return p;
}

function ensureNodeVersion(p: Project) {
  if (p.nodeVersion === "22.x") {
    log({ step: "Vercel Node version 22.x", result: "reused" });
    return;
  }
  vercelApi(`/v9/projects/${p.id}`, "PATCH", { nodeVersion: "22.x" });
  log({
    step: "Vercel Node version 22.x",
    result: "updated",
    note: `was ${p.nodeVersion ?? "unset"}`,
  });
}

function checkNoGitLink(p: Project) {
  // The plan deploys only from GitHub Actions with a token. Never connect Vercel's Git app.
  if (p.link) {
    throw new Error(
      `Project ${PROJECT} is connected to a Git repository. Disconnect it (vercel git disconnect) and re-run.`,
    );
  }
  log({ step: "No Vercel Git integration", result: "reused" });
}

function writeLocalLink(p: Project) {
  const file = ".vercel/project.json";
  const want = { projectId: p.id, orgId: TEAM_ID, projectName: PROJECT };
  if (existsSync(file)) {
    const have = JSON.parse(readFileSync(file, "utf8"));
    if (have.projectId === want.projectId && have.orgId === want.orgId) {
      log({ step: "Local .vercel/project.json", result: "reused" });
      return;
    }
  }
  mkdirSync(".vercel", { recursive: true });
  writeFileSync(file, JSON.stringify(want, null, 2) + "\n");
  log({ step: "Local .vercel/project.json", result: "created" });
}

type EnvVar = { key: string; target?: string[] | string; type?: string };

function projectEnvNames(p: Project): Map<string, Set<string>> {
  const res = vercelApi<{ envs: EnvVar[] }>(`/v10/projects/${p.id}/env`);
  const byKey = new Map<string, Set<string>>();
  for (const e of res.envs) {
    const targets = Array.isArray(e.target)
      ? e.target
      : e.target
        ? [e.target]
        : [];
    const set = byKey.get(e.key) ?? new Set<string>();
    targets.forEach((t) => set.add(t));
    byKey.set(e.key, set);
  }
  return byKey;
}

function hasRedisVars(p: Project): boolean {
  const names = projectEnvNames(p);
  return REDIS_VARS.every((k) =>
    REDIS_TARGETS.every((t) => names.get(k)?.has(t)),
  );
}

function ensureRedisConnected(p: Project) {
  if (hasRedisVars(p)) {
    log({ step: `Upstash ${REDIS_RESOURCE} connected`, result: "reused" });
    return;
  }
  const argv = [
    "integration",
    "resource",
    "connect",
    REDIS_RESOURCE,
    PROJECT,
    "--yes",
    "--scope",
    TEAM_SLUG,
  ];
  for (const t of REDIS_TARGETS) argv.push("-e", t);
  run("vercel", argv);
  if (!hasRedisVars(p)) {
    const names = [...projectEnvNames(p).keys()].sort().join(", ");
    throw new Error(
      `Connected ${REDIS_RESOURCE}, but the expected variables are missing. Project has: ${names}`,
    );
  }
  log({
    step: `Upstash ${REDIS_RESOURCE} connected`,
    result: "created",
    note: REDIS_TARGETS.join(", "),
  });
}

function githubSecretNames(): Set<string> {
  const out = run("gh", [
    "secret",
    "list",
    "--repo",
    GITHUB_REPO,
    "--json",
    "name",
    "--jq",
    ".[].name",
  ]);
  return new Set(out.split("\n").filter(Boolean));
}

function setGithubSecret(name: string, value: string) {
  // Value goes through stdin only; it never appears in argv or output.
  run("gh", ["secret", "set", name, "--repo", GITHUB_REPO], value);
}

/** Reads production env values from Vercel into memory. The temp file is removed at once. */
function pullProductionEnv(): Map<string, string> {
  const dir = mkdtempSync(join(tmpdir(), "rat-env-"));
  const file = join(dir, "prod.env");
  try {
    run("vercel", [
      "env",
      "pull",
      file,
      "--environment=production",
      "--yes",
      "--scope",
      TEAM_SLUG,
    ]);
    const env = new Map<string, string>();
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const m = /^([A-Z0-9_]+)="?(.*?)"?$/.exec(line.trim());
      if (m) env.set(m[1], m[2]);
    }
    return env;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function ensureGithubSecrets(p: Project) {
  const have = githubSecretNames();
  const plain: Record<string, string> = {
    VERCEL_ORG_ID: TEAM_ID,
    VERCEL_PROJECT_ID: p.id,
  };
  for (const [name, value] of Object.entries(plain)) {
    if (have.has(name) && !forceSecrets) {
      log({ step: `GitHub secret ${name}`, result: "reused" });
    } else {
      setGithubSecret(name, value);
      log({
        step: `GitHub secret ${name}`,
        result: have.has(name) ? "updated" : "created",
      });
    }
  }

  const missingRedis = REDIS_VARS.filter((k) => forceSecrets || !have.has(k));
  if (missingRedis.length === 0) {
    REDIS_VARS.forEach((k) =>
      log({ step: `GitHub secret ${k}`, result: "reused" }),
    );
  } else {
    const env = pullProductionEnv();
    for (const k of REDIS_VARS) {
      if (!missingRedis.includes(k)) {
        log({ step: `GitHub secret ${k}`, result: "reused" });
        continue;
      }
      const v = env.get(k);
      if (!v) throw new Error(`Vercel production env has no value for ${k}.`);
      setGithubSecret(k, v);
      log({
        step: `GitHub secret ${k}`,
        result: have.has(k) ? "updated" : "created",
      });
    }
  }

  if (have.has("VERCEL_TOKEN")) {
    log({ step: "GitHub secret VERCEL_TOKEN", result: "reused" });
  } else {
    log({
      step: "GitHub secret VERCEL_TOKEN",
      result: "owner",
      note:
        "owner creates a Vercel token and stores it: gh secret set VERCEL_TOKEN --repo " +
        GITHUB_REPO,
    });
  }
}

/** Issue labels the workflows and the about page use. */
const LABELS: [string, string, string][] = [
  ["weekly-report", "1d76db", "Weekly ops report"],
  ["runway", "d93f0b", "A game has under 14 days scheduled"],
  ["daily-misses", "5319e7", "Rejected answers to triage"],
  ["missing-answer", "fbca04", "A player suggested a missing answer"],
];

function ensureLabels() {
  const have = new Set(
    run("gh", [
      "label",
      "list",
      "--repo",
      GITHUB_REPO,
      "--limit",
      "200",
      "--json",
      "name",
      "--jq",
      ".[].name",
    ])
      .split("\n")
      .filter(Boolean),
  );
  for (const [name, color, description] of LABELS) {
    if (have.has(name)) {
      log({ step: `GitHub label ${name}`, result: "reused" });
      continue;
    }
    run("gh", [
      "label",
      "create",
      name,
      "--repo",
      GITHUB_REPO,
      "--color",
      color,
      "--description",
      description,
    ]);
    log({ step: `GitHub label ${name}`, result: "created" });
  }
}

function main() {
  const p = ensureProject();
  checkNoGitLink(p);
  ensureNodeVersion(p);
  writeLocalLink(p);
  ensureRedisConnected(p);
  ensureGithubSecrets(p);
  ensureLabels();
  if (asJson)
    console.log(
      JSON.stringify(
        { project: { id: p.id, name: PROJECT, team: TEAM_SLUG }, steps },
        null,
        2,
      ),
    );
}

try {
  main();
} catch (e) {
  // stderr from vercel/gh never holds secret values; values only travel via stdin.
  console.error(`setup:infra failed: ${(e as Error).message.split("\n")[0]}`);
  process.exit(1);
}
