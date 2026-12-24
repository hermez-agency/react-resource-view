import type { FC } from "react"
import type { FieldOf } from "@/ResourceDefinition"
import { lazyComponent } from "@/internal/lazyComponent"
import type { WorkflowMapping } from "@/views/workflow/workflowGraph"

/** What `workflowView()` takes. */
export interface WorkflowViewOptions<Item = any> extends WorkflowMapping {
  /** The field holding the nodes. Defaults to `"nodes"`. */
  nodesField?: FieldOf<Item>
  /** The field holding the links. Defaults to `"edges"`. */
  edgesField?: FieldOf<Item>
  /** Extra classes for the graph's frame: its height, for one. */
  canvasClassName?: string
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
