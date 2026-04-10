"use strict";
/**
 * Post-build for AWS Amplify: keep artifact under ~230MB.
 * - Drop cache + standalone (if present)
 * - Strip all *.map (source maps still slip into server chunks — large)
 * - Remove dev-only / non-runtime dirs
 */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const nextDir = path.join(root, ".next");

function rm(p) {
  try {
    fs.rmSync(p, { recursive: true, force: true });
  } catch (_) {}
}

function walkRemoveByExt(dir, extensions) {
  let freed = 0;
  let count = 0;
  function walk(d) {
    let entries;
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (extensions.some((ext) => e.name.endsWith(ext))) {
        try {
          const st = fs.statSync(full);
          freed += st.size;
          count++;
          fs.unlinkSync(full);
        } catch (_) {}
      }
    }
  }
  walk(dir);
  return { freed, count };
}

if (!fs.existsSync(nextDir)) {
  console.error("[postbuild] .next missing — run next build first.");
  process.exit(1);
}

rm(path.join(nextDir, "cache"));
console.log("[postbuild] Removed .next/cache");

const standalone = path.join(nextDir, "standalone");
if (fs.existsSync(standalone)) {
  rm(standalone);
  console.log("[postbuild] Removed .next/standalone");
}

rm(path.join(nextDir, "types"));
rm(path.join(nextDir, "diagnostics"));

// Strip source maps (large, not needed at runtime)
const { freed, count } = walkRemoveByExt(nextDir, [".map"]);

// Strip per-route .nft.json traces inside server/app — Amplify only needs root-level
// next-server.js.nft.json and next-minimal-server.js.nft.json for SSR routing.
const serverAppDir = path.join(nextDir, "server", "app");
const { freed: nftFreed, count: nftCount } = walkRemoveByExt(
  serverAppDir,
  [".nft.json"],
);
if (nftCount > 0) {
  console.log(
    "[postbuild] Stripped",
    nftCount,
    "per-route .nft.json (~" + Math.round(nftFreed / 1024 / 1024) + " MB)",
  );
}
console.log(
  "[postbuild] Stripped",
  count,
  "files (~" + Math.round(freed / 1024 / 1024) + " MB)",
);

const serverDir = path.join(nextDir, "server");
if (!fs.existsSync(serverDir) || !fs.statSync(serverDir).isDirectory()) {
  console.error("[postbuild] ERROR: .next/server missing.");
  process.exit(1);
}

// Report directory sizes for debugging artifact size issues
function dirSize(dir) {
  let total = 0;
  function walk(d) {
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else try { total += fs.statSync(full).size; } catch {}
    }
  }
  walk(dir);
  return total;
}

const totalSize = dirSize(nextDir);
console.log("[postbuild] Total .next size: ~" + Math.round(totalSize / 1024 / 1024) + " MB");
try {
  const entries = fs.readdirSync(nextDir, { withFileTypes: true });
  for (const e of entries) {
    if (e.isDirectory()) {
      const s = dirSize(path.join(nextDir, e.name));
      if (s > 1024 * 1024) console.log("[postbuild]   " + e.name + "/: ~" + Math.round(s / 1024 / 1024) + " MB");
    }
  }
} catch {}

console.log("[postbuild] OK — artifact baseDirectory: .next");
