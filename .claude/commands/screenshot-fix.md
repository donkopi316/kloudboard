Compare the attached screenshot to the design system and fix visual issues.

## Steps

1. **Examine the screenshot** the user has provided. Identify:
   - Which page/component is shown
   - What looks "off" or "AI-generic"

2. **Read the corresponding source file(s)** for the component shown in the screenshot.

3. **Identify issues** by comparing against:
   - The design system tokens in CLAUDE.md (borders, buttons, inputs, spacing)
   - The reference apps aesthetic (Linear, Close.com, Vercel)
   - Common "AI-generic" patterns to eliminate:
     - Too many colors or gradients
     - Overly rounded corners (rounded-3xl)
     - Generic hero layouts with gradient text
     - Excessive iconography or emoji
     - Inconsistent spacing
     - Too much visual "noise"

4. **Fix the issues** with minimal, targeted changes. Prioritize:
   - Consistent border colors (`border-[#E4E7EB]`)
   - Proper button styling (`bg-gray-900 text-white hover:bg-gray-800`)
   - Clean white space and 8px grid alignment
   - Typography hierarchy through weight, not color
   - Removing decorative noise

5. **Report** what was changed and why, briefly.

## Important
- Only change what's visually wrong — don't restructure or refactor
- When in doubt, go simpler/more minimal — restraint over decoration
- If the user mentions a reference app or screenshot to match, prioritize that aesthetic
