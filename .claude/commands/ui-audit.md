Run a comprehensive UI audit on all recently changed files.

## Steps

1. **Find all changed files**: Run `git diff --name-only HEAD` to get all modified files. If no uncommitted changes, use `git diff --name-only HEAD~1` for the last commit.

2. **Filter to UI files**: Only audit `.tsx` files in `components/` and `app/`.

3. **For each file, check ALL of the following** (spawn parallel subagents for speed if many files):

### Design System Compliance
- [ ] Button colors: primary must be `bg-gray-900 text-white hover:bg-gray-800`
- [ ] Border colors: must be `border-[#E4E7EB]`
- [ ] Input styling: `h-10 rounded-lg border-[#E4E7EB] bg-white px-3.5 py-2 text-sm shadow-sm`
- [ ] Focus rings: `focus:ring-2 focus:ring-primary/20 focus:border-primary`
- [ ] Placeholder color: `placeholder:text-[#9CA3AF]`
- [ ] No `dark:` classes anywhere
- [ ] No body text below 12px
- [ ] No spinner for page/section loading (use skeletons)
- [ ] Cards use shadow OR border, not both
- [ ] One primary button per section max
- [ ] Verb-first button labels

### Anti-AI Aesthetic
- [ ] No rainbow gradients or excessive color variety
- [ ] No gradient text (bg-clip-text + text-transparent)
- [ ] No overly rounded corners (rounded-3xl)
- [ ] No emoji in UI elements (unless explicitly part of feature)
- [ ] Typography hierarchy through font weight, not color overload
- [ ] Generous white space, not cramped layouts

### Component Quality
- [ ] Modals: trap focus, X + Cancel + Escape to close, no keyboard hints (except global search)
- [ ] Forms: single column, labels above inputs, visible labels (not placeholder-only)
- [ ] Loading states: skeleton components exist for the content layout
- [ ] Empty states: have illustration + headline + CTA
- [ ] Dropdowns: destructive actions last and in red
- [ ] Equal-weight button pairs are avoided

### Accessibility
- [ ] Interactive elements have visible focus indicators
- [ ] Images have alt text
- [ ] Semantic HTML (buttons are `<button>`, links are `<a>`)
- [ ] Color contrast meets WCAG AA (especially text on backgrounds)
- [ ] DialogTitle and DialogDescription present (even if sr-only)

### Regression Check
- [ ] Run `git diff HEAD -- <file>` for each file
- [ ] Verify changes are coherent (no unrelated code removals)
- [ ] Check that imports match actual usage (no unused imports, no missing imports)

4. **Run type check**: `npx tsc --noEmit` to verify no type errors exist.

5. **Generate a report** with:
   - Total files audited
   - Violations found (grouped by category)
   - Auto-fixable issues vs. manual review needed
   - Fix all auto-fixable issues immediately

6. **Fix all violations** that can be fixed without changing functionality.

## Important
- This is a read-heavy audit — read every file thoroughly before proposing changes
- Don't restructure or refactor code — only fix design system violations
- Preserve all existing functionality
- If unsure about a change, flag it for manual review instead of changing it
