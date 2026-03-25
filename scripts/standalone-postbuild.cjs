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

function walkRemoveMaps(dir) {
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
      else if (e.name.endsWith(".map")) {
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

const { freed, count } = walkRemoveMaps(nextDir);
console.log(
  "[postbuild] Stripped",
  count,
  "source map files (~" + Math.round(freed / 1024 / 1024) + " MB)",
);

const serverDir = path.join(nextDir, "server");
if (!fs.existsSync(serverDir) || !fs.statSync(serverDir).isDirectory()) {
  console.error("[postbuild] ERROR: .next/server missing.");
  process.exit(1);
}

console.log("[postbuild] OK — artifact baseDirectory: .next");
