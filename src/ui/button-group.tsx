import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/ui/cn"
import { Separator } from "@/ui/separator"

const buttonGroupVariants = /* @__PURE__ */ cva(
  "flex w-fit items-stretch *:focus-visible:relative *:focus-visible:z-10 has-[>[data-slot=button-group]]:gap-2 [&>[data-slot=input-group][data-variant=outline],&>[data-variant=outline]~[data-slot=input-group],&>[data-slot=input-group]:has(~[data-variant=outline])]:border-border [&>[data-slot=select-trigger][data-variant=outline],&>[data-variant=outline]~[data-slot=select-trigger],&>[data-slot=select-trigger]:has(~[data-variant=outline])]:border-border [&>[data-slot=input-group]:has(:focus-visible)[data-variant=outline],&>[data-variant=outline]~[data-slot=input-group]:has(:focus-visible),&>[data-slot=input-group]:has(:focus-visible):has(~[data-variant=outline])]:border-ring [&>[data-slot=select-trigger]:focus-visible[data-variant=outline],&>[data-variant=outline]~[data-slot=select-trigger]:focus-visible,&>[data-slot=select-trigger]:focus-visible:has(~[data-variant=outline])]:border-ring [&>[data-slot=select-trigger]:last-of-type:has(~select[aria-hidden=true]:last-child)]:rounded-r-lg [&>[data-slot=select-trigger]:not([class*='w-'])]:w-fit [&>input]:flex-1 has-[>[data-variant=outline]]:[&>input]:border-border has-[>[data-variant=outline]]:[&>input:focus-visible]:border-ring",
  {
    variants: {
      orientation: {
        horizontal:
          "*:data-slot:rounded-r-none [&>[data-slot]:not(:has(~[data-slot]))]:rounded-r-lg! [&>[data-slot]:nth-child(n+2_of_[data-slot])]:rounded-l-none [&>[data-slot]:nth-child(n+2_of_[data-slot])]:border-l-0",
        vertical:
          "flex-col *:data-slot:rounded-b-none [&>[data-slot]:not(:has(~[data-slot]))]:rounded-b-lg! [&>[data-slot]:nth-child(n+2_of_[data-slot])]:rounded-t-none [&>[data-slot]:nth-child(n+2_of_[data-slot])]:border-t-0",
      },
    },
    defaultVariants: {
      orientation: "horizontal",
    },
  }
)

function ButtonGroup({
  className,
  orientation,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof buttonGroupVariants>) {
  return (
    <div
      role="group"
      data-slot="button-group"
      data-orientation={orientation}
      className={cn(buttonGroupVariants({ orientation }), className)}
      {...props}
    />
  )
}

function ButtonGroupText({
  className,
  render,
  ...props
}: useRender.ComponentProps<"div">) {
  return useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        className: cn(
          "flex items-center gap-2 rounded-lg border bg-muted px-2.5 text-sm font-medium [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4",
          className
        ),
      },
      props
    ),
    render,
    state: {
      slot: "button-group-text",
    },
  })
}

function ButtonGroupSeparator({
  className,
  orientation = "vertical",
  ...props
}: React.ComponentProps<typeof Separator>) {
  return (
    <Separator
      data-slot="button-group-separator"
      orientation={orientation}
      className={cn(
        "relative self-stretch bg-input data-[orientation=horizontal]:mx-px data-[orientation=horizontal]:w-auto data-[orientation=vertical]:my-px data-[orientation=vertical]:h-auto",
        className
      )}
      {...props}
    />
  )
}

export { ButtonGroup, ButtonGroupSeparator, ButtonGroupText, buttonGroupVariants }
