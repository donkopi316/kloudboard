# Kloudboard Frontend Development Guide

## Environment configuration for AI + Google Tasks

- **Meta Llama (chat → task parsing)**  
  - `OPENROUTER_API_KEY`: API key for the Meta Llama provider (currently used by `lib/llm/meta-llama.ts`).  
  - `OPENROUTER_BASE_URL` (optional): Override base URL for the OpenRouter-compatible endpoint. Defaults to `https://openrouter.ai/api/v1`.  
  - `META_LLAMAA_MODEL` (optional): Model name passed to `metaLlama(...)`; defaults to `meta-llama/llama-3.1-8b-instruct`.  
  - Used by: `app/api/parse-chat-task/route.ts` to power the **AI Generate Task** button in chat.

- **Google OAuth / Tasks (task sync)**  
  - `NEXT_PUBLIC_GOOGLE_CLIENT_ID`  
  - `NEXT_PUBLIC_GOOGLE_CLIENT_SECRET`  
  - `NEXT_PUBLIC_GOOGLE_REDIRECT_URI`  
  - These are already required for Calendar; they are also used in `app/api/projects/[projectId]/tasks/from-chat/route.ts` to create Google Tasks based on chat-generated tasks.
  - Backend stores the user's `google_refresh_token` in the `users` table. If a refresh token is missing or invalid, Google Task creation is skipped and the UI shows a partial-sync warning.

Ensure these env vars are available in both local `.env.local` and the deployed environment; without them, chat-based task generation will fall back to a simple heuristic and/or skip Google Task creation.

## Form Components Convention

When creating forms in modals or pages, always use React Hook Form with Zod validation and the shadcn Field components for consistent UI.

### Required Pattern

```tsx
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

// 1. Define Zod schema
const formSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Invalid email"),
  // ... other fields
});

type FormData = z.infer<typeof formSchema>;

// 2. Initialize form with useForm
const form = useForm<FormData>({
  resolver: zodResolver(formSchema),
  defaultValues: {
    name: "",
    email: "",
  },
});

// 3. Use Controller with Field components for each input
<Controller
  name="name"
  control={form.control}
  render={({ field, fieldState }) => (
    <Field data-invalid={fieldState.invalid}>
      <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
        Name
      </FieldLabel>
      <Input
        {...field}
        id={field.name}
        placeholder="Enter name"
        aria-invalid={fieldState.invalid}
      />
      {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
    </Field>
  )}
/>
```

### Available Field Components

- `Field` - Wrapper with `data-invalid` prop for styling
- `FieldLabel` - Label element
- `FieldDescription` - Help text below input
- `FieldError` - Error message display
- `FieldContent` - For horizontal layouts
- `FieldSet` - Group of related fields
- `FieldLegend` - Legend for fieldsets
- `FieldGroup` - Container for multiple fields
- `FieldTitle` - Title for complex layouts

### Modal Structure

All modals should follow this consistent structure:

```tsx
<Dialog open={isOpen} onOpenChange={onClose}>
  <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
    <DialogTitle className="sr-only">Modal Title</DialogTitle>
    <DialogDescription className="sr-only">Modal description</DialogDescription>

    {/* Header */}
    <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
      <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
        <IconComponent className="h-4 w-4 text-gray-500" />
      </div>
      <div className="flex-1">
        <h2 className="text-lg font-semibold text-gray-900">Modal Title</h2>
        <p className="text-sm text-gray-500">Subtitle or description</p>
      </div>
    </div>

    {/* Form Content */}
    <form onSubmit={form.handleSubmit(onSubmit)}>
      <div className="px-5 py-4 space-y-4">
        {/* Form fields here */}
      </div>

      {/* Footer */}
      <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center gap-4">
        <div className="flex items-center gap-4 text-xs text-gray-500">
          <span className="flex items-center gap-1.5">
            <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#E4E7EB] font-mono text-[10px]">Tab</kbd>
            <span>Navigate</span>
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#E4E7EB] font-mono text-[10px]">↵</kbd>
            <span>Submit</span>
          </span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={loading}>
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Submit
          </Button>
        </div>
      </div>
    </form>
  </DialogContent>
</Dialog>
```

### Creatable Combobox

For category/payment method type fields where users can select OR create new items:

```tsx
import { CreatableCombobox } from "@/components/ui/creatable-combobox";

<Controller
  name="category_id"
  control={form.control}
  render={({ field, fieldState }) => (
    <Field data-invalid={fieldState.invalid}>
      <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
        Category
      </FieldLabel>
      <CreatableCombobox
        options={categories.map(c => ({ value: c.id, label: c.name }))}
        value={field.value}
        onValueChange={field.onChange}
        onCreate={createCategory}
        placeholder="Select or create..."
        searchPlaceholder="Search or type to create..."
      />
      {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
    </Field>
  )}
/>
```

## UI Styling Conventions

### Border Colors
- Use `border-[#E4E7EB]` for consistent light gray borders

### Input Styling
- Inputs use: `h-10 rounded-lg border-[#E4E7EB] bg-white px-3.5 py-2 text-sm shadow-sm`
- Focus state: `focus:ring-2 focus:ring-primary/20 focus:border-primary`
- Placeholder: `placeholder:text-[#9CA3AF]`

### Layout Grid
- Two-column layouts: `grid grid-cols-2 gap-3`
- Vertical spacing: `space-y-4`

## Workflow Orchestration

### 1. Plan Node Default
- Enter plan mode for ANY non-trivial task (3+ steps or architectural decisions)
- If something goes sideways, STOP and re-plan immediately - don't keep pushing
- Use plan mode for verification steps, not just building
- Write detailed specs upfront to reduce ambiguity

### 2. Subagent Strategy
- Use subagents liberally to keep main context window clean
- Offload research, exploration, and parallel analysis to subagents
- For complex problems, throw more compute at it via subagents
- One tack per subagent for focused execution

### 3. Self-Improvement Loop
- After ANY correction from the user: update `tasks/lessons.md` with the pattern
- Write rules for yourself that prevent the same mistake
- Ruthlessly iterate on these lessons until mistake rate drops
- Review lessons at session start for relevant project

### 4. Verification Before Done
- Never mark a task complete without proving it works
- Diff behavior between main and your changes when relevant
- Ask yourself: "Would a staff engineer approve this?"
- Run tests, check logs, demonstrate correctness

### 5. Demand Elegance (Balanced)
- For non-trivial changes: pause and ask "is there a more elegant way?"
- If a fix feels hacky: "Knowing everything I know now, implement the elegant solution"
- Skip this for simple, obvious fixes - don't over-engineer
- Challenge your own work before presenting it

### 6. Autonomous Bug Fixing
- When given a bug report: just fix it. Don't ask for hand-holding
- Point at logs, errors, failing tests - then resolve them
- Zero context switching required from the user
- Go fix failing CI tests without being told how

## Task Management

1. **Plan First**: Write plan to `tasks/todo.md` with checkable items
2. **Verify Plan**: Check in before starting implementation
3. **Track Progress**: Mark items complete as you go
4. **Explain Changes**: High-level summary at each step
5. **Document Results**: Add review section to `tasks/todo.md`
6. **Capture Lessons**: Update `tasks/lessons.md` after corrections

## Core Principles

- **Simplicity First**: Make every change as simple as possible. Impact minimal code.
- **No Laziness**: Find root causes. No temporary fixes. Senior developer standards.
- **Minimal Impact**: Changes should only touch what's necessary. Avoid introducing bugs.
