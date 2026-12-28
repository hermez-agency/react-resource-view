import { KeyboardEvent, useEffect, useId, useRef, useState } from "react"
import { Search, X } from "lucide-react"
import { translate } from "react-mini-i18n"
import { Button } from "@/ui/button"
import { cn } from "@/ui/cn"
import type { GraphNode } from "@/views/workflow/workflowGraph"
import { NODE_TYPES, nodeSummary, SOLID_POPOVER } from "@/views/workflow/nodeText"

/** Letters alone: a search finds "Résumé" from "resume". */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()

/** The nodes, by their place in the steps, whose texts hold every word typed. */
export function searchNodes(
  ordered: GraphNode[],
  query: string
): { node: GraphNode; number: number }[] {
  const words = plain(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []

  return ordered
    .map((node, index) => ({ node, number: index + 1 }))
    .filter(({ node }) => {
      const labels = (node.outputs ?? []).map((output) => output.label)
      const text = plain([node.title, node.text, ...labels].join("\n"))

      return words.every((word) => text.includes(word))
    })
}

/** Finds a node by its text, and goes to it. */
export function WorkflowSearch({
  ordered,
  onPick,
  onClose,
}: {
  ordered: GraphNode[]
  onPick: (id: string) => void
  onClose: () => void
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)
  const results = searchNodes(ordered, query)
  const current = results[Math.min(active, results.length - 1)]

  useEffect(() => input.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    list.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView?.({ block: "nearest" })
  }, [active])

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      const step = event.key === "ArrowDown" ? 1 : -1
      if (results.length === 0) return
      setActive((results.indexOf(current) + step + results.length) % results.length)
    } else if (event.key === "Enter") {
      event.preventDefault()
      if (current) onPick(current.node.id)
    } else if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
  }

  return (
    <div
      data-canvas-controls
      className={cn(
        SOLID_POPOVER,
        "absolute top-2 left-2 z-10 w-72 max-w-[calc(100%-1rem)] cursor-default rounded-xl border shadow-md"
      )}
    >
      <div className="flex items-center gap-2 py-1 pr-1 pl-3">
        <Search
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
        <input
          ref={input}
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={current && `${id}-${current.number}`}
          aria-label={translate("Search a node")}
          placeholder={translate("Search a node")}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setActive(0)
          }}
          onKeyDown={handleKeyDown}
          className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none pointer-coarse:text-base"
        />
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={translate("Close the search")}
          onClick={onClose}
        >
          <X />
        </Button>
      </div>
      {query.trim() && (
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label={translate("Search a node")}
          data-canvas-scrolls
          className="max-h-64 touch-pan-y overflow-y-auto border-t p-1"
        >
          {results.length === 0 && (
            <li
              role="presentation"
              className="px-2.5 py-2 text-sm text-muted-foreground"
            >
              {translate("No results")}
            </li>
          )}
          {results.map((result) => {
            const { node, number } = result
            const { icon: Icon, label, accent } = NODE_TYPES[node.type]

            return (
              <li
                key={node.id}
                id={`${id}-${number}`}
                role="option"
                aria-selected={result === current}
                onClick={() => onPick(node.id)}
                onMouseMove={() => setActive(results.indexOf(result))}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5",
                  result === current && "bg-muted"
                )}
              >
                <Icon aria-hidden="true" className={cn("size-4 shrink-0", accent)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{nodeSummary(node)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {number}. {label()}
                  </span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
