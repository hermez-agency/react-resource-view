import { Workflow } from "lucide-react"
import type { FC } from "react"
import * as library from "react-resource-view"
import { createViewResource, layout } from "react-resource-view"
import { WORKFLOWS_ID } from "@/demo/playground/adminData"
import {
  stepAccent,
  stepFooter,
  stepIcon,
  StepSettings,
} from "@/demo/playground/WorkflowStep"

/**
 * One record shown as a graph: `workflowView()` takes the place of the read,
 * create and update views of the resource, and saves its `nodes` and `edges`
 * with the other fields of the form.
 *
 * `tool`, `model` and `took` are fields of this application, which the view
 * keeps without knowing them: the options below draw them on each node, and in
 * its detail.
 *
 * Read off the namespace because the deployed site runs on the latest release:
 * on one that has no `workflowView` yet, the back office leaves this entry out.
 */
const { workflowView } = library as {
  workflowView?: (options?: object) => FC
}

const NODES = [
  {
    id: "classify",
    type: "prompt",
    title: "Read the message",
    text: "Summarise what the customer asks, and find the order it is about.",
    tool: "inbox",
    model: "Small",
    took: "4 s",
    status: "done",
    position: { x: 304, y: 0 },
  },
  {
    id: "topic",
    type: "switch",
    text: "What is the message about?",
    outputs: [
      { id: "refund", label: "Refund" },
      { id: "delivery", label: "Delivery" },
    ],
    took: "1 s",
    status: "done",
    position: { x: 304, y: 184 },
  },
  {
    id: "order",
    type: "prompt",
    title: "Check the order",
    text: "Look the order up: its date, what was paid and what was sent back.",
    tool: "orders",
    model: "Small",
    took: "9 s",
    status: "done",
    position: { x: 0, y: 368 },
  },
  {
    id: "parcel",
    type: "prompt",
    title: "Find the parcel",
    text: "Ask the carrier where the parcel is and when it should arrive.",
    tool: "delivery",
    model: "Small",
    status: "skipped",
    position: { x: 304, y: 368 },
  },
  {
    id: "help",
    type: "prompt",
    title: "Search the help centre",
    text: "Find the two articles that answer best, with their links.",
    tool: "search",
    model: "Small",
    status: "skipped",
    position: { x: 608, y: 368 },
  },
  {
    id: "eligible",
    type: "if",
    text: "Can the order still be refunded?",
    took: "2 s",
    status: "done",
    position: { x: 0, y: 552 },
  },
  {
    id: "draft",
    type: "prompt",
    title: "Draft an answer",
    text: "Confirm the refund, its amount and the day it reaches the bank.",
    tool: "write",
    model: "Large",
    status: "running",
    position: { x: -152, y: 736 },
  },
  {
    id: "refuse",
    type: "prompt",
    title: "Explain the refusal",
    text: "Say why, kindly, and offer an exchange or a voucher instead.",
    tool: "write",
    model: "Large",
    status: "skipped",
    position: { x: 152, y: 736 },
  },
  {
    id: "send",
    type: "prompt",
    title: "Send the reply",
    text: "Translate it into the customer's language, then send it.",
    tool: "send",
    model: "Small",
    status: "pending",
    position: { x: 304, y: 920 },
  },
]

const EDGES = [
  { id: "1", source: "classify", target: "topic", output: "next" },
  { id: "2", source: "topic", target: "order", output: "refund" },
  { id: "3", source: "topic", target: "parcel", output: "delivery" },
  { id: "4", source: "topic", target: "help", output: "default" },
  { id: "5", source: "order", target: "eligible", output: "next" },
  { id: "6", source: "eligible", target: "draft", output: "yes" },
  { id: "7", source: "eligible", target: "refuse", output: "no" },
  { id: "8", source: "draft", target: "send", output: "next" },
  { id: "9", source: "refuse", target: "send", output: "next" },
  { id: "10", source: "parcel", target: "send", output: "next" },
  { id: "11", source: "help", target: "send", output: "next" },
]

const EXAMPLES = [
  { id: "1", name: "Answer a customer", nodes: NODES, edges: EDGES },
  // The same one before any execution: no status, nothing timed.
  {
    id: "2",
    name: "Answer a customer (template)",
    nodes: NODES.map(({ status: _status, took: _took, ...node }) => node),
    edges: EDGES,
  },
]

function declare(view: FC) {
  return createViewResource(WORKFLOWS_ID, {
    name: "Workflows",
    icon: Workflow,
    storage: { type: "local", seed: EXAMPLES },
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
  ? declare(
      workflowView({
        nodeIcon: stepIcon,
        nodeAccent: stepAccent,
        nodeFooter: stepFooter,
        extraNodeFields: StepSettings,
      })
    )
  : undefined
