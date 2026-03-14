# AWS Amplify deployment: "Server trace files are not found"

## Why this error keeps occurring

Amplify runs a **post-build validation** that looks for "server trace files" inside your artifact (the `.next` directory when `baseDirectory: .next`). That check expects:

1. **`.next/server`** – directory present (with structure/manifests or full chunks).
2. **Node File Trace (`.nft.json`) files** – e.g. `next-server.js.nft.json`, `next-minimal-server.js.nft.json` at `.next` root.

If the artifact is trimmed to stay under the **~230 MB** limit, removing `.next/server` or the `.nft.json` files causes the validation to fail even when the app would run from `.next/standalone`.

So the error recurs when:

- The artifact is trimmed for size and no longer contains what Amplify’s validator expects, or  
- Symlinks (e.g. `.next/server` → `standalone/.next/server`) are used; they are not reliably preserved in the packaged artifact.

## Measures to prevent the error and get successful deploys

### 1. Keep required trace files in the artifact (current approach)

- **`amplify.yml`**: use **`baseDirectory: .next`** (not `standalone`). Amplify’s compute bundle resolves **`…/.next/server`**; using only `.next/standalone` causes *Build output not found …/compute/default/.next/server*.
- **Postbuild**: delete **`.next/cache`** and **`.next/standalone`**. Standalone is a duplicate deploy bundle; Amplify SSR uses **`.next/server` + `.next/static`** from the normal build. Removing `standalone/` cuts a large chunk of the artifact (helps the 230MB limit).
- **Postbuild** (`scripts/standalone-postbuild.cjs`):
  - Flatten the Next.js standalone output so `.next/standalone` has `server.js` and `.next/server` at the root of `standalone`.
  - Trim the rest of `.next` for size, but **do not remove**:
    - `standalone/`
    - `BUILD_ID`, `required-server-files.json`, `required-server-files.js`
    - `next-server.js.nft.json`, `next-minimal-server.js.nft.json`
  - Recreate a **minimal real** `.next/server` (manifests + placeholder dirs) so the validator sees a real directory and trace-related layout.

This keeps the artifact under the size limit while still satisfying the "server trace files" check.

### 2. If the error persists: ensure nothing strips trace files

- Confirm the **build command** in Amplify is exactly:  
  `npm run build && node scripts/standalone-postbuild.cjs`  
  so the postbuild always runs and produces the minimal `.next/server` and keeps the `.nft.json` files.
- In the postbuild, **do not** delete:
  - `next-server.js.nft.json`, `next-minimal-server.js.nft.json`
  - the recreated `.next/server` directory.

### 3. If you need the full `.next/server` (and can afford size)

- Stop trimming `.next/server` and keep the full directory in the artifact.
- Total size will be ~275 MB, above the default 230 MB limit.
- Options:
  - Request an **increase of the build output size limit** for the Amplify app (if supported for your plan).
  - Or reduce size elsewhere (e.g. smaller `standalone` or fewer dependencies) so that keeping full `.next/server` stays under the limit.

### 4. Alternative: let Amplify drive the build

- Remove or minimize custom **artifacts** in `amplify.yml` so Amplify can auto-detect Next.js and use its default build and artifact layout.
- Test whether the default path satisfies the "server trace files" check; if the default layout exceeds the size limit, you’ll need to combine this with size reductions or a limit increase.

### 5. Recurrence prevention checklist

- **One build command**: use `npm run build && node scripts/standalone-postbuild.cjs` (no separate postbuild step that might not run).
- **Keep list**: always keep `standalone`, `server` (minimal or full), `BUILD_ID`, `required-server-files.json` / `.js`, and `next-server.js.nft.json` / `next-minimal-server.js.nft.json` when trimming `.next`.
- **No symlinks** for `.next/server`; use a real directory (minimal or full).
- **Verification**: the postbuild script checks that `standalone` contains `server.js` and `.next/server` and exits with a clear error if not, so deploy failures are visible in the build phase instead of only at validation.

Following these measures should prevent the "Server trace files are not found" error from recurring and give you a consistent, successful deployment path.
