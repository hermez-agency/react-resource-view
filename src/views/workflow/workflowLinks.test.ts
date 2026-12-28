import { describe, expect, it } from "vitest"
import { readGraph, WorkflowNodeStatus } from "@/views/workflow/workflowGraph"
import {
  Box,
  linkStates,
  roundedPath,
  routeLink,
} from "@/views/workflow/workflowLinks"

/** `"a>b"`, `"if:yes>b"`: links, each its own id; an `if…` node has two outputs. */
const states = (links: string[], statuses: Record<string, WorkflowNodeStatus>) => {
  const edges = links.map((id) => {
    const [from, target] = id.split(">")
    const [source, output] = from.split(":")

    return { id, source, target, output }
  })
  const ids = new Set(edges.flatMap(({ source, target }) => [source, target]))
  const nodes = [...ids].map((id) => ({
    id,
    type: id.startsWith("if") ? "if" : "prompt",
  }))

  return linkStates(readGraph({ nodes, edges }), statuses)
}

describe("the path of an execution", () => {
  it("says nothing without statuses", () => {
    expect(states(["a>if", "if:yes>b"], {})).toEqual({})
  })

  it("follows the branch chosen, and leaves the other aside", () => {
    const links = ["a>if", "if:yes>b", "if:no>c", "b>d", "c>d"]
    expect(
      states(links, { a: "done", if: "done", b: "running", c: "skipped" })
    ).toEqual({
      "a>if": "taken",
      "if:yes>b": "active",
      "if:no>c": "ignored",
      "c>d": "ignored",
    })
    // The other branch is left aside before the application says it is skipped.
    expect(
      states(links, { a: "done", if: "done", b: "done", c: "pending" })
    ).toMatchObject({ "if:yes>b": "taken", "if:no>c": "ignored" })
  })

  it("tells the branch followed from the one ending on the same node", () => {
    expect(
      states(["if:yes>b", "b>c", "if:no>c"], { if: "done", b: "done", c: "done" })
    ).toEqual({ "if:yes>b": "taken", "b>c": "taken", "if:no>c": "ignored" })
  })

  it("does not guess between two branches leading to the same node", () => {
    expect(states(["if:yes>b", "if:no>b"], { if: "done", b: "done" })).toEqual({})
  })
})

describe("the line of a link", () => {
  const box = (left: number, top: number): Box => ({
    left,
    top,
    right: left + 100,
    bottom: top + 50,
  })
  const through = (
    points: { x: number; y: number }[],
    { left, right, top, bottom }: Box
  ) =>
    points.slice(1).some((point, index) => {
      const before = points[index]

      return (
        Math.max(point.x, before.x) > left &&
        Math.min(point.x, before.x) < right &&
        Math.max(point.y, before.y) > top &&
        Math.min(point.y, before.y) < bottom
      )
    })

  it("goes straight down, or turns twice at right angles", () => {
    expect(routeLink({ x: 0, y: 0 }, { x: 0, y: 80 })).toHaveLength(2)
    const turned = routeLink({ x: 0, y: 0 }, { x: 100, y: 80 })
    expect(turned).toHaveLength(4)
    expect(roundedPath(turned)).toMatch(/^M 0 0 L .* Q .* Q .* L 100 80$/)
  })

  it("goes around the nodes on its way", () => {
    const from = { x: 50, y: 50 }
    const to = { x: 50, y: 300 }
    const middle = box(0, 150)
    const route = routeLink(from, to, [box(0, 0), middle, box(0, 300)])
    expect(through(route, middle)).toBe(false)
  })

  it("goes back up beside the nodes of a loop", () => {
    const [first, second] = [box(0, 0), box(0, 150)]
    const route = routeLink({ x: 50, y: 200 }, { x: 50, y: 0 }, [first, second])
    expect(route.at(-1)).toEqual({ x: 50, y: 0 })
    expect(through(route, first)).toBe(false)
    expect(through(route, second)).toBe(false)
  })
})
