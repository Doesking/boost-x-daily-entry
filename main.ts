import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";

const BOT_DIR = process.env.MAKEFUN_BOT_DIR || "/bot";
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const MAX_POSTS = 4;
const POST_URL = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/(\d{1,19})$/;

const problems: string[] = [];

let raw: string;
try {
  raw = readFileSync(join(BOT_DIR, "POSTS.json"), "utf8");
} catch (err) {
  problems.push(`cannot read POSTS.json from ${BOT_DIR}: ${(err as Error).message}`);
  raw = "";
}

let posts: unknown;
if (raw) {
  try {
    posts = JSON.parse(raw);
  } catch (err) {
    problems.push(`POSTS.json is not valid JSON: ${(err as Error).message}`);
  }
}

const urls = Array.isArray((posts as { posts?: unknown })?.posts)
  ? ((posts as { posts: unknown[] }).posts)
  : [];
if (problems.length === 0) {
  if (!Array.isArray((posts as { posts?: unknown })?.posts)) {
    problems.push("POSTS.json must be an object with a \"posts\" array");
  } else if (urls.length < 1) {
    problems.push(`"posts" needs at least 1 address, found ${urls.length}`);
  } else if (urls.length > MAX_POSTS) {
    problems.push(`"posts" holds at most ${MAX_POSTS} addresses, found ${urls.length}`);
  }
}

const handles = new Set<string>();

urls.forEach((u, i) => {
  const where = `"posts"[${i}]`;
  if (typeof u !== "string") {
    problems.push(`${where} is not a string`);
    return;
  }
  const m = POST_URL.exec(u);
  if (!m) {
    problems.push(`${where} is not an https://x.com/<handle>/status/<id> address: ${u}`);
    return;
  }
  handles.add(m[1]);
});

if (handles.size > 1) {
  problems.push(`every post must come from one X account, found ${handles.size}: ${[...handles].join(", ")}`);
}

// Name the address that repeats, not just that one does: an entry with 4 posts is only readable if the
// duplicate is pointed at, and the same status id seen twice scores the same post twice.
const seen = new Map<string, number>();
urls.forEach((u, i) => {
  if (typeof u !== "string") return;
  const m = POST_URL.exec(u);
  if (!m) return;
  const first = seen.get(m[2]);
  if (first !== undefined) {
    problems.push(`status ${m[2]} appears in "posts"[${first}] and "posts"[${i}]`);
  } else {
    seen.set(m[2], i);
  }
});

if (problems.length > 0) {
  console.error("POSTS.json is not an entry yet:");
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

mkdirSync(OUT_DIR, { recursive: true });
const payload = JSON.stringify({ posts: urls }, null, 2) + "\n";
writeFileSync(join(OUT_DIR, "POSTS.json"), payload);
