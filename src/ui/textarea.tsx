import * as React from "react"

import { cn } from "@/ui/cn"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "field-sizing-content min-h-24 w-full min-w-0 rounded-lg border bg-input/50 px-4 py-2 text-base transition-[color,box-shadow,background-color] outline-none placeholder:text-muted-foreground read-only:opacity-80 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 md:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
