import {
  ComponentProps,
  FC,
  KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { ActionList, FormElement, FormInterface } from "react-data-form"
import { translate, Trans } from "react-mini-i18n"
import {
  CircleDot,
  ClipboardPaste,
  ListOrdered,
  Network,
  Redo2,
  TriangleAlert,
  Undo2,
  Workflow,
} from "lucide-react"
import { toast } from "sonner"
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
  createNode,
  diagnose,
  freePosition,
  Graph,
  GraphNode,
  GraphProblems,
  moveNodes,
  nodeData,
  NodeHeights,
  nodeWidth,
  orderNodes,
  readGraph,
  readStatuses,
  removeNodes,
  snapToGrid,
  tidy,
  updateNode,
  WorkflowNodeData,
  WorkflowNodeType,
  WorkflowPosition,
  writeGraph,
} from "@/views/workflow/workflowGraph"
import {
  copyNodes,
  duplicateStep,
  insertAfter,
  moveStep,
  pasteNodes,
} from "@/views/workflow/workflowEditing"
import {
  NODE_TYPES,
  NodeBadge,
  NodeLook,
  nodeProblems,
  nodeSummary,
} from "@/views/workflow/nodeText"
import { useAvailableHeight } from "@/views/workflow/useAvailableHeight"
import { copyToClipboard, readFromClipboard } from "@/views/workflow/useClipboard"
import { useLeaveWarning } from "@/views/workflow/useLeaveWarning"
import {
  CanvasActions,
  CanvasHandle,
  WorkflowCanvas,
} from "@/views/workflow/WorkflowCanvas"
import { StepActions, WorkflowSteps } from "@/views/workflow/WorkflowSteps"
import { isTyping, modKeys } from "@/views/workflow/WorkflowShortcuts"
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

/** What is chosen in the graph: a node being read, several nodes, or a link. */
interface Selection {
  /** The node shown, and where its detail takes the focus when it opens. */
  opened?: { id: string; focus?: "frame" | "field" }
  nodes?: string[]
  link?: string
}

function WorkflowEditor({ options }: { options: WorkflowViewOptions }) {
  const currentResource = useCurrentViewResourceContext()
  const readOnly = currentResource.resourceAction === ActionList.read
  const item = currentResource.defaultData ?? currentResource.data ?? undefined
  const history = useGraphHistory(() => readGraph(item, options))
  const { graph, change } = history
  // The statuses are the application's: read off the item, never edited.
  const statuses = useMemo(() => readStatuses(item, options), [item, options])

  const baseForm = getFormByCurrentResourceContext(currentResource) as FormInterface
  const { [options.nodesField ?? "nodes"]: _nodes, ...others } = (baseForm.inputs ??
    {}) as Record<string, any>
  const { [options.edgesField ?? "edges"]: _edges, ...inputs } = others
  /** How many times the other fields were changed, now and as of the last save. */
  const [fieldChanges, setFieldChanges] = useState({ now: 0, saved: 0 })
  const submitted = useRef({ graph, fieldChanges: 0 })

  const unsaved =
    !readOnly && (history.dirty || fieldChanges.now !== fieldChanges.saved)
  const { warning, letGo } = useLeaveWarning(unsaved)

  const formContext = useFormByResource({
    currentResource,
    data: item,
    form: {
      ...baseForm,
      inputs,
      components: { ...baseForm.components, formSubmitAction: NoSubmit },
    } as FormInterface,
    onSubmit: (data: object) => {
      submitted.current = { graph, fieldChanges: fieldChanges.now }

      return { ...data, ...writeGraph(graph, options, statuses) }
    },
    onUpdated: () => {
      // Saving may close the view, or go to another one.
      letGo()
      history.markSaved(submitted.current.graph)
      setFieldChanges(({ now }) => ({ now, saved: submitted.current.fieldChanges }))
    },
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

  const [{ opened, nodes: chosen = [], link }, setSelection] = useState<Selection>(
    {}
  )
  // An undo may take away what was selected.
  const selected = graph.nodes.find((node) => node.id === opened?.id)
  const selection = useMemo(
    () => chosen.filter((id) => graph.nodes.some((node) => node.id === id)),
    [chosen, graph.nodes]
  )
  /** The frame of the detail, as an element: what covers the graph. */
  const [frame, setFrame] = useState<HTMLElement | null>(null)
  const isMobile = useIsMobile()
  const [chosenMode, setMode] = useState<"graph" | "steps">()
  const mode = chosenMode ?? (isMobile ? "steps" : "graph")
  const root = useRef<HTMLDivElement>(null)
  const canvasArea = useRef<HTMLDivElement>(null)
  const canvas = useRef<CanvasHandle>(null)
  const heights = useRef<NodeHeights>({})
  useAvailableHeight(canvasArea, mode)

  const open = (id: string, focus?: "frame" | "field") =>
    setSelection({ opened: { id, focus } })

  /** Closes the detail; the focus goes back to its node, not to the page. */
  const left = useRef<string>(undefined)
  const close = () => {
    left.current = opened?.id
    setSelection({})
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
    if (!opened?.focus) return
    const step =
      mode === "steps" &&
      Array.from(
        root.current?.querySelectorAll<HTMLElement>("[data-step]") ?? []
      ).find((element) => element.dataset.step === opened.id)
    const detail = step || (ownFrame && frame)
    if (!detail) return
    const field =
      opened.focus === "field" &&
      detail.querySelector<HTMLElement>("input, textarea")
    const target = field || (step ? step.querySelector("button") : detail)
    target?.focus({ preventScroll: true })
  }, [frame, ownFrame, opened, mode])

  const ordered = useMemo(() => orderNodes(graph), [graph])
  // Said to whoever is editing: a view that only shows has nothing to fix.
  const problems = useMemo(
    () => (readOnly ? NO_PROBLEMS : diagnose(graph)),
    [readOnly, graph]
  )

  // What is changed is built here rather than in the state updater, to know what
  // to select once it is drawn.

  /** The focus on the graph: the keyboard, Ctrl+Z included, still reaches it. */
  const focusGraph = () => {
    if (mode === "graph") canvas.current?.focus()
    else root.current?.focus({ preventScroll: true })
  }

  /** Undoes or redoes, which may take away the node that has the focus. */
  const travel = (step: () => void) => {
    step()
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) focusGraph()
    })
  }

  const add = (type: WorkflowNodeType, from?: string) => {
    const added = addNode(graph, type, { from, heights: heights.current })
    change(() => added.graph)
    // The invitation to add a first node, where the focus may be, goes.
    if (graph.nodes.length === 0) focusGraph()
    open(added.node.id, "field")
  }

  const addAt: CanvasActions["add"] = (type, { after, at }) => {
    const node = createNode(type, { x: 0, y: 0 })
    if (at) {
      const place = snapToGrid(node, { x: at.x - nodeWidth(node) / 2, y: at.y })
      node.position = freePosition(graph, node, place, heights.current)
      const added = { ...graph, nodes: [...graph.nodes, node] }
      change(() =>
        after ? connect(added, after.source, after.output, node.id) : added
      )
    } else if (after) {
      const { source, output } = after
      change(() => insertAfter(graph, source, output, node, heights.current))
    }
    open(node.id, "field")
  }

  const remove = (ids: string[]) => {
    change((current) => removeNodes(current, ids))
    setSelection({})
    // What had the focus is gone.
    focusGraph()
  }

  /** `at`: around which point of the graph; beside the original without it. */
  const paste = (nodes: Graph, at?: WorkflowPosition) => {
    const pasted = pasteNodes(graph, nodes, { at, heights: heights.current })
    change(() => pasted.graph)
    setSelection({ nodes: pasted.ids })
    canvas.current?.show(pasted.ids)
  }

  const tidyUp = () => {
    change((current) => tidy(current, heights.current))
    canvas.current?.frame()
  }

  const canvasActions: CanvasActions = {
    open: (id, byKeyboard) => open(id, byKeyboard ? "frame" : undefined),
    select: (ids) => setSelection({ nodes: ids }),
    selectLink: (id) => setSelection({ link: id }),
    clear: () => (selected ? close() : setSelection({})),
    add: addAt,
    move: (ids, by, key) => change((current) => moveNodes(current, ids, by), key),
    connect: (source, output, target) =>
      change((current) => connect(current, source, output, target)),
    remove,
    removeLink: (id) => {
      change((current) => ({
        ...current,
        edges: current.edges.filter((edge) => edge.id !== id),
      }))
      setSelection({})
      focusGraph()
    },
    duplicate: (ids) => paste(copyNodes(graph, ids, options)),
    copy: (ids) => {
      const copied = copyNodes(graph, ids, options)
      copyToClipboard(copied)

      return copied
    },
    paste: (nodes) => paste(nodes, canvas.current?.center()),
    tidy: tidyUp,
  }

  const stepActions: StepActions = {
    add: (type, source, output) => addAt(type, { after: { source, output } }),
    duplicate: (id) => {
      const copy = duplicateStep(graph, id, options)
      change(() => copy.graph)
      open(copy.id, "frame")
    },
    move: (id, by) => change((current) => moveStep(current, id, by) ?? current),
    remove: (id) => remove([id]),
  }

  const actions: WorkflowNodeActions = {
    update: (id, patch, key) =>
      change((current) => updateNode(current, id, patch), key),
    connect: (source, output, target) =>
      change((current) => connect(current, source, output, target)),
    // Stays on the node whose output was filled.
    addAfter: (source, output, type) => {
      const freed = connect(graph, source, output, undefined)
      const node = createNode(type, { x: 0, y: 0 })
      change(() => insertAfter(freed, source, output, node, heights.current))
    },
    duplicate: (id) =>
      mode === "graph" ? canvasActions.duplicate([id]) : stepActions.duplicate(id),
    remove: (id) => remove([id]),
  }

  const pasteFromClipboard = async () => {
    const nodes = await readFromClipboard()
    if (nodes) canvasActions.paste(nodes)
    else toast(translate("There is no node to paste."))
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
    if (isTyping(event.target)) return
    const key = event.key.toLowerCase()
    if (key === "z" && !event.shiftKey) {
      event.preventDefault()
      travel(history.undo)
    } else if (key === "y" || (key === "z" && event.shiftKey)) {
      event.preventDefault()
      travel(history.redo)
    }
  }

  const looks = useMemo(
    () =>
      Object.fromEntries(
        graph.nodes.map((node): [string, NodeLook] => {
          const data = nodeData(node, options, statuses[node.id])

          return [
            node.id,
            {
              icon: options.nodeIcon?.(data),
              accent: options.nodeAccent?.(data),
              footer: options.nodeFooter?.(data),
            },
          ]
        })
      ),
    [graph.nodes, options, statuses]
  )

  // A record that could not be loaded is not drawn as an empty workflow, which
  // could be saved over it.
  if (currentResource.error && !currentResource.data) return <LoadError />

  const dataOf = (node: GraphNode) => nodeData(node, options, statuses[node.id])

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

  const empty = readOnly ? (
    <p className="text-sm text-muted-foreground">
      <Trans>This workflow has no node.</Trans>
    </p>
  ) : (
    <>
      <p className="text-sm text-muted-foreground">
        <Trans>Add a first node to start the workflow.</Trans>
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {(Object.keys(NODE_TYPES) as WorkflowNodeType[]).map((type) => {
          const { icon: Icon, label } = NODE_TYPES[type]

          return (
            <Button
              key={type}
              variant="outline"
              aria-label={translate("Start with: {{type}}", { type: label() })}
              onClick={() => add(type)}
            >
              <Icon />
              {label()}
            </Button>
          )
        })}
      </div>
    </>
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
      <FormElement
        {...formContext}
        onChange={(input) => {
          setFieldChanges(({ now, saved }) => ({ now: now + 1, saved }))
          formContext.onChange(input)
        }}
        key={formContext.form?.id ?? "form-element"}
      />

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
            <ToolButton
              label={translate("Undo")}
              keys={modKeys("Z")}
              disabled={!history.canUndo}
              onClick={history.undo}
            >
              <Undo2 />
            </ToolButton>
            <ToolButton
              label={translate("Redo")}
              keys={modKeys("Z", true)}
              disabled={!history.canRedo}
              onClick={history.redo}
            >
              <Redo2 />
            </ToolButton>
            <ToolButton
              label={translate("Paste")}
              keys={modKeys("V")}
              onClick={pasteFromClipboard}
            >
              <ClipboardPaste />
            </ToolButton>
            <ToolButton
              label={translate("Tidy up")}
              keys="T"
              disabled={graph.nodes.length === 0}
              onClick={tidyUp}
            >
              <Network />
            </ToolButton>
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
            <span
              role="status"
              className="flex items-center gap-1.5 text-sm text-muted-foreground empty:hidden"
            >
              {unsaved && (
                <>
                  <CircleDot aria-hidden="true" className="size-3.5 text-warning" />
                  <Trans>Unsaved changes</Trans>
                </>
              )}
            </span>
          )}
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

      {mode === "steps" ? (
        graph.nodes.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed p-8 text-center">
            {empty}
          </div>
        ) : (
          <WorkflowSteps
            graph={graph}
            ordered={ordered}
            problems={problems}
            statuses={statuses}
            looks={looks}
            selected={selected?.id}
            onSelect={(id) => (id ? open(id) : setSelection({}))}
            actions={readOnly ? undefined : stepActions}
            fields={fields}
          />
        )
      ) : (
        <div ref={canvasArea} className="@container/workflow relative">
          <WorkflowCanvas
            graph={graph}
            ordered={ordered}
            problems={problems}
            statuses={statuses}
            looks={looks}
            opened={selected?.id}
            selection={selection}
            selectedLink={link}
            cover={frame}
            readOnly={readOnly}
            className={options.canvasClassName}
            heightsRef={heights}
            handle={canvas}
            actions={canvasActions}
            empty={empty}
          />
          {ownFrame && detail}
        </div>
      )}
      {/* Out of the graph, whose container would hold a fixed frame back. */}
      {mode === "graph" && !ownFrame && detail}
      {warning}
    </div>
  )
}

/** An icon of the toolbar, which says its name and its keys when pointed at. */
function ToolButton({
  label,
  keys,
  ...props
}: { label: string; keys: string } & ComponentProps<typeof Button>) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={`${label} (${keys})`}
      // The last change undone, the focus stays there.
      focusableWhenDisabled
      className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
      {...props}
    />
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
