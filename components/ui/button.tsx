import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-200 disabled:pointer-events-none disabled:opacity-50 cursor-pointer [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-primary/90 active:opacity-90 shadow-[rgba(255,255,255,0.15)_0px_0.5px_0px_0px_inset,rgba(0,0,0,0.15)_0px_0px_0px_0.5px_inset,rgba(0,0,0,0.06)_0px_2px_4px]",
        success:
          "bg-emerald-500 text-white hover:bg-emerald-600 active:opacity-90 shadow-[rgba(255,255,255,0.15)_0px_0.5px_0px_0px_inset,rgba(0,0,0,0.15)_0px_0px_0px_0.5px_inset,rgba(0,0,0,0.06)_0px_2px_4px]",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90 active:opacity-90 shadow-[rgba(255,255,255,0.12)_0px_0.5px_0px_0px_inset,rgba(0,0,0,0.2)_0px_0px_0px_0.5px_inset,rgba(0,0,0,0.08)_0px_2px_4px]",
        outline:
          "bg-white hover:bg-gray-50 active:opacity-90 shadow-[rgba(0,0,0,0.06)_0px_0px_0px_1px,rgba(0,0,0,0.03)_0px_1px_3px]",
        secondary:
          "bg-gray-100 text-foreground hover:bg-gray-200/80 active:opacity-90",
        ghost: "hover:bg-gray-100/80 hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        dark: "bg-gray-900 text-white hover:bg-gray-800 active:opacity-90 shadow-[rgba(255,255,255,0.12)_0px_0.5px_0px_0px_inset,rgba(0,0,0,0.2)_0px_0px_0px_0.5px_inset,rgba(0,0,0,0.08)_0px_2px_4px]",
      },
      size: {
        default: "h-10 px-5 py-2",
        sm: "h-9 rounded-lg px-4 text-[13px]",
        lg: "h-11 rounded-lg px-8 text-base",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    const resolvedType = type ?? "button";

    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        suppressHydrationWarning
        // Ensure buttons don't default to submit and cause refreshes
        {...(!asChild && { type: resolvedType })}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
