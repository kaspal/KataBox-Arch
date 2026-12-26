import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-transparent text-sm font-[650] whitespace-nowrap transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // The one main action of an area.
        default: "bg-primary font-bold text-primary-foreground hover:bg-primary/88 active:translate-y-px",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive/30",
        // Everything else: a quiet fill. High contrast gives it a line.
        outline: "border-card-line bg-control text-foreground hover:bg-control-hover active:translate-y-px",
        secondary: "border-card-line bg-control text-foreground hover:bg-control-hover active:translate-y-px",
        ghost:
          "hover:bg-control hover:text-foreground",
        link: "text-primary-ink underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-[18px] has-[>svg]:px-4",
        xs: "h-7 gap-1 rounded-[9px] px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-9 gap-1.5 rounded-[11px] px-3.5 has-[>svg]:px-3",
        lg: "h-12 rounded-[15px] px-[22px] text-[15px] has-[>svg]:px-5",
        icon: "size-11",
        "icon-xs": "size-7 rounded-[9px] [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-9 rounded-[11px]",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
