Audit the current page/component for design system violations and fix them.

## Steps

1. **Identify the target**: If the user specified a file or component, use that. Otherwise, ask which page or component to audit.

2. **Read the file(s)** and check for these violations against the design system in CLAUDE.md:

### Button violations
- [ ] Non-standard button colors (should be `bg-gray-900 text-white hover:bg-gray-800` for primary)
- [ ] Equal-weight buttons (primary + secondary should have different visual weight)
- [ ] Missing verb-first labels

### Color/Theme violations
- [ ] Any `dark:` class usage (forbidden — light mode only)
- [ ] Non-standard border colors (should be `border-[#E4E7EB]`)
- [ ] Rainbow gradients or excessive color variety
- [ ] Non-standard placeholder colors (should be `placeholder:text-[#9CA3AF]`)

### Loading state violations
- [ ] Spinner components used for page/section loading (should be skeleton)
- [ ] Missing loading states entirely

### Component violations
- [ ] Modal inside modal (should use drawer)
- [ ] Shadow AND border on same card (pick one)
- [ ] Disabled submit with no explanation
- [ ] Placeholder-only fields without visible labels
- [ ] Body text below 12px

### Spacing violations
- [ ] Non-8px-grid spacing
- [ ] Missing `space-y-4` or equivalent vertical rhythm

3. **Fix all violations** found, making minimal changes to resolve each issue.

4. **Run `npx tsc --noEmit`** to verify no type errors were introduced.

5. **Report** what was found and fixed in a brief summary.

## Important
- Only fix design system violations — don't refactor or restructure code
- Preserve all existing functionality and logic
- Make the smallest possible changes to fix each violation
