import { memo, MouseEvent, useId } from "react"
import { TriangleAlert } from "lucide-react"
import { translate } from "react-mini-i18n"
import { cn } from "@/ui/cn"
import {
  GraphNode,
  nodeWidth,
  WorkflowNodeStatus,
} from "@/views/workflow/workflowGraph"
import type { LinkState } from "@/views/workflow/workflowLinks"
import {
  NODE_TYPES,
  NodeBadge,
  nodeExcerpt,
  NodeFooter,
  NodeLook,
  nodeSummary,
  outputLabel,
  NODE_BORDER,
  SOLID_CARD,
  STATUS_BORDERS,
  StatusLabel,
} from "@/views/workflow/nodeText"

/** What an output looks like, by what became of its link. */
const OUTPUT_STATES: Record<LinkState, string> = {
  taken: "border-success text-success",
  active: "border-info text-info",
  ignored: "border-dashed text-muted-foreground/70",
}

export interface CardOutput {
  id: string
  linked: boolean
  state?: LinkState
  /** Picked, and waiting for the node to link to. */
  picked: boolean
}

interface Props {
  node: GraphNode
  /** Its place in the steps, from 1. */
  number: number
  look?: NodeLook
  status?: WorkflowNodeStatus
  warnings: string[]
  outputs: CardOutput[]
  /** Its detail is shown. */
  opened: boolean
  /** Its detail is shown, or it is selected with others. */
  selected: boolean
  /** Another node's output is being linked: this one can receive it. */
  target: boolean
  readOnly: boolean
  /** `byKeyboard`: chosen without a pointer; `extend`: added to the selection. */
  onChoose: (id: string, byKeyboard: boolean, extend: boolean) => void
  onFocus: (id: string) => void
  onOutput: (id: string, output: string) => void
}

/**
 * One node of the graph. Drawn again only when something of it changes: a graph
 * of fifty is moved and zoomed without drawing any.
 */
export const WorkflowNodeCard = memo(function WorkflowNodeCard({
  node,
  number,
  look,
  status,
  warnings,
  outputs,
  opened,
  selected,
  target,
  readOnly,
  onChoose,
  onFocus,
  onOutput,
}: Props) {
  const id = useId()
  const excerpt = nodeExcerpt(node)
  const branches = node.type !== "prompt"

  // The button is what the keyboard reaches; a pointer has the whole card, but
  // for what the application made clickable in the footer.
  const handleClick = (event: MouseEvent) => {
    const { target: clicked } = event
    if (
      (clicked as HTMLElement).closest(
        "a, button, input, select, textarea, label, [role=button]"
      )
    )
      return
    onChoose(node.id, false, event.shiftKey)
  }

  return (
    <div
      data-node-id={node.id}
      data-type={node.type}
      data-selected={selected || undefined}
      onClick={handleClick}
      className={cn(
        "absolute cursor-pointer rounded-xl text-card-foreground shadow-sm outline-offset-3 outline-ring transition-[border-color,box-shadow] duration-150 hover:border-muted-foreground/60 hover:shadow-md has-[>button:focus-visible]:outline-2 motion-reduce:transition-none",
        SOLID_CARD,
        NODE_BORDER,
        status && STATUS_BORDERS[status],
        warnings.length > 0 && "border-warning/70",
        target && "hover:border-ring hover:ring-3 hover:ring-ring/30",
        selected && "border-ring ring-3 ring-ring/30 hover:border-ring"
      )}
      style={{
        left: node.position.x,
        top: node.position.y,
        width: nodeWidth(node),
      }}
    >
      {status === "running" && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1.5 animate-pulse rounded-2xl border-2 border-info/50 motion-reduce:animate-none"
        />
      )}
      <button
        type="button"
        data-node-card
        aria-haspopup="dialog"
        aria-expanded={opened}
        aria-labelledby={`${id}-title ${id}-type ${id}-state`}
        aria-describedby={excerpt ? `${id}-excerpt` : undefined}
        // A click without a pointer comes with no count.
        onClick={(event) => onChoose(node.id, event.detail === 0, event.shiftKey)}
        onFocus={() => onFocus(node.id)}
        className={cn(
          "flex w-full cursor-pointer flex-col gap-2 rounded-xl p-3 text-left outline-none",
          branches && !look?.footer && "pb-5"
        )}
      >
        <span className="flex w-full items-start gap-2.5">
          <NodeBadge type={node.type} look={look} />
          <span className="min-w-0 flex-1">
            <span
              id={`${id}-title`}
              className={cn(
                "text-sm leading-5 font-semibold break-words",
                branches ? "line-clamp-3" : "line-clamp-2"
              )}
            >
              {nodeSummary(node)}
            </span>
            <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span id={`${id}-type`} className="truncate">
                {number}. {NODE_TYPES[node.type].label()}
              </span>
              <span
                id={`${id}-state`}
                className="flex shrink-0 items-center gap-1.5"
              >
                {selected && !opened && (
                  <span className="sr-only">{translate("Selected")}</span>
                )}
                {status && <StatusLabel status={status} />}
                {warnings.length > 0 && (
                  <span
                    role="img"
                    aria-label={warnings.join(", ")}
                    title={warnings.join("\n")}
                    className="text-warning"
                  >
                    <TriangleAlert className="size-4" />
                  </span>
                )}
              </span>
            </span>
          </span>
        </span>
        {excerpt && (
          <span
            id={`${id}-excerpt`}
            className="line-clamp-2 text-xs leading-4 break-words text-muted-foreground"
          >
            {excerpt}
          </span>
        )}
      </button>
      <NodeFooter
        look={look}
        className={cn("border-t px-3 py-2", branches && "pb-4")}
      />
      <div data-outputs className="absolute inset-x-0 top-full flex h-0">
        {outputs.map((output) => (
          <span
            key={output.id}
            className="flex min-w-0 flex-1 justify-center px-0.5"
          >
            <Output
              output={output}
              name={outputLabel(node, output.id)}
              number={number}
              labelled={branches}
              readOnly={readOnly}
              onPick={() => onOutput(node.id, output.id)}
            />
          </span>
        ))}
      </div>
    </div>
  )
})

/** Where a link leaves: named on a branch, a plain dot under a prompt. */
function Output({
  output,
  name,
  number,
  labelled,
  readOnly,
  onPick,
}: {
  output: CardOutput
  name: string
  number: number
  labelled: boolean
  readOnly: boolean
  onPick: () => void
}) {
  const looks = cn(
    "relative flex h-6 max-w-full min-w-0 -translate-y-1/2 items-center rounded-md px-1.5 text-xs font-medium text-muted-foreground",
    SOLID_CARD,
    NODE_BORDER,
    !output.linked && "border-dashed",
    output.state && OUTPUT_STATES[output.state]
  )

  if (readOnly) {
    return labelled ? (
      <span data-output={output.id} title={name} className={looks}>
        <span className="truncate">{name}</span>
      </span>
    ) : null
  }

  return (
    <button
      type="button"
      data-output={output.id}
      aria-pressed={output.picked}
      aria-label={translate("Link “{{output}}” of step {{number}}", {
        output: name,
        number,
      })}
      title={name}
      onClick={onPick}
      className={cn(
        "cursor-crosshair outline-none",
        labelled
          ? cn(
              looks,
              "transition-colors hover:border-ring hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
              output.picked &&
                "border-ring from-accent to-accent text-accent-foreground"
            )
          : "group/output relative grid size-7 shrink-0 -translate-y-1/2 place-items-center"
      )}
    >
      {labelled ? (
        <span className="truncate">{name}</span>
      ) : (
        <span
          className={cn(
            "size-3 rounded-full border-2 border-muted-foreground transition-[scale,border-color,background-color] group-hover/output:scale-125 group-hover/output:border-ring group-focus-visible/output:border-ring group-focus-visible/output:ring-3 group-focus-visible/output:ring-ring/50 motion-reduce:transition-none",
            output.linked ? "bg-muted-foreground" : "bg-card",
            output.picked && "border-ring bg-ring"
          )}
        />
      )}
    </button>
  )
}
