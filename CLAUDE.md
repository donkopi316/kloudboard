# Kloudboard Frontend — CLAUDE.md

## Stack
Next.js 16 (App Router, Turbopack) | React 19 | TypeScript | Tailwind CSS | shadcn/ui | Supabase | React Hook Form + Zod

## Design System

**Style**: Modern SaaS — neutral palette, one accent (`primary` = `#2563EB`), 8px grid, generous white space.

| Token | Value |
|-------|-------|
| Border | `border-[#E4E7EB]` |
| Primary button | `bg-gray-900 text-white hover:bg-gray-800` |
| Input | `h-10 rounded-lg border-[#E4E7EB] bg-white px-3.5 py-2 text-sm shadow-sm` |
| Focus ring | `focus:ring-2 focus:ring-primary/20 focus:border-primary` |
| Placeholder | `placeholder:text-[#9CA3AF]` |
| Spacing | `space-y-4` vertical, `grid grid-cols-2 gap-3` two-col |

### Design Principles
1. **Restraint over decoration** — white space is a feature
2. **Typography carries hierarchy** — weight contrast, not color overload
3. **One accent color** — neutral palette first, then one confident moment
4. **8px grid** — tight gaps group related elements; generous gaps separate sections
5. **Accessibility** — WCAG AA contrast, focus indicators, semantic HTML, keyboard nav

### Component Rules

| Component | Rule |
|-----------|------|
| Button | Verb-first labels; one primary per section |
| Card | Shadow OR border, not both |
| Modal | Trap focus; X + Cancel + Escape to close; no keyboard hints (only global search uses those) |
| Form | Single column; labels above inputs; inline validation on blur |
| Toast | Auto-dismiss 4-6s; undo for destructive ops |
| Loading | Skeletons > spinners; show spinner only after 300ms |
| Empty state | Illustration + headline + CTA |
| Dropdown | 7+/-2 items; destructive actions last in red |

### Never Generate
- Modal inside modal (use drawer)
- Disabled submit with no explanation
- Spinners for predictable layouts
- Placeholder-only fields (always use visible labels)
- Equal-weight buttons
- Body text below 12px

## Code Patterns

### Forms (React Hook Form + Zod + Field)
```tsx
const schema = z.object({ name: z.string().min(1, "Required") });
type FormData = z.infer<typeof schema>;
const form = useForm<FormData>({ resolver: zodResolver(schema), defaultValues: { name: "" } });

<Controller name="name" control={form.control} render={({ field, fieldState }) => (
  <Field data-invalid={fieldState.invalid}>
    <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">Name</FieldLabel>
    <Input {...field} id={field.name} placeholder="Enter name" aria-invalid={fieldState.invalid} />
    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
  </Field>
)} />
```

### Modal Structure
```tsx
<Dialog open={isOpen} onOpenChange={onClose}>
  <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
    <DialogTitle className="sr-only">Title</DialogTitle>
    <DialogDescription className="sr-only">Description</DialogDescription>
    {/* Header */}
    <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
      <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
        <Icon className="h-4 w-4 text-gray-500" />
      </div>
      <div className="flex-1">
        <h2 className="text-lg font-semibold text-gray-900">Title</h2>
        <p className="text-sm text-gray-500">Subtitle</p>
      </div>
    </div>
    {/* Content */}
    <form onSubmit={form.handleSubmit(onSubmit)}>
      <div className="px-5 py-4 space-y-4">{/* fields */}</div>
      {/* Footer */}
      <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
        <Button type="submit" size="sm" className="bg-gray-900 text-white hover:bg-gray-800" disabled={loading}>
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Submit
        </Button>
      </div>
    </form>
  </DialogContent>
</Dialog>
```

### Select-or-Create Fields
```tsx
<CreatableCombobox
  options={items.map(i => ({ value: i.id, label: i.name }))}
  value={field.value} onValueChange={field.onChange} onCreate={handleCreate}
  placeholder="Select or create..." searchPlaceholder="Search or type to create..."
/>
```

## Critical Rules (NEVER violate)

1. **Never revert unrelated code** — When editing a file, ONLY change the lines relevant to the current task. Before saving, mentally diff against the current file to verify no other sections were modified. If you must rewrite a large section, re-read the file first and preserve all existing logic outside your change area.
2. **No dark theme** — Never add dark mode classes, `dark:` variants, or dark color schemes. Light mode only, always.
3. **Anti-AI aesthetic** — Avoid: rainbow gradients, excessive color variety, rounded-3xl on everything, generic hero sections with gradient text, emoji-heavy UI. Aspire to: Linear, Close.com, Vercel level design. Neutral palette, confident restraint.
4. **Frontend only** — Don't create API routes, database schemas, or backend logic unless explicitly asked. Focus on UI with mock/stub data.
5. **Git safety** — Never force push. Never reset hard. Always confirm before any destructive git operation. Losing code is unacceptable.
6. **Skeleton loading** — Use skeleton components (`components/skeletons/`) for page/section loads, never spinners. Only show inline spinners on buttons during form submission.

## Reference Apps (aspirational UI)
- **Linear** — project management polish, sidebar navigation
- **Frame.io** — video review UX, comment overlays
- **Close.com** — CRM simplicity, clean data tables

## Architecture Rules

1. **Shared types in `lib/types/` or `lib/csv/types.ts`** — never export data types from UI components
2. **Shared constants in types files** — no magic strings duplicated across files
3. **Pure data fetchers** — functions that call APIs should return data, not manage UI state (loading/error). Caller manages state.
4. **Guard refs** — always reset `importStartedRef`-style guards on ALL exit paths (reset, error, early return)
5. **Progress bars** — only count guaranteed steps. Variable-count passes show a label like "Finalizing..." at 100%.
6. **API calls** — use `apiFetch()` from `lib/api-client.ts`. Non-fatal API failures in batch operations: `try/catch` and continue.

## Workflow

1. **Plan first** — enter plan mode for non-trivial tasks (3+ steps or architectural decisions)
2. **Verify before done** — type-check (`tsc --noEmit`), test the flow, prove it works
3. **Fix bugs autonomously** — read logs, find root cause, fix. Don't ask for hand-holding.
4. **Self-correct** — after any correction, update `tasks/lessons.md` with the pattern
5. **Simplicity** — make every change as simple as possible. Only touch what's necessary.
6. **No laziness** — find root causes. No temporary fixes. Senior developer standards.
