// Round 10 entry checker: validates the hand-posted list against the
// four pool posts chosen for this round, then emits a stable summary.
// The fourth post was added after the first submission showed that an
// earlier target sat outside the @makefunai pool.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const slug = "boost-x-daily-20261218-2000";
const code = "makefun-gazebo-binder-crab";
const handle = "anhaonb66";
const floor = 2130763312912814529n;
const targets = [
  ["2131609664681083027", "Swipefast"],
  ["2132629919830274265", "Token launch radar winners"],
  ["2133235348855734462", "Nimvo"],
  ["2131489503575740727", "WalletFeed"],
] as const;
const bot = process.env.MAKEFUN_BOT_DIR ?? "/bot";
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

function stop(why: string): never {
  console.error(`round10: ${why}`);
  process.exit(1);
}

for (const [id, name] of targets) {
  if (BigInt(id) < floor) stop(`${name} is below the pool floor`);
}
if (new Set(targets.map(([id]) => id)).size !== targets.length) {
  stop("targets repeat");
}

const raw = JSON.parse(readFileSync(join(bot, "POSTS.json"), "utf8"));
if (!Array.isArray(raw.posts) || raw.posts.length !== targets.length) {
  stop("POSTS.json must list exactly four posts");
}

const pattern = /^https:\/\/x\.com\/([A-Za-z0-9_]+)\/status\/(\d+)$/;
const posts = raw.posts.map((url: unknown, i: number) => {
  if (typeof url !== "string") stop(`post ${i + 1} is not a string`);
  const m = pattern.exec(url);
  if (!m) stop(`post ${i + 1} is not an X status URL`);
  if (m[1] !== handle) stop(`post ${i + 1} is not by @${handle}`);
  if (/^100000000000000000[1-4]$/.test(m[2])) {
    stop(`post ${i + 1} is still a placeholder`);
  }
  return { url, id: m[2], target: targets[i][0], targetName: targets[i][1] };
});

if (new Set(posts.map((p) => p.id)).size !== posts.length) {
  stop("posts repeat");
}

for (let i = 1; i < posts.length; i++) {
  if (BigInt(posts[i].id) <= BigInt(posts[i - 1].id)) {
    stop("posts must be oldest first");
  }
}

// Snowflake ids embed their creation time; recover the hand-posted gaps
// and refuse a burst that no person typing could have produced.
const gaps = posts.slice(1).map((p, i) =>
  Number((BigInt(p.id) - BigInt(posts[i].id)) >> 22n) / 1000,
);
for (const gap of gaps) {
  if (gap < 60) stop(`posting gap ${gap}s is implausibly fast`);
  if (gap > 3600) stop(`posting gap ${gap}s spans over an hour`);
}
const spanSeconds = gaps.reduce((sum, gap) => sum + gap, 0);

mkdirSync(out, { recursive: true });
writeFileSync(
  join(out, "POSTS.json"),
  JSON.stringify({ posts: posts.map((p) => p.url) }, null, 2) + "\n",
);
writeFileSync(
  join(out, "summary.json"),
  JSON.stringify({ slug, code, handle, gapsSeconds: gaps, spanSeconds, posts }, null, 2) + "\n",
);
console.log(`round10: ${posts.length} posts ready, code ${code}`);
