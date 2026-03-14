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
if (!fs.existsSync(standalone)) process.exit(0);

// Next.js may emit the app nested under a path (e.g. .next/standalone/Documents/.../app).
// Amplify expects server.js and server trace files at artifact root. Flatten if nested.
function findNestedApp(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const sub = path.join(dir, e.name);
    if (fs.existsSync(path.join(sub, "server.js"))) return sub;
    const deep = findNestedApp(sub);
    if (deep) return deep;
  }
  return null;
}
const nestedApp = findNestedApp(standalone);
if (nestedApp) {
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
  // Remove leftover empty parent dirs (e.g. Documents/Workspace/kloud-new)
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
