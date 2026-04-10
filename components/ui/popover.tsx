"use client"

import * as React from "react"
import * as PopoverPrimitive from "@radix-ui/react-popover"

import { cn } from "@/lib/utils"
import { ClientOnly } from "@/components/ui/client-only"

const PopoverRoot = PopoverPrimitive.Root

const Popover = ({
  children,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Root>) => (
  <ClientOnly>
    <PopoverRoot {...props}>{children}</PopoverRoot>
  </ClientOnly>
)

const PopoverTrigger = PopoverPrimitive.Trigger

const PopoverAnchor = PopoverPrimitive.Anchor

type PopoverContentProps = React.ComponentPropsWithoutRef<
  typeof PopoverPrimitive.Content
> & {
  /** When set, the popover is rendered inside this node (e.g. dialog content) so modal dialogs do not block interaction. */
  container?: HTMLElement | null;
};

const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  PopoverContentProps
>(({ className, align = "center", sideOffset = 4, container, ...props }, ref) => (
  <PopoverPrimitive.Portal container={container ?? undefined}>
    <PopoverPrimitive.Content
      ref={ref}
      align={align}
      sideOffset={sideOffset}
      className={cn(
        "z-[220] w-72 rounded-xl bg-white p-4 text-popover-foreground outline-none border border-gray-200/80 shadow-[rgba(0,0,0,0.04)_0px_4px_8px,rgba(0,0,0,0.03)_0px_12px_40px]",
        className
      )}
      {...props}
    />
  </PopoverPrimitive.Portal>
))
PopoverContent.displayName = PopoverPrimitive.Content.displayName

export { Popover, PopoverTrigger, PopoverContent, PopoverAnchor }
