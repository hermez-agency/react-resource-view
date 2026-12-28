import type { ReactNode } from "react"
import { createPortal } from "react-dom"
import {
  createViewResource,
  workflowView,
  type WorkflowEdge,
  type WorkflowExtraNodeFieldsProps,
  type WorkflowNode,
  type WorkflowNodeData,
  type WorkflowNodeFrameProps,
} from "react-resource-view"
import { Clock, Languages, PenLine, Search, Send, X } from "lucide-react"
import { Badge } from "@/ui/badge"
import { Button } from "@/ui/button"

/** A node as this page stores it: `tool` and `took` are fields of its own. */
interface Step extends WorkflowNode {
  tool?: keyof typeof TOOLS
  took?: string
}

interface Flow {
  "@id": string
  "@type": string
  id: string
  name: string
  nodes: Step[]
  edges: WorkflowEdge[]
}

const TOOLS = {
  search: { icon: Search, accent: "var(--chart-2)", label: "Help centre" },
  write: { icon: PenLine, accent: "var(--primary)", label: "Editor" },
  translate: { icon: Languages, accent: "var(--chart-2)", label: "Translator" },
  send: { icon: Send, accent: "var(--success)", label: "Mailbox" },
}

const NODES: Step[] = [
  {
    id: "search",
    type: "prompt",
    title: "Find the articles",
    text: "Look for the help articles that answer the customer's message.",
    tool: "search",
    status: "done",
    took: "3 s",
  },
  {
    id: "draft",
    type: "prompt",
    title: "Draft an answer",
    text: "Write a reply from these articles, in a few sentences.",
    tool: "write",
    status: "done",
    took: "12 s",
  },
  {
    id: "check",
    type: "if",
    text: "Does it answer the question?",
    status: "done",
  },
  {
    id: "language",
    type: "switch",
    text: "Which language does the customer write in?",
    outputs: [
      { id: "fr", label: "French" },
      { id: "es", label: "Spanish" },
    ],
    status: "done",
  },
  {
    id: "ask",
    type: "prompt",
    title: "Ask for details",
    text: "Write the one question whose answer is missing.",
    tool: "write",
    status: "skipped",
  },
  {
    id: "french",
    type: "prompt",
    title: "Translate into French",
    text: "Keep the tone and the names of the buttons.",
    tool: "translate",
    status: "running",
  },
  {
    id: "spanish",
    type: "prompt",
    title: "Translate into Spanish",
    text: "Keep the tone and the names of the buttons.",
    tool: "translate",
    status: "skipped",
  },
  {
    id: "send",
    type: "prompt",
    title: "Send the reply",
    text: "Send it in the conversation, and close the ticket.",
    tool: "send",
    status: "pending",
  },
]

const EDGES: WorkflowEdge[] = [
  { id: "1", source: "search", target: "draft", output: "next" },
  { id: "2", source: "draft", target: "check", output: "next" },
  { id: "3", source: "check", target: "language", output: "yes" },
  { id: "4", source: "check", target: "ask", output: "no" },
  { id: "5", source: "language", target: "french", output: "fr" },
  { id: "6", source: "language", target: "spanish", output: "es" },
  { id: "7", source: "language", target: "send", output: "default" },
  { id: "8", source: "french", target: "send", output: "next" },
  { id: "9", source: "spanish", target: "send", output: "next" },
]

const flow = (id: string, name: string, nodes: Step[]): Flow => ({
  "@id": `/api/flows/${id}`,
  "@type": "Flow",
  id,
  name,
  nodes,
  edges: EDGES,
})

const toolOf = ({ tool }: WorkflowNodeData) => TOOLS[tool as keyof typeof TOOLS]

function nodeIcon(node: WorkflowNodeData): ReactNode {
  const Icon = toolOf(node)?.icon

  return Icon && <Icon />
}

const nodeAccent = (node: WorkflowNodeData) => toolOf(node)?.accent

function nodeFooter(node: WorkflowNodeData): ReactNode {
  const tool = toolOf(node)

  return (
    tool && (
      <>
        <Badge variant="outline">{tool.label}</Badge>
        {node.took ? (
          <span className="ml-auto flex items-center gap-1 tabular-nums">
            <Clock aria-hidden className="size-3" />
            {String(node.took)}
          </span>
        ) : null}
      </>
    )
  )
}

/** A field of the page's own, in the detail of a prompt. */
function ToolField({ node, readOnly, onChange }: WorkflowExtraNodeFieldsProps) {
  if (node.type !== "prompt") return null

  return (
    <fieldset disabled={readOnly} className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">Tool</legend>
      <div className="flex flex-wrap gap-1">
        {Object.entries(TOOLS).map(([tool, { icon: Icon, label }]) => (
          <Button
            key={tool}
            size="sm"
            variant={node.tool === tool ? "secondary" : "ghost"}
            aria-pressed={node.tool === tool}
            onClick={() => onChange({ tool })}
          >
            <Icon />
            {label}
          </Button>
        ))}
      </div>
    </fieldset>
  )
}

/** A frame of the page's own: a drawer over the right of the window. */
function NodeDrawer({
  title,
  description,
  icon,
  children,
  close,
  previous,
  next,
  frameRef,
}: WorkflowNodeFrameProps) {
  return createPortal(
    <aside
      ref={frameRef}
      aria-label={title}
      className="fixed inset-y-0 right-0 z-40 flex w-80 max-w-[85vw] flex-col gap-4 overflow-y-auto border-l bg-background p-5 shadow-lg"
    >
      <header className="flex items-start gap-3">
        {icon}
        <div className="min-w-0 flex-1">
          <p className="font-heading text-lg leading-6 font-semibold">{title}</p>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={close}>
          <X />
        </Button>
      </header>
      {children}
      <footer className="mt-auto flex justify-between gap-2 border-t pt-4">
        <Button variant="outline" disabled={!previous} onClick={previous?.open}>
          Previous
        </Button>
        <Button variant="outline" disabled={!next} onClick={next?.open}>
          Next
        </Button>
      </footer>
    </aside>,
    document.body
  )
}

export const flowsResource = createViewResource<Flow>("demo_flows", {
  name: "Flows",
  storage: {
    type: "local",
    seed: [
      flow("1", "Answer a message", NODES),
      flow(
        "2",
        "Answer a message, not run yet",
        NODES.map(({ status: _status, took: _took, ...node }) => node)
      ),
    ],
  },
  form: { inputs: { name: { label: "Name", required: true } } },
  views: {
    read: {
      components: {
        view: workflowView<Flow>({ nodeIcon, nodeAccent, nodeFooter }),
      },
    },
    update: {
      components: {
        view: workflowView<Flow>({
          nodeIcon,
          nodeAccent,
          nodeFooter,
          extraNodeFields: ToolField,
          nodeFrame: NodeDrawer,
        }),
      },
    },
  },
})
