"use strict";
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");

// Remove .next/cache to reduce deploy size (not needed at runtime)
const cacheDir = path.join(root, ".next", "cache");
try {
  fs.rmSync(cacheDir, { recursive: true, force: true });
} catch (_) {}

// Standalone: copy public and .next/static into .next/standalone for deployment
const standalone = path.join(root, ".next", "standalone");
if (!fs.existsSync(standalone)) {
  console.log("[standalone-postbuild] .next/standalone not found, skipping.");
  process.exit(0);
}
// Remove cache inside standalone if present (keeps artifact under 230MB)
const standaloneCache = path.join(standalone, ".next", "cache");
try {
  if (fs.existsSync(standaloneCache)) {
    fs.rmSync(standaloneCache, { recursive: true, force: true });
  }
} catch (_) {}

// Find the app dir under standalone: must have server.js AND .next/server (excludes node_modules/next/...)
function findNestedApp(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const sub = path.join(dir, e.name);
    const hasServerJs = fs.existsSync(path.join(sub, "server.js"));
    const hasNextServer = fs.existsSync(path.join(sub, ".next", "server"));
    if (hasServerJs && hasNextServer) return sub;
    if (e.name !== "node_modules" && !e.name.startsWith(".")) {
      const deep = findNestedApp(sub);
      if (deep) return deep;
    }
  }
  return null;
}

// Find file/dir under dir (breadth-first). Skip node_modules and hidden dirs.
function findInTree(dir, name) {
  const queue = [dir];
  while (queue.length) {
    const current = queue.shift();
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const e of entries) {
      const full = path.join(current, e.name);
      if (e.name === name) return full;
      if (e.isDirectory() && !e.name.startsWith(".") && e.name !== "node_modules")
        queue.push(full);
    }
  }
  return null;
}

// Find .next/server under standalone (Next server trace output)
function findNextServerDir(dir) {
  const nextDir = path.join(dir, ".next");
  if (fs.existsSync(nextDir)) {
    const s = path.join(nextDir, "server");
    if (fs.existsSync(s) && fs.statSync(s).isDirectory()) return s;
  }
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    if (!e.isDirectory() || e.name.startsWith(".") || e.name === "node_modules") continue;
    const found = findNextServerDir(path.join(dir, e.name));
    if (found) return found;
  }
  return null;
}

const nestedApp = findNestedApp(standalone);
if (nestedApp) {
  console.log("[standalone-postbuild] Flattening nested app from:", path.relative(root, nestedApp));
  const moveToRoot = (name) => {
    const src = path.join(nestedApp, name);
    const dest = path.join(standalone, name);
    if (!fs.existsSync(src)) return;
    if (fs.existsSync(dest)) fs.rmSync(dest, { recursive: true, force: true });
    fs.renameSync(src, dest);
  };
  const mergeDir = (name) => {
    const src = path.join(nestedApp, name);
    const dest = path.join(standalone, name);
    if (!fs.existsSync(src)) return;
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    const entries = fs.readdirSync(src, { withFileTypes: true });
    for (const e of entries) {
      const s = path.join(src, e.name);
      const d = path.join(dest, e.name);
      if (e.isDirectory()) {
        if (fs.existsSync(d)) fs.rmSync(d, { recursive: true, force: true });
        fs.cpSync(s, d, { recursive: true });
      } else {
        fs.copyFileSync(s, d);
      }
    }
  };
  moveToRoot("server.js");
  mergeDir(".next");
  moveToRoot("node_modules");
  fs.rmSync(nestedApp, { recursive: true, force: true });
  let dir = path.dirname(nestedApp);
  while (dir !== standalone && fs.existsSync(dir)) {
    try {
      if (fs.readdirSync(dir).length === 0) {
        fs.rmdirSync(dir);
        dir = path.dirname(dir);
      } else break;
    } catch (_) {
      break;
    }
  }
}

// Fallback: ensure server.js and .next/server exist at artifact root (Amplify checks for "server trace files")
if (!fs.existsSync(path.join(standalone, "server.js"))) {
  const serverJs = findInTree(standalone, "server.js");
  if (serverJs && fs.statSync(serverJs).isFile()) {
    console.log("[standalone-postbuild] Copying server.js from:", path.relative(root, serverJs));
    fs.copyFileSync(serverJs, path.join(standalone, "server.js"));
  }
}
const standaloneNext = path.join(standalone, ".next");
const serverDir = path.join(standaloneNext, "server");
if (!fs.existsSync(serverDir)) {
  const foundServer = findNextServerDir(standalone);
  if (foundServer) {
    console.log("[standalone-postbuild] Copying .next/server from:", path.relative(root, foundServer));
    fs.mkdirSync(standaloneNext, { recursive: true });
    fs.cpSync(foundServer, serverDir, { recursive: true });
  } else {
    // Fallback: copy from project .next/server (e.g. when nested path differs on CI)
    const rootServer = path.join(root, ".next", "server");
    if (fs.existsSync(rootServer) && fs.statSync(rootServer).isDirectory()) {
      console.log("[standalone-postbuild] Copying .next/server from project .next/server");
      fs.mkdirSync(standaloneNext, { recursive: true });
      fs.cpSync(rootServer, serverDir, { recursive: true });
    }
  }
}

// Amplify looks for required-server-files.json in the artifact root (.next/standalone).
// Next.js generates it in .next/ during build; copy so deploy finds it and server can load it.
const requiredServerFiles = path.join(root, ".next", "required-server-files.json");
const destRoot = path.join(standalone, "required-server-files.json");
const destNext = path.join(standalone, ".next", "required-server-files.json");
fs.mkdirSync(path.join(standalone, ".next"), { recursive: true });
if (fs.existsSync(requiredServerFiles)) {
  fs.copyFileSync(requiredServerFiles, destRoot);
  fs.copyFileSync(requiredServerFiles, destNext);
} else {
  // Fallback so Amplify deploy finds the file (artifact root only; server uses .next/ when present).
  fs.writeFileSync(destRoot, JSON.stringify({ config: {} }));
}

const publicDir = path.join(root, "public");
if (fs.existsSync(publicDir)) {
  const dest = path.join(standalone, "public");
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(publicDir, dest, { recursive: true });
}

const staticDir = path.join(root, ".next", "static");
if (fs.existsSync(staticDir)) {
  const dest = path.join(standalone, ".next", "static");
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(staticDir, dest, { recursive: true });
}

// When baseDirectory is .next/standalone, Amplify validates this folder for Next SSR trace artifacts.
// Next emits .nft.json and manifests at project .next/ root only; copy every root file under ~2MB into standalone.
const nextRoot = path.join(root, ".next");
try {
  const rootEntries = fs.readdirSync(nextRoot, { withFileTypes: true });
  for (const e of rootEntries) {
    if (!e.isFile()) continue;
    const src = path.join(nextRoot, e.name);
    let size = 0;
    try {
      size = fs.statSync(src).size;
    } catch {
      continue;
    }
    if (size > 2 * 1024 * 1024) continue; // skip huge files
    const dest = path.join(standalone, e.name);
    if (fs.existsSync(dest)) continue; // e.g. required-server-files.json already written
    fs.copyFileSync(src, dest);
    console.log("[standalone-postbuild] Copied .next root -> standalone:", e.name);
  }
} catch (err) {
  console.warn("[standalone-postbuild] Trace manifest copy:", err.message);
}

// Amplify requires server.js and .next/server ("server trace files") at artifact root. Verify and fail build if missing.
const hasServerJs = fs.existsSync(path.join(standalone, "server.js"));
const hasServerDir = fs.existsSync(serverDir) && fs.statSync(serverDir).isDirectory();
if (!hasServerJs || !hasServerDir) {
  console.error("[standalone-postbuild] ERROR: Artifact root must contain server.js and .next/server for Amplify.");
  console.error("[standalone-postbuild] standalone root contents:", fs.readdirSync(standalone).join(", "));
  if (fs.existsSync(standaloneNext)) {
    console.error("[standalone-postbuild] standalone/.next contents:", fs.readdirSync(standaloneNext).join(", "));
  }
  process.exit(1);
}
console.log("[standalone-postbuild] OK: server.js and .next/server present at artifact root.");

// Artifact is now .next/standalone (see amplify.yml). Trimming root .next saves disk on build host
// but does not affect artifact size. Do not remove standalone/.next/server or standalone/.next/static.
const nextDir = path.join(root, ".next");
const keepInNext = [
  "standalone",
  "server",
  "static",
  "BUILD_ID",
  "required-server-files.json",
  "required-server-files.js",
  "next-server.js.nft.json",
  "next-minimal-server.js.nft.json",
];
try {
  const entries = fs.readdirSync(nextDir, { withFileTypes: true });
  for (const e of entries) {
    if (keepInNext.includes(e.name)) continue;
    const full = path.join(nextDir, e.name);
    fs.rmSync(full, { recursive: true, force: true });
    console.log("[standalone-postbuild] Trimmed from .next for artifact size:", e.name);
  }
  console.log("[standalone-postbuild] Kept .next/server and .next/static (required for runtime to serve pages).");
} catch (err) {
  console.warn("[standalone-postbuild] Trim step failed (non-fatal):", err.message);
}
