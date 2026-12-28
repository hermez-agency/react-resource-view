/**
 * Lets a view with changes not saved yet be asked before the library closes the
 * frame it is in or takes the reader to another page. The browser's own ways out
 * — a link, Back, a closed tab — are the view's to watch.
 */
export interface LeaveGuard {
  /** Whether the view is drawn in a frame over the page, which can be closed. */
  inFrame: boolean
  /** Asks the reader, then calls `leave` if they accept to lose their changes. */
  ask: (leave: () => void) => void
}

const guards = new Set<LeaveGuard>()

/** Returns what removes it. */
export function addLeaveGuard(guard: LeaveGuard): () => void {
  guards.add(guard)

  return () => {
    guards.delete(guard)
  }
}

/** Calls `leave`, once the views that would lose something agree to it. */
export function leaveSafely(leave: () => void, closingFrame = false): void {
  const guard = [...guards].find(({ inFrame }) => inFrame || !closingFrame)
  if (guard) guard.ask(leave)
  else leave()
}
