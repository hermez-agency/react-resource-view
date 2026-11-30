import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getOptimisticStore } from "@/api/optimistic"
import { removeWithUndo } from "@/hook/removeWithUndo"

const toastMock = vi.hoisted(() => {
  const fn: any = vi.fn(() => "id")
  fn.error = vi.fn()
  fn.dismiss = vi.fn()
  return fn
})
vi.mock("sonner", () => ({ toast: toastMock }))

function makeResource(removeItem: () => Promise<unknown>) {
  return { "@id": "tasks", views: { delete: {} }, removeItem } as any
}

describe("removeWithUndo", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
  })
  afterEach(() => vi.useRealTimers())

  it("hides the row, then sends the DELETE once the delay is over", async () => {
    const removeItem = vi.fn().mockResolvedValue(undefined)
    const resource = makeResource(removeItem)
    const done = removeWithUndo(resource, { "@id": "/api/tasks/1" }, { delay: 1000 })
    expect(getOptimisticStore(resource).getSnapshot().size).toBe(1)
    expect(removeItem).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    await done
    expect(removeItem).toHaveBeenCalledTimes(1)
  })

  it("sends nothing when undone, and the row comes back", async () => {
    const removeItem = vi.fn()
    const resource = makeResource(removeItem)
    const done = removeWithUndo(resource, { "@id": "/api/tasks/2" }, { delay: 1000 })
    toastMock.mock.calls[0][1].action.onClick()
    await done
    await vi.advanceTimersByTimeAsync(2000)
    expect(removeItem).not.toHaveBeenCalled()
    expect(getOptimisticStore(resource).getSnapshot().size).toBe(0)
  })

  it("sends the DELETE when the page is left", async () => {
    const removeItem = vi.fn().mockResolvedValue(undefined)
    const resource = makeResource(removeItem)
    const done = removeWithUndo(resource, { "@id": "/api/tasks/3" }, { delay: 60000 })
    window.dispatchEvent(new Event("pagehide"))
    await done
    expect(removeItem).toHaveBeenCalledTimes(1)
  })

  it("brings the row back with a message when the API refuses", async () => {
    const resource = makeResource(vi.fn().mockRejectedValue(new Error("no")))
    const done = removeWithUndo(resource, { "@id": "/api/tasks/4" }, { delay: 10 })
    const settled = done.catch((e) => e)
    await vi.advanceTimersByTimeAsync(10)
    expect(await settled).toBeInstanceOf(Error)
    expect(getOptimisticStore(resource).getSnapshot().size).toBe(0)
    expect(toastMock.error).toHaveBeenCalled()
  })
})
