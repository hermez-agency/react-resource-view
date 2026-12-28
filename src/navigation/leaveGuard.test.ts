import { afterEach, describe, expect, it, vi } from "vitest"
import { addLeaveGuard, leaveSafely } from "@/navigation/leaveGuard"

describe("leaving a view with changes not saved", () => {
  let remove = () => {}
  afterEach(() => remove())

  it("goes at once when nothing would be lost", () => {
    const leave = vi.fn()
    leaveSafely(leave)
    expect(leave).toHaveBeenCalledOnce()
  })

  it("asks first, until the guard is removed", () => {
    const leave = vi.fn()
    const ask = vi.fn()
    remove = addLeaveGuard({ inFrame: false, ask })
    leaveSafely(leave)
    expect(leave).not.toHaveBeenCalled()
    ask.mock.lastCall![0]()
    expect(leave).toHaveBeenCalledOnce()
    remove()
    leaveSafely(leave)
    expect(leave).toHaveBeenCalledTimes(2)
  })

  it("closes a frame without asking the page under it", () => {
    const leave = vi.fn()
    remove = addLeaveGuard({ inFrame: false, ask: vi.fn() })
    leaveSafely(leave, true)
    expect(leave).toHaveBeenCalledOnce()
  })
})
