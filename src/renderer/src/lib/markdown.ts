import { Marked } from 'marked'

// Markdown for pull request descriptions and comments, as GitHub and Azure
// DevOps write it (GFM: tables, task lists, strikethrough, autolinks, raw
// HTML). The HTML this makes is never injected: RichText walks it and builds
// React elements from an allow list.

const md = new Marked({ gfm: true, breaks: true, async: false })

const FENCE_RE = /^\s{0,3}(```|~~~)/
const LIST_ITEM_RE = /^(\s*)([-*+]|\d+[.)])(\s+|$)/
const HEADING_RE = /^\s{0,3}#{1,6}(\s|$)/

function indentOf(line: string): number {
  return line.match(/^ */)![0].length
}

/**
 * PR templates often indent their checklists under a heading:
 *
 *     ## Did you write unit tests?
 *         - [x] Yes
 *
 * CommonMark reads four leading spaces there as a code block, which shows the
 * raw `- [x]`. Nobody means a code block that is only list items, so such a
 * block is shifted left until it parses as the list it looks like. Fenced code
 * and lists that really are nested stay as they are.
 */
export function unindentStrayLists(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  // Tabs at the start of a line count as four spaces, as CommonMark has it.
  for (let i = 0; i < lines.length; i++) lines[i] = lines[i].replace(/^[ \t]+/, (ws) => ws.replace(/\t/g, '    '))
  let fence: string | null = null
  let inList = false
  let lastBlank = true
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const fenceMatch = line.match(FENCE_RE)
    if (fence) {
      if (fenceMatch && fenceMatch[1] === fence) fence = null
      continue
    }
    if (fenceMatch) {
      fence = fenceMatch[1]
      inList = false
      lastBlank = false
      continue
    }
    if (!line.trim()) {
      lastBlank = true
      continue
    }
    const indent = indentOf(line)
    const item = LIST_ITEM_RE.test(line)
    const startsCode = indent >= 4 && !inList && (lastBlank || HEADING_RE.test(lines[i - 1] ?? ''))
    if (startsCode && item) {
      // Take the whole indented run and re-indent it as a list: each distinct
      // item indent becomes one nesting level (four spaces, which nests under
      // both "- " and "1. " items); other lines sit inside the item above.
      let j = i
      while (j < lines.length && (!lines[j].trim() || indentOf(lines[j]) >= indent)) j++
      const levels = [...new Set(lines.slice(i, j).filter((l) => LIST_ITEM_RE.test(l)).map(indentOf))].sort((a, b) => a - b)
      const levelOf = (n: number): number => levels.filter((l) => l <= n).length - 1
      let itemLevel = 0
      for (let k = i; k < j; k++) {
        if (!lines[k].trim()) continue
        const own = indentOf(lines[k])
        if (LIST_ITEM_RE.test(lines[k])) {
          itemLevel = levelOf(own)
          lines[k] = ' '.repeat(itemLevel * 4) + lines[k].trimStart()
        } else lines[k] = ' '.repeat(itemLevel * 4 + 2) + lines[k].trimStart()
      }
      inList = true
      lastBlank = false
      i = j - 1
      continue
    }
    if (item) inList = true
    else if (HEADING_RE.test(line) || (indent === 0 && lastBlank)) inList = false
    lastBlank = false
  }
  return lines.join('\n')
}

/** The HTML for a Markdown body; untrusted, so only ever handed to RichText. */
export function markdownToHtml(text: string): string {
  return md.parse(unindentStrayLists(text)) as string
}

/** The language named on a code block, from GitHub's or marked's classes. */
export function codeLanguage(classNames: string): string | null {
  const m = classNames.match(/(?:^|\s)(?:language|lang|highlight-source)-([\w+#.-]+)/)
  return m ? m[1] : null
}

/** Whether a link can be opened outside the app. */
export function isExternalLink(href: string): boolean {
  return /^(https?:|mailto:)/i.test(href)
}
