import type { KeyboardEvent } from "react"
import { translate, Trans } from "react-mini-i18n"
import { Dialog, DialogContent, DialogTitle } from "@/ui/dialog"

/** What a key does while the graph has the focus. */
export type WorkflowCommand =
  | "add"
  | "duplicate"
  | "selectAll"
  | "remove"
  | "rewire"
  | "tidy"
  | "snap"
  | "search"
  | "help"
  | "zoomIn"
  | "zoomOut"
  | "frame"
  | "map"

const KEYS: Record<string, WorkflowCommand> = {
  a: "add",
  r: "rewire",
  t: "tidy",
  g: "snap",
  m: "map",
  delete: "remove",
  backspace: "remove",
  "/": "search",
  "?": "help",
  "+": "zoomIn",
  "=": "zoomIn",
  "-": "zoomOut",
  "0": "frame",
}

const MOD_KEYS: Record<string, WorkflowCommand> = {
  a: "selectAll",
  d: "duplicate",
}

/** What is left of them where the graph only shows. */
const READ_COMMANDS: WorkflowCommand[] = [
  "search",
  "zoomIn",
  "zoomOut",
  "frame",
  "map",
]

export function commandOf(
  event: KeyboardEvent,
  readOnly: boolean
): WorkflowCommand | undefined {
  if (event.altKey) return undefined
  const key = event.key.toLowerCase()
  const command = event.ctrlKey || event.metaKey ? MOD_KEYS[key] : KEYS[key]

  return command && (!readOnly || READ_COMMANDS.includes(command))
    ? command
    : undefined
}

/** Whether what has the focus takes the keys for itself. */
export const isTyping = (target: EventTarget) =>
  !!(target as HTMLElement).closest(
    'input, textarea, select, [contenteditable]:not([contenteditable="false"])'
  )

/** "Ctrl + D", or "⌘ D" on a Mac. */
export function modKeys(key: string, shift = false): string {
  const mac =
    typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.platform)
  const keys = [
    mac ? "⌘" : translate("Ctrl"),
    ...(shift ? [mac ? "⇧" : translate("Shift")] : []),
    key,
  ]

  return keys.join(mac ? " " : " + ")
}

/** The window listing the shortcuts of the graph. */
export function WorkflowShortcuts({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const shift = translate("Shift")
  const groups = [
    {
      title: translate("Add and edit"),
      rows: [
        [translate("Add a node after the focused one"), "A"],
        [translate("Open the node"), translate("Enter")],
        [translate("Duplicate"), modKeys("D")],
        [translate("Copy"), modKeys("C")],
        [translate("Cut"), modKeys("X")],
        [translate("Paste"), modKeys("V")],
        [translate("Delete"), translate("Del")],
        [translate("Change where the focused link leads"), "R"],
        [translate("Undo"), modKeys("Z")],
        [translate("Redo"), modKeys("Z", true)],
      ],
    },
    {
      title: translate("Select and arrange"),
      rows: [
        [
          translate("Add a node to the selection, or remove it"),
          `${shift} + ${translate("Click")}, ${shift} + ${translate("Enter")}`,
        ],
        [translate("Select an area"), `${shift} + ${translate("Drag")}`],
        [translate("Select all"), modKeys("A")],
        [translate("Move the focused node, or the selection"), "← ↑ → ↓"],
        [translate("Tidy up"), "T"],
        [translate("Align on the grid"), "G"],
      ],
    },
    {
      title: translate("Find your way"),
      rows: [
        [translate("Move the view"), "← ↑ → ↓"],
        [translate("Zoom"), `+ −, ${modKeys(translate("Wheel"))}`],
        [translate("Center the graph"), "0"],
        [translate("Search a node"), "/"],
        [translate("Mini-map"), "M"],
        [translate("Keyboard shortcuts"), "?"],
        [translate("Cancel, or close"), translate("Esc")],
      ],
    },
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto sm:max-w-lg">
        <DialogTitle>
          <Trans>Keyboard shortcuts</Trans>
        </DialogTitle>
        <p className="text-muted-foreground">
          <Trans>They work while the graph has the focus.</Trans>
        </p>
        {groups.map(({ title, rows }) => (
          <section key={title}>
            <h3 className="mb-1 text-sm font-medium">{title}</h3>
            <dl>
              {rows.map(([label, keys]) => (
                <div
                  key={label}
                  className="flex items-baseline justify-between gap-4 border-b py-1.5 last:border-b-0"
                >
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="shrink-0">
                    <kbd className="font-sans text-xs font-medium">{keys}</kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  )
}
