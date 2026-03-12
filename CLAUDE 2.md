# Kloudboard Frontend Development Guide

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
