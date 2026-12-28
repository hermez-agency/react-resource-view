import type { ReactNode } from "react"
import {
  BookOpenText,
  Clock,
  Inbox,
  PackageSearch,
  PenLine,
  ReceiptText,
  Send,
  type LucideIcon,
} from "lucide-react"
import { Badge } from "@/ui/badge"
import { Button } from "@/ui/button"

/**
 * What this application adds to a node of `workflowView()`: an icon and a
 * colour by tool, a footer with the model and the time taken, and the choice of
 * the model in the node's detail.
 */

/** A node as the view hands it over: with the fields of the application's own. */
export interface Step {
  id: string
  type: "prompt" | "if" | "switch"
  tool?: string
  model?: string
  took?: string
  [field: string]: unknown
}

const TOOLS: Record<string, { icon: LucideIcon; accent: string }> = {
  inbox: { icon: Inbox, accent: "var(--primary)" },
  orders: { icon: ReceiptText, accent: "var(--chart-2)" },
  delivery: { icon: PackageSearch, accent: "var(--chart-2)" },
  search: { icon: BookOpenText, accent: "var(--chart-2)" },
  write: { icon: PenLine, accent: "var(--primary)" },
  send: { icon: Send, accent: "var(--success)" },
}

const MODELS = ["Small", "Large"]

/** Nothing for an if or a switch: the view draws the icon of their type. */
export function stepIcon(step: Step): ReactNode {
  const Icon = TOOLS[step.tool ?? ""]?.icon

  return Icon && <Icon />
}

export function stepAccent(step: Step): string | undefined {
  return TOOLS[step.tool ?? ""]?.accent
}

export function stepFooter(step: Step): ReactNode {
  if (!step.model && !step.took) return null

  return (
    <>
      {step.model && <Badge variant="outline">{step.model}</Badge>}
      {step.took && (
        <span className="ml-auto flex items-center gap-1 tabular-nums">
          <Clock aria-hidden className="size-3" />
          {step.took}
        </span>
      )}
    </>
  )
}

/** The choice of the model, under the text of a prompt. */
export function StepSettings({
  node,
  readOnly,
  onChange,
}: {
  node: Step
  readOnly: boolean
  onChange: (patch: Record<string, unknown>) => void
}) {
  if (node.type !== "prompt") return null

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">Model</legend>
      {readOnly ? (
        <span className="text-sm">{node.model ?? "Default"}</span>
      ) : (
        <div className="flex gap-1">
          {MODELS.map((model) => (
            <Button
              key={model}
              type="button"
              size="sm"
              variant={node.model === model ? "secondary" : "ghost"}
              aria-pressed={node.model === model}
              onClick={() => onChange({ model })}
            >
              {model}
            </Button>
          ))}
        </div>
      )}
    </fieldset>
  )
}
