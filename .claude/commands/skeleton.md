Replace spinner/loading states with skeleton loading components.

## Steps

1. **Identify the target**: If the user specified a file or component, use that. Otherwise, scan for spinner usage across the codebase.

2. **Find all loading states** in the target that use:
   - `<Loader2 />` or similar spinner components for page/section loading
   - `animate-spin` on non-button elements
   - Simple "Loading..." text
   - Conditional renders that show nothing while loading

3. **Check for existing skeletons** in `components/skeletons/` that match the target component's layout.

4. **Create or reuse skeleton components**:
   - If a matching skeleton exists in `components/skeletons/`, use it
   - If not, create one that mirrors the actual content layout using:
     - `h-N w-N rounded-md bg-gray-100 animate-pulse` for blocks
     - Match the real layout structure (same grid, flex, spacing)
     - Keep it simple — just gray blocks that match content shapes

5. **Replace** the spinner/loading state with the skeleton component.

6. **Exception**: Keep inline `<Loader2 />` spinners ONLY inside submit buttons during form submission — those are fine.

7. **Run `npx tsc --noEmit`** to verify no type errors.

## Important
- Skeleton naming convention: `components/skeletons/{feature}-skeleton.tsx`
- Skeletons should match the real content layout, not be generic
- Don't add skeleton delays (show immediately)
