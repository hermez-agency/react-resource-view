import { FC, KeyboardEvent, useEffect, useRef, useState } from "react"
import { ActionList, FormElement, FormInterface } from "react-data-form"
import { translate, Trans } from "react-mini-i18n"
import { ListOrdered, Redo2, TriangleAlert, Undo2, Workflow } from "lucide-react"
import { Button } from "@/ui/button"
import { cn } from "@/ui/cn"
import { LoadError } from "@/components/LoadError"
import useFormByResource from "@/hook/useFormByResource"
import useCurrentViewResourceContext from "@/provider/useCurrentViewResourceContext"
import getFormByCurrentResourceContext from "@/views/update/getFormByCurrentResourceContext"
import { useIsMobile } from "@/internal/browser/useIsMobile"
import { useGraphHistory } from "@/views/workflow/useGraphHistory"
import {
  addNode,
  connect,
  diagnose,
  Graph,
  GraphNode,
  GraphProblems,
  nodeData,
  orderNodes,
  readGraph,
  readStatuses,
  removeNode,
  updateNode,
  WorkflowNodeData,
  WorkflowNodeType,
  writeGraph,
} from "@/views/workflow/workflowGraph"
import {
  NODE_TYPES,
  NodeBadge,
  NodeLook,
  nodeProblems,
  nodeSummary,
} from "@/views/workflow/nodeText"
import { useAvailableHeight } from "@/views/workflow/useAvailableHeight"
import { WorkflowCanvas } from "@/views/workflow/WorkflowCanvas"
import { WorkflowSteps } from "@/views/workflow/WorkflowSteps"
import {
  WorkflowNodeActions,
  WorkflowNodeFields,
} from "@/views/workflow/WorkflowNodeFields"
import { WorkflowNodePanel } from "@/views/workflow/WorkflowNodePanel"
import type {
  WorkflowNodeFrameProps,
  WorkflowViewOptions,
} from "@/views/workflow/workflowView"

const NO_PROBLEMS: GraphProblems = {
  isolated: [],
  unconnected: [],
  loop: [],
  starts: [],
}

/**
 * What a key pressed in a list, a menu or a window of its own closes first,
 * before the detail it was opened from.
 */
const OPENED_ABOVE =
  '[aria-expanded="true"][aria-haspopup]:not([data-node-id] *), [role="listbox"], [role="menu"], [role="dialog"], [role="alertdialog"]'

/** The toolbar saves: the form draws no button of its own. */
const NoSubmit = () => null

export function WorkflowRecordView({ options }: { options: WorkflowViewOptions }) {
  const currentResource = useCurrentViewResourceContext()

  // As the edit view does: drawn once the record the provider loads is there.
  const waitsForRecord =
    (!!currentResource.id || !!currentResource.resource.singleton) &&
    !currentResource.defaultData &&
    !currentResource.data &&
    currentResource.isLoading
  if (waitsForRecord) return null

  return <WorkflowEditor options={options} />
}

function WorkflowEditor({ options }: { options: WorkflowViewOptions }) {
  const currentResource = useCurrentViewResourceContext()
  const readOnly = currentResource.resourceAction === ActionList.read
  const item = currentResource.defaultData ?? currentResource.data ?? undefined
  const history = useGraphHistory(() => readGraph(item, options))
  const { graph, change } = history
  // The statuses are the application's: read off the item, never edited.
  const statuses = readStatuses(item, options)

  const baseForm = getFormByCurrentResourceContext(currentResource) as FormInterface
  const { [options.nodesField ?? "nodes"]: _nodes, ...others } = (baseForm.inputs ??
    {}) as Record<string, any>
  const { [options.edgesField ?? "edges"]: _edges, ...inputs } = others
  const submitted = useRef<Graph>(graph)

  const formContext = useFormByResource({
    currentResource,
    data: item,
    form: {
      ...baseForm,
      inputs,
      components: { ...baseForm.components, formSubmitAction: NoSubmit },
    } as FormInterface,
    onSubmit: (data: object) => {
      submitted.current = graph

      return { ...data, ...writeGraph(graph, options, statuses) }
    },
    onUpdated: () => history.markSaved(submitted.current),
  })

  // The record read again — a realtime push, a reload — replaces the graph,
  // unless the reader has changes of their own in it.
  const readRef = useRef(item)
  const { reload } = history
  useEffect(() => {
    if (item === readRef.current) return
    readRef.current = item
    reload(readGraph(item, options))
  }, [item, options, reload])

  /** The node shown, and where its detail takes the focus when it opens. */
  const [opened, setOpened] = useState<{ id: string; focus?: "frame" | "field" }>()
  const selected = graph.nodes.find((node) => node.id === opened?.id)
  /** The frame of the detail, as an element: what covers the graph. */
  const [frame, setFrame] = useState<HTMLElement | null>(null)
  const isMobile = useIsMobile()
  const [chosenMode, setMode] = useState<"graph" | "steps">()
  const mode = chosenMode ?? (isMobile ? "steps" : "graph")
  const root = useRef<HTMLDivElement>(null)
  const canvasArea = useRef<HTMLDivElement>(null)
  useAvailableHeight(canvasArea, mode)

  const open = (id: string, focus?: "frame" | "field") => setOpened({ id, focus })

  /** Closes the detail; the focus goes back to its node, not to the page. */
  const left = useRef<string>(undefined)
  const close = () => {
    left.current = opened?.id
    setOpened(undefined)
  }
  useEffect(() => {
    const id = left.current
    left.current = undefined
    if (opened || !id) return
    const nodes = canvasArea.current?.querySelectorAll<HTMLElement>("[data-node-id]")
    Array.from(nodes ?? [])
      .find((node) => node.dataset.nodeId === id)
      ?.querySelector("button")
      ?.focus({ preventScroll: true })
  }, [opened])

  // A frame of the application's takes the focus its own way.
  const ownFrame = !options.nodeFrame
  useEffect(() => {
    if (!frame || !ownFrame || !opened?.focus) return
    const field =
      opened.focus === "field" && frame.querySelector<HTMLElement>("input, textarea")
    ;(field || frame).focus({ preventScroll: true })
  }, [frame, ownFrame, opened])

  const ordered = orderNodes(graph)
  // Said to whoever is editing: a view that only shows has nothing to fix.
  const problems = readOnly ? NO_PROBLEMS : diagnose(graph)

  const add = (type: WorkflowNodeType, from?: string, output?: string) => {
    let id = ""
    const next = (current: Graph) => {
      if (output === undefined) {
        const added = addNode(current, type, { from })
        id = added.node.id

        return added.graph
      }
      // Linked to the output asked for, whether it led somewhere or not.
      const freed = connect(current, from!, output, undefined)
      const added = addNode(freed, type, { from })
      id = added.node.id

      return connect(added.graph, from!, output, id)
    }
    // Built here rather than in the state updater, to know which node to select.
    const result = next(graph)
    change(() => result)
    // Stays on the node whose output was filled.
    if (output === undefined) open(id, "field")
  }

  const actions: WorkflowNodeActions = {
    update: (id, patch, key) =>
      change((current) => updateNode(current, id, patch), key),
    connect: (source, output, target) =>
      change((current) => connect(current, source, output, target)),
    addAfter: (source, output, type) => add(type, source, output),
    remove: (id) => {
      change((current) => removeNode(current, id))
      setOpened(undefined)
      // The node that had the focus is gone: Ctrl+Z must still reach the view.
      root.current?.focus()
    },
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && selected && mode === "graph") {
      const above = (event.target as HTMLElement).closest(OPENED_ABOVE)
      if (event.defaultPrevented) return
      if (above && above !== frame && !above.contains(root.current)) return
      // The record itself may be open in a dialog, which stays.
      event.stopPropagation()
      close()
      return
    }
    if (readOnly || !(event.ctrlKey || event.metaKey)) return
    // A field being typed in keeps its own shortcuts.
    if ((event.target as HTMLElement).closest("input, textarea")) return
    const key = event.key.toLowerCase()
    if (key === "z" && !event.shiftKey) {
      event.preventDefault()
      history.undo()
    } else if (key === "y" || (key === "z" && event.shiftKey)) {
      event.preventDefault()
      history.redo()
    }
  }

  // A record that could not be loaded is not drawn as an empty workflow, which
  // could be saved over it.
  if (currentResource.error && !currentResource.data) return <LoadError />

  const dataOf = (node: GraphNode) => nodeData(node, options, statuses[node.id])
  const looks = Object.fromEntries(
    ordered.map((node): [string, NodeLook] => {
      const data = dataOf(node)

      return [
        node.id,
        {
          icon: options.nodeIcon?.(data),
          accent: options.nodeAccent?.(data),
          footer: options.nodeFooter?.(data),
        },
      ]
    })
  )

  const fields = selected && (
    <WorkflowNodeFields
      key={selected.id}
      node={selected}
      ordered={ordered}
      graph={graph}
      readOnly={readOnly}
      actions={actions}
      extraFields={options.extraNodeFields}
      data={dataOf(selected)}
    />
  )

  const detail = selected && (
    <NodeDetail
      frame={options.nodeFrame ?? WorkflowNodePanel}
      node={selected}
      ordered={ordered}
      look={looks[selected.id]}
      dataOf={dataOf}
      warnings={nodeProblems(selected, problems)}
      readOnly={readOnly}
      open={open}
      close={close}
      frameRef={setFrame}
    >
      {fields}
    </NodeDetail>
  )

  return (
    <div
      ref={root}
      tabIndex={-1}
      role="group"
      aria-label={translate("Workflow")}
      onKeyDown={handleKeyDown}
      className={cn(
        "flex flex-col gap-3 pb-5 outline-none",
        currentResource.view?.className
      )}
    >
      <FormElement {...formContext} key={formContext.form?.id ?? "form-element"} />

      <div className="flex flex-wrap items-center gap-2">
        {!readOnly && (
          <>
            {(Object.keys(NODE_TYPES) as WorkflowNodeType[]).map((type) => {
              const { icon: Icon, label } = NODE_TYPES[type]

              return (
                <Button
                  key={type}
                  variant="outline"
                  aria-label={translate("Add a node: {{type}}", { type: label() })}
                  onClick={() => add(type, selected?.id)}
                >
                  <Icon />
                  {label()}
                </Button>
              )
            })}
            <Button
              variant="ghost"
              size="icon"
              aria-label={translate("Undo")}
              disabled={!history.canUndo}
              onClick={history.undo}
            >
              <Undo2 />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={translate("Redo")}
              disabled={!history.canRedo}
              onClick={history.redo}
            >
              <Redo2 />
            </Button>
          </>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div role="group" aria-label={translate("Display")} className="flex gap-1">
            <Button
              variant={mode === "graph" ? "secondary" : "ghost"}
              aria-pressed={mode === "graph"}
              onClick={() => setMode("graph")}
            >
              <Workflow />
              <Trans>Graph</Trans>
            </Button>
            <Button
              variant={mode === "steps" ? "secondary" : "ghost"}
              aria-pressed={mode === "steps"}
              onClick={() => setMode("steps")}
            >
              <ListOrdered />
              <Trans>Steps</Trans>
            </Button>
          </div>
          {!readOnly && (
            <Button
              disabled={formContext.form.loading || !formContext.ready}
              onClick={() => formContext.onSubmit()}
            >
              {translate(formContext.form.label?.submit ?? "Save")}
            </Button>
          )}
        </div>
      </div>

      <Problems
        graph={graph}
        problems={problems}
        onSelect={(id) => open(id, "frame")}
      />

      {graph.nodes.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {readOnly
            ? translate("This workflow has no node.")
            : translate("Add a first node to start the workflow.")}
        </p>
      )}

      {mode === "steps" ? (
        <WorkflowSteps
          graph={graph}
          ordered={ordered}
          problems={problems}
          statuses={statuses}
          looks={looks}
          selected={selected?.id}
          onSelect={(id) => (id ? open(id) : setOpened(undefined))}
          fields={fields}
        />
      ) : (
        <div ref={canvasArea} className="@container/workflow relative">
          <WorkflowCanvas
            graph={graph}
            ordered={ordered}
            problems={problems}
            statuses={statuses}
            looks={looks}
            selected={selected?.id}
            cover={frame}
            readOnly={readOnly}
            className={options.canvasClassName}
            onSelect={(id, byKeyboard) => {
              if (id) open(id, byKeyboard ? "frame" : undefined)
              else if (selected) close()
            }}
            onMove={(id, position, key) =>
              change((current) => updateNode(current, id, { position }), key)
            }
            onConnect={actions.connect}
            onRemove={actions.remove}
          />
          {ownFrame && detail}
        </div>
      )}
      {/* Out of the graph, whose container would hold a fixed frame back. */}
      {mode === "graph" && !ownFrame && detail}
    </div>
  )
}

/** The detail of a node, in the package's frame or in the application's. */
function NodeDetail({
  frame: Frame,
  node,
  ordered,
  look,
  dataOf,
  warnings,
  readOnly,
  open,
  close,
  frameRef,
  children,
}: {
  frame: FC<WorkflowNodeFrameProps>
  node: GraphNode
  ordered: GraphNode[]
  look: NodeLook
  dataOf: (node: GraphNode) => WorkflowNodeData
  warnings: string[]
  open: (id: string) => void
} & Pick<WorkflowNodeFrameProps, "readOnly" | "close" | "frameRef" | "children">) {
  const index = ordered.indexOf(node)
  const neighbour = (other?: GraphNode) =>
    other && {
      node: dataOf(other),
      title: nodeSummary(other),
      open: () => open(other.id),
    }

  return (
    <Frame
      node={dataOf(node)}
      title={nodeSummary(node)}
      description={`${index + 1}. ${NODE_TYPES[node.type].label()}`}
      icon={<NodeBadge type={node.type} look={look} />}
      readOnly={readOnly}
      close={close}
      previous={neighbour(ordered[index - 1])}
      next={neighbour(ordered[index + 1])}
      frameRef={frameRef}
    >
      {warnings.length > 0 && (
        <ul className="mb-4 flex flex-col gap-1 rounded-lg border border-warning/50 bg-warning/10 px-3 py-2 text-sm">
          {warnings.map((warning) => (
            <li key={warning} className="flex items-start gap-2">
              <TriangleAlert
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-warning"
              />
              {warning}
            </li>
          ))}
        </ul>
      )}
      {children}
    </Frame>
  )
}

/** What is worth fixing, without ever standing in the way of saving. */
function Problems({
  graph,
  problems,
  onSelect,
}: {
  graph: Graph
  problems: GraphProblems
  onSelect: (id: string) => void
}) {
  const ordered = orderNodes(graph)
  const entries = ordered.flatMap((node, index) =>
    nodeProblems(node, problems).map((problem) => ({
      node,
      problem,
      name: `${index + 1}. ${nodeSummary(node)}`,
    }))
  )
  if (entries.length === 0) return null

  return (
    <details className="rounded-lg border border-warning/50 bg-warning/10 px-3 py-2 text-sm">
      <summary className="flex cursor-pointer items-center gap-2">
        <TriangleAlert className="size-4 text-warning" />
        {translate("Points to check: {{count}}", { count: entries.length })}
      </summary>
      <ul className="mt-2 flex flex-col items-start gap-1">
        {entries.map(({ node, problem, name }) => (
          <li key={node.id + problem}>
            <button
              type="button"
              className="text-left underline-offset-4 hover:underline"
              onClick={() => onSelect(node.id)}
            >
              {name} — {problem}
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}
