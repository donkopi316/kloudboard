Push a new frontend branch and create a PR with a backend implementation checklist.

## Steps

1. **Determine the next branch number**: Look at existing `frontend-N` branches (local + remote) and increment to the next number (e.g., `frontend-1` exists → create `frontend-2`).

2. **Pull latest from base branch**: Pull the latest changes from `feature/calendar-ui-improvements` (the main branch) before creating the new branch, to stay up to date.

3. **Create the new branch**: `git checkout -b frontend-N`

4. **Stage all real project files**: Add all modified and new files. **Exclude** macOS duplicate files (files with " 2" in the name, like `"page 2.tsx"`) — these are iCloud/macOS conflict artifacts and must never be committed.

5. **Commit**: Write a descriptive commit message summarizing all the changes in the batch. Follow the existing commit style (`feat: ...`). Include `Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>`.

6. **Push**: `git push -u origin frontend-N`

7. **Create a PR** targeting `feature/calendar-ui-improvements` with:
   - A short title summarizing the frontend batch
   - A **Summary** section with bullet points of what changed
   - A **Backend Implementation Checklist** section — a detailed, actionable checklist of every API endpoint, database table/column, service, or integration the backend developer needs to build to support the new frontend code. For each item include:
     - The endpoint method + path (e.g., `PATCH /api/users/profile-onboarding`)
     - Expected request body shape
     - Expected response shape
     - Which frontend file calls it
   - Replace any mock data references with notes about what real API should return
   - A **Files Changed** section listing key new/modified files grouped by feature area

8. **Return the PR URL** to the user.

## Important
- Always exclude macOS " 2" duplicate files from commits
- The base/target branch for PRs is always `feature/calendar-ui-improvements`
- Use `gh pr create` for PR creation
- Always pull before branching to avoid merge conflicts
