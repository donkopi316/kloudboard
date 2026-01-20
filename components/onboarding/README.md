# Onboarding Module

Modular, componentized onboarding flow following React best practices.

## Structure

```
/onboarding/
├── index.ts                          # Barrel export
├── types.ts                          # TypeScript types
├── config.ts                         # Configuration constants
├── utils.ts                          # Utility functions
├── icon-button.tsx                   # Reusable icon button component
├── onboarding-service.ts             # Business logic service
├── onboarding-header.tsx             # Header component
├── onboarding-footer.tsx             # Footer/navigation component
├── onboarding-modal-refactored.tsx   # Main orchestrator
├── use-onboarding-form.ts            # Form state hook
└── steps/                            # Individual step components
    ├── project-name-step.tsx
    ├── usage-type-step.tsx
    ├── team-size-step.tsx
    ├── tools-step.tsx
    ├── platforms-step.tsx
    ├── content-formats-step.tsx
    └── payment-method-step.tsx
```

## Key Improvements

### Before (710 lines in 1 file)
- ❌ Monolithic component
- ❌ Mixed concerns  
- ❌ Hard to test
- ❌ Difficult to modify

### After (17 files, avg ~50-100 lines each)
- ✅ Modular components
- ✅ Separation of concerns
- ✅ Easy to test
- ✅ Simple to extend

## File Breakdown

### Core Files (50-150 lines each)

**types.ts** (~50 lines)
- TypeScript interfaces
- Type definitions
- No business logic

**config.ts** (~120 lines)
- Static configuration
- Tool/platform/format options
- Custom SVG icons
- No state or logic

**utils.ts** (~40 lines)
- Icon retrieval
- Step validation
- Pure functions

**onboarding-service.ts** (~150 lines)
- Project creation logic
- Data transformation
- API calls
- Separate from UI

### Component Files (20-80 lines each)

**icon-button.tsx** (~40 lines)
- Reusable button with icon
- Single responsibility
- Highly reusable

**onboarding-header.tsx** (~35 lines)
- Header UI only
- Progress display
- No business logic

**onboarding-footer.tsx** (~50 lines)
- Navigation buttons
- Loading states
- No form logic

**use-onboarding-form.ts** (~35 lines)
- Form state management
- Custom hook pattern
- Reusable logic

### Step Components (30-80 lines each)

Each step component:
- Handles ONE step of the flow
- Receives props, renders UI
- No global state access
- Easy to test individually

**project-name-step.tsx** (~25 lines)
**usage-type-step.tsx** (~45 lines)
**team-size-step.tsx** (~35 lines)
**tools-step.tsx** (~65 lines)
**platforms-step.tsx** (~65 lines)
**content-formats-step.tsx** (~50 lines)
**payment-method-step.tsx** (~80 lines)

### Main Orchestrator

**onboarding-modal-refactored.tsx** (~170 lines)
- Coordinates all components
- Manages flow/navigation
- Still focused and readable

## Usage

```tsx
import { OnboardingModal } from "@/components/onboarding-modal";
// or
import { OnboardingModal } from "@/components/onboarding";

<OnboardingModal
  open={open}
  onClose={onClose}
  onComplete={handleComplete}
  isFirstProject={isFirstProject}
/>
```

## Benefits

### Maintainability
- Each file has ONE clear purpose
- Easy to find and fix issues
- Changes are isolated

### Testability
- Small units to test
- Mock dependencies easily
- Test steps independently

### Reusability
- IconButton used across steps
- Hooks can be reused
- Service methods are portable

### Developer Experience
- Quick to understand
- Easy to modify
- Clear file organization

### Performance
- Can lazy load steps
- Better code splitting
- Smaller initial bundle

## Best Practices Applied

✅ **Single Responsibility** - Each file does ONE thing  
✅ **DRY** - No code duplication  
✅ **Separation of Concerns** - UI/Logic/Data separated  
✅ **Composition** - Small components compose into larger ones  
✅ **Pure Functions** - Utils are side-effect free  
✅ **Custom Hooks** - Reusable stateful logic  
✅ **Service Layer** - Business logic separate from UI  
✅ **TypeScript** - Proper types throughout  
✅ **Barrel Exports** - Clean import paths  

## Extending

### Adding a New Step

1. Create `/steps/my-new-step.tsx`
2. Add step logic to main orchestrator
3. Update types if needed
4. Add config data if needed

### Adding New Configuration

1. Add to `config.ts`
2. Export the constant
3. Use in step components

### Modifying Service Logic

1. Edit `onboarding-service.ts`
2. Update types if needed
3. UI remains unchanged

## Comparison

| Metric | Before | After |
|--------|--------|-------|
| Total Lines | 710 | ~1000 (distributed) |
| Files | 1 | 17 |
| Avg Lines/File | 710 | ~60 |
| Max Lines/File | 710 | 170 |
| Testability | Hard | Easy |
| Maintainability | Low | High |
| Reusability | None | High |

## Next Steps

Consider:
- [ ] Add unit tests for each step
- [ ] Add E2E test for full flow
- [ ] Extract more reusable components
- [ ] Add error boundaries
- [ ] Add analytics tracking
