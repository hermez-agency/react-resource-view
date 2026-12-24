import { Workflow } from "lucide-react"
import type { FC } from "react"
import * as library from "react-resource-view"
import { createViewResource, layout } from "react-resource-view"
import { WORKFLOWS_ID } from "@/demo/playground/adminData"

/**
 * One record shown as a graph: `workflowView()` takes the place of the read,
 * create and update views of the resource, and saves its `nodes` and `edges`
 * with the other fields of the form.
 *
 * Read off the namespace because the deployed site runs on the latest release:
 * on one that has no `workflowView` yet, the back office leaves this entry out.
 */
const { workflowView } = library as { workflowView?: () => FC }

const EXAMPLE = {
  id: "1",
  name: "Answer a customer",
  nodes: [
    {
      id: "draft",
      type: "prompt",
      title: "Draft an answer",
      text: "Write a reply to the customer's message.",
      status: "done",
    },
    {
      id: "check",
      type: "if",
      text: "Does it answer the question?",
      status: "running",
    },
    {
      id: "polish",
      type: "prompt",
      title: "Polish",
      text: "Make it shorter and warmer.",
      status: "pending",
    },
    {
      id: "ask",
      type: "prompt",
      title: "Ask for details",
      text: "Write the question to ask back.",
      status: "pending",
    },
  ],
  edges: [
    { id: "1", source: "draft", target: "check", output: "next" },
    { id: "2", source: "check", target: "polish", output: "yes" },
    { id: "3", source: "check", target: "ask", output: "no" },
  ],
}

function declare(view: FC) {
  return createViewResource(WORKFLOWS_ID, {
    name: "Workflows",
    icon: Workflow,
    storage: { type: "local", seed: [EXAMPLE] },
    fullWidth: true,
    description:
      "Prompt, if and switch nodes linked into a graph. Open one, move and link its nodes, then save: it is one record of the resource.",
    form: { inputs: { name: { label: "Name", required: true } } },
    views: {
      list: {
        layouts: [layout.table()],
        rowActions: ["read", "update", "delete"],
      },
      read: { components: { view } },
      create: { components: { view } },
      update: { components: { view } },
    },
  })
}

export const workflowsResource = workflowView
  ? declare(workflowView())
  : undefined
