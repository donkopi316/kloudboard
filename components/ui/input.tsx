import * as React from "react";

import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-10 w-full rounded-xl border border-gray-200/80 bg-gray-50/50 px-4 py-2 text-sm text-gray-900 transition-all duration-200 ring-offset-background file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-gray-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-primary/15 focus:border-primary/40 focus:shadow-[0_0_0_3px_rgba(37,99,235,0.06)] disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
