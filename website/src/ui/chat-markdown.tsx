import * as React from "react"
import { Check, Copy } from "lucide-react"

import { Button } from "@/ui/button"
import { cn } from "@/ui/cn"

/** Le bouton « Copier » d'un bloc de code, qui confirme la copie. */
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = React.useState(false)
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  React.useEffect(() => () => clearTimeout(timer.current), [])

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      return
    }
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2000)
  }

  return (
    <>
      <Button variant="ghost" size="xs" onClick={copy}>
        {copied ? <Check /> : <Copy />}
        {copied ? "Copié" : "Copier"}
      </Button>
      <span className="sr-only" role="status">
        {copied ? "Code copié dans le presse-papiers" : ""}
      </span>
    </>
  )
}

/** Un bloc de code et son bouton « Copier ». */
function ChatCodeBlock({
  code,
  language,
  className,
}: {
  code: string
  language?: string
  className?: string
}) {
  return (
    <div
      data-slot="chat-code-block"
      className={cn(
        "my-3 overflow-hidden rounded-xl border border-border bg-muted/60",
        className
      )}
    >
      <div className="flex items-center justify-between border-b border-border py-1 pr-1 pl-3">
        <span className="font-mono text-xs text-muted-foreground">
          {language || "texte"}
        </span>
        <CopyButton text={code} />
      </div>
      <pre
        tabIndex={0}
        className="overflow-x-auto p-3 font-mono text-sm leading-relaxed outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
      >
        <code>{code}</code>
      </pre>
    </div>
  )
}

const inlinePattern =
  /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\[[^\]\n]+\]\([^)\s]+\))|(\*[^*\n]+\*)|(_[^_\n]+_)/g

function isSafeUrl(url: string) {
  return /^(https?:|mailto:|\/|#)/i.test(url)
}

/** Le Markdown en ligne : code, gras, italique et liens. Jamais de HTML brut. */
function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = []
  let last = 0

  for (const match of text.matchAll(inlinePattern)) {
    const index = match.index
    if (index > last) nodes.push(text.slice(last, index))
    const token = match[0]
    const key = index

    if (match[1]) {
      nodes.push(
        <code
          key={key}
          className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.9em]"
        >
          {token.slice(1, -1)}
        </code>
      )
    } else if (match[2]) {
      nodes.push(<strong key={key}>{renderInline(token.slice(2, -2))}</strong>)
    } else if (match[3]) {
      const split = token.indexOf("](")
      const label = token.slice(1, split)
      const url = token.slice(split + 2, -1)
      nodes.push(
        isSafeUrl(url) ? (
          <a
            key={key}
            href={url}
            target="_blank"
            rel="noreferrer noopener"
            className="text-primary underline underline-offset-4 hover:no-underline"
          >
            {label}
          </a>
        ) : (
          label
        )
      )
    } else {
      nodes.push(<em key={key}>{renderInline(token.slice(1, -1))}</em>)
    }
    last = index + token.length
  }

  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

type Align = "left" | "center" | "right" | undefined

const delimiterCell = /^:?-+:?$/

/** Les cellules d'une ligne de tableau : coupées aux `|` non échappés, `\|` redevient `|`. */
function splitRow(line: string) {
  return line
    .trim()
    .replace(/^\||(?<!\\)\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replace(/\\\|/g, "|"))
}

/**
 * L'en-tête et les alignements d'un tableau qui commence à la ligne `i` : une
 * ligne suivie de `|---|:--:|`, avec autant de cellules. Sinon, rien : un `|`
 * dans une phrase, ou un tableau dont les tirets ne sont pas encore arrivés,
 * reste du texte.
 */
function tableAt(lines: string[], i: number) {
  const header = lines[i]
  const delimiter = lines[i + 1]
  if (!header.includes("|") || !delimiter?.includes("|")) return

  const marks = splitRow(delimiter)
  const head = splitRow(header)
  if (
    marks.length !== head.length ||
    !marks.every((mark) => delimiterCell.test(mark))
  )
    return

  const aligns = marks.map((mark): Align => {
    if (mark.endsWith(":")) return mark.startsWith(":") ? "center" : "right"
    return mark.startsWith(":") ? "left" : undefined
  })
  return { head, aligns }
}

/** Un tableau, dans un cadre qui défile seul quand il est plus large que le message. */
function MarkdownTable({
  head,
  aligns,
  rows,
}: {
  head: string[]
  aligns: Align[]
  rows: string[][]
}) {
  return (
    <div
      data-slot="chat-table"
      role="group"
      aria-label="Tableau"
      tabIndex={0}
      className="my-3 overflow-x-auto rounded-xl border border-border outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
    >
      <table className="w-full border-collapse text-left">
        <thead className="bg-muted/60">
          <tr>
            {head.map((cell, column) => (
              <th
                key={column}
                scope="col"
                style={{ textAlign: aligns[column] }}
                className="px-3 py-2 font-medium whitespace-nowrap"
              >
                {renderInline(cell)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-border">
              {head.map((_, column) => (
                <td
                  key={column}
                  style={{ textAlign: aligns[column] }}
                  className="px-3 py-2 align-top break-normal"
                >
                  {renderInline(row[column] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const fence = /^```\s*([\w+#.-]*)\s*$/
const heading = /^(#{1,6})\s+(.*)$/
const bullet = /^\s*[-*+]\s+(.*)$/
const ordered = /^\s*\d+[.)]\s+(.*)$/

/**
 * Rend du Markdown (titres, listes, citations, tableaux, code) en éléments React.
 * Tolère le texte tronqué d'un streaming : un bloc de code non fermé s'affiche tel
 * quel, un tableau se complète au fil des lignes.
 */
function ChatMarkdown({
  children,
  className,
}: {
  children: string
  className?: string
}) {
  const lines = children.replace(/\r\n/g, "\n").split("\n")
  const blocks: React.ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const key = blocks.length

    if (!line.trim()) {
      i++
      continue
    }

    const open = line.match(fence)
    if (open) {
      const code: string[] = []
      i++
      while (i < lines.length && !fence.test(lines[i])) code.push(lines[i++])
      i++
      blocks.push(
        <ChatCodeBlock key={key} code={code.join("\n")} language={open[1]} />
      )
      continue
    }

    const title = line.match(heading)
    if (title) {
      const level = Math.min(title[1].length + 2, 6) as 3 | 4 | 5 | 6
      const Tag = `h${level}` as const
      blocks.push(
        <Tag key={key} className="mt-4 mb-2 text-base">
          {renderInline(title[2])}
        </Tag>
      )
      i++
      continue
    }

    if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) {
      blocks.push(<hr key={key} className="my-4 border-border" />)
      i++
      continue
    }

    if (line.startsWith(">")) {
      const quote: string[] = []
      while (i < lines.length && lines[i].startsWith(">"))
        quote.push(lines[i++].replace(/^>\s?/, ""))
      blocks.push(
        <blockquote
          key={key}
          className="my-3 border-l-2 border-primary/40 pl-3 text-muted-foreground"
        >
          {renderInline(quote.join(" "))}
        </blockquote>
      )
      continue
    }

    const isOrdered = ordered.test(line)
    if (isOrdered || bullet.test(line)) {
      const pattern = isOrdered ? ordered : bullet
      const items: string[] = []
      while (i < lines.length && pattern.test(lines[i]))
        items.push(lines[i++].match(pattern)![1])
      const List = isOrdered ? "ol" : "ul"
      blocks.push(
        <List
          key={key}
          className={cn(
            "my-3 space-y-1 pl-6",
            isOrdered ? "list-decimal" : "list-disc"
          )}
        >
          {items.map((item, index) => (
            <li key={index}>{renderInline(item)}</li>
          ))}
        </List>
      )
      continue
    }

    const table = tableAt(lines, i)
    if (table) {
      const rows: string[][] = []
      i += 2
      while (
        i < lines.length &&
        lines[i].includes("|") &&
        !fence.test(lines[i]) &&
        !heading.test(lines[i]) &&
        !lines[i].startsWith(">")
      ) {
        rows.push(splitRow(lines[i++]))
      }
      blocks.push(<MarkdownTable key={key} {...table} rows={rows} />)
      continue
    }

    const paragraph: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() &&
      !fence.test(lines[i]) &&
      !heading.test(lines[i]) &&
      !lines[i].startsWith(">") &&
      !bullet.test(lines[i]) &&
      !ordered.test(lines[i]) &&
      !tableAt(lines, i)
    ) {
      paragraph.push(lines[i++])
    }
    blocks.push(
      <p key={key} className="my-3 leading-relaxed">
        {renderInline(paragraph.join(" "))}
      </p>
    )
  }

  return (
    <div
      data-slot="chat-markdown"
      className={cn(
        "text-sm break-words [&>*:first-child]:mt-0 [&>*:last-child]:mb-0",
        className
      )}
    >
      {blocks}
    </div>
  )
}

export { ChatCodeBlock, ChatMarkdown, CopyButton }
