import type { FC, ReactNode, RefCallback } from "react"
import type { FieldOf } from "@/ResourceDefinition"
import { lazyComponent } from "@/internal/lazyComponent"
import type {
  WorkflowMapping,
  WorkflowNodeData,
} from "@/views/workflow/workflowGraph"

/** What `extraNodeFields` is given. */
export interface WorkflowExtraNodeFieldsProps {
  /** The node as it was read, with what the application wrote in it since. */
  node: WorkflowNodeData
  readOnly: boolean
  /** Writes fields into the node: undone, redone and saved with the rest of it. */
  onChange: (patch: Record<string, unknown>) => void
}

/** The node before or after the one shown, in the order of the steps. */
export interface WorkflowNodeNeighbour {
  node: WorkflowNodeData
  /** Its name, as the graph writes it. */
  title: string
  /** Shows it instead, in the same frame. */
  open: () => void
}

/** What `nodeFrame` is given. */
export interface WorkflowNodeFrameProps {
  /** The node shown, with every field the item holds for it. */
  node: WorkflowNodeData
  /** Its name, as the graph writes it — the frame's name for assistive technology. */
  title: string
  /** Its place in the steps and its type: "3. Prompt". */
  description: string
  /** Its icon, in the badge the graph draws it in. */
  icon: ReactNode
  readOnly: boolean
  /** What to draw in the frame: what is wrong with the node, and its fields. */
  children: ReactNode
  /** Closes the frame — it is unmounted — and gives the focus back to the node. */
  close: () => void
  /** Absent on the first node. */
  previous?: WorkflowNodeNeighbour
  /** Absent on the last node. */
  next?: WorkflowNodeNeighbour
  /**
   * To set as the `ref` of the element that covers the graph: the graph then
   * moves so that the node stays visible beside it.
   */
  frameRef: RefCallback<HTMLElement>
}

/** What `workflowView()` takes. */
export interface WorkflowViewOptions<Item = any> extends WorkflowMapping {
  /** The field holding the nodes. Defaults to `"nodes"`. */
  nodesField?: FieldOf<Item>
  /** The field holding the links. Defaults to `"edges"`. */
  edgesField?: FieldOf<Item>
  /** Extra classes for the graph's frame: its height, for one. */
  canvasClassName?: string
  /**
   * The icon of a node, from its fields. Without it, or when it returns
   * nothing, the node has the icon of its type.
   */
  nodeIcon?: (node: WorkflowNodeData) => ReactNode
  /**
   * The colour of a node's icon, from its fields: any CSS colour, preferably one
   * of the theme — `"var(--chart-3)"`. Defaults to the colour of its type.
   */
  nodeAccent?: (node: WorkflowNodeData) => string | undefined
  /** What to draw at the bottom of a node: badges, a time taken, a link. */
  nodeFooter?: (node: WorkflowNodeData) => ReactNode
  /** Fields of the application's own, drawn under the text of the selected node. */
  extraNodeFields?: FC<WorkflowExtraNodeFieldsProps>
  /**
   * The frame the detail of a node opens in, instead of the panel at the right
   * of the graph: a drawer of the application's, for one. The list of steps
   * keeps opening a node in place.
   */
  nodeFrame?: FC<WorkflowNodeFrameProps>
}

/**
 * The view of one record as a workflow: prompt, if and switch nodes linked
 * together, drawn as a graph or listed as steps. It edits and shows the graph;
 * it runs nothing.
 *
 * ```ts
 * views: {
 *   read: { components: { view: workflowView<Flow>() } },
 *   update: { fullWidth: true, components: { view: workflowView<Flow>() } },
 * }
 * ```
 *
 * In `read` it only shows; in `update` and `create` it edits, and saves through
 * the resource's repository with the other fields of the form. The view's code
 * is loaded when it is first drawn.
 *
 * What the application stores in a node beside what the view knows is kept, and
 * handed to the options that draw it:
 *
 * ```tsx
 * workflowView<Flow>({
 *   nodeIcon: (node) => (node.agent ? <AgentIcon name={node.agent} /> : null),
 *   nodeAccent: (node) => (node.agent ? "var(--chart-3)" : undefined),
 *   nodeFooter: (node) => node.duration && <span>{String(node.duration)}</span>,
 *   extraNodeFields: AgentFields,
 *   nodeFrame: NodeDrawer,
 * })
 * ```
 */
export function workflowView<Item = any>(
  options: WorkflowViewOptions<Item> = {}
): FC {
  return lazyComponent<object>(() =>
    import("@/views/workflow/WorkflowRecordView").then(({ WorkflowRecordView }) => {
      const View = () => (
        <WorkflowRecordView options={options as WorkflowViewOptions} />
      )

      return View
    })
  )
}
