import { describe, expect, it } from "vitest"
import { readGraph, WorkflowNodeStatus } from "@/views/workflow/workflowGraph"
import {
  Box,
  linkStates,
  middleOf,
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

describe("a link among others", () => {
  // A node in the way of a link going down, as near on one side as on the other.
  const box = { left: 0, top: 100, right: 100, bottom: 200 }
  const from = { x: 50, y: 0 }
  const to = { x: 50, y: 300 }
  const side = (others: { x: number; y: number }[][]) =>
    Math.sign(routeLink(from, to, [box], 0, others)[2].x - 50)

  it("goes around by the side where it cuts none", () => {
    const across = (left: number, right: number) => [
      { x: left, y: 150 },
      { x: right, y: 150 },
    ]
    expect(side([across(-200, 0)])).toBe(1)
    expect(side([across(100, 300)])).toBe(-1)
  })

  it("goes down past its neighbour before turning", () => {
    const neighbour = { left: 90, top: -60, right: 190, bottom: 60 }
    const left = [
      { x: -200, y: 150 },
      { x: 0, y: 150 },
    ]
    const route = routeLink(from, to, [box, neighbour], 0, [left])
    expect(route[2]).toEqual({ x: 120, y: 80 })
  })

  it("has its middle halfway along it", () => {
    expect(middleOf([from, to])).toEqual({ x: 50, y: 150 })
    expect(
      middleOf([
        { x: 0, y: 0 },
        { x: 0, y: 10 },
        { x: 90, y: 10 },
        { x: 90, y: 20 },
      ])
    ).toEqual({ x: 45, y: 10 })
  })
})
