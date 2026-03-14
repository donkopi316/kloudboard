"use strict";
/**
 * Post-build for AWS Amplify Hosting (Next.js SSR).
 *
 * Amplify expects: .../.next/server (normal Next output). Artifact baseDirectory must be `.next`.
 * Using only `.next/standalone` breaks: "Build output not found .../compute/default/.next/server"
 *
 * Next `output: "standalone"` still emits `.next/server` + `.next/static`; the `standalone/`
 * folder duplicates node_modules and is not what Amplify's compute bundle uses — delete it
 * to save ~100MB+ and stay under the 230MB artifact limit when possible.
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

if (!fs.existsSync(nextDir)) {
  console.error("[postbuild] .next missing — run next build first.");
  process.exit(1);
}

rm(path.join(nextDir, "cache"));
console.log("[postbuild] Removed .next/cache");

const standalone = path.join(nextDir, "standalone");
if (fs.existsSync(standalone)) {
  rm(standalone);
  console.log("[postbuild] Removed .next/standalone (Amplify uses .next/server; standalone only bloats artifact)");
}

const serverDir = path.join(nextDir, "server");
if (!fs.existsSync(serverDir) || !fs.statSync(serverDir).isDirectory()) {
  console.error("[postbuild] ERROR: .next/server missing.");
  process.exit(1);
}

console.log("[postbuild] OK — artifact baseDirectory: .next (server + static)");
