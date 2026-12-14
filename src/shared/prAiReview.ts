// AI review of a pull request in the review screen: Claude suggests line
// comments, which the reviewer accepts (as pending drafts), edits or
// dismisses. Nothing is posted until the reviewer sends their review.

import type { AiFinding } from './types'
import type { DiffSide, PrFile } from './prReview'

export interface PrAiSuggestion {
  id: string
  /** The file and line it's about; general suggestions (no line in the diff) leave these out. */
  path?: string
  line?: number
  side?: DiffSide
  severity: AiFinding['severity']
  /** The review comment, in Markdown, ready to post. */
  body: string
}

export interface PrAiReview {
  summary?: string
  suggestions: PrAiSuggestion[]
}

/** What the AI is given about the pull request; the renderer already has all of it. */
export interface PrAiReviewInput {
  title: string
  body: string
  headSha: string
  files: Pick<PrFile, 'path' | 'status' | 'patch'>[]
}

const SEVERITIES: AiFinding['severity'][] = ['high', 'medium', 'low', 'info']

/**
 * A file's patch with each line labelled by where a comment on it would go:
 * `R12` for a line of the new file (added or unchanged), `L7` for a removed
 * line of the old one. Also returns every label, to check the model's answers
 * against (GitHub only accepts comments on lines in the diff).
 */
export function labelPatch(patch: string): { text: string; anchors: Set<string> } {
  const out: string[] = []
  const anchors = new Set<string>()
  let oldLine = 0
  let newLine = 0
  for (const raw of patch.split('\n')) {
    const hunk = raw.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
    if (hunk) {
      oldLine = Number(hunk[1])
      newLine = Number(hunk[2])
      out.push(raw)
      continue
    }
    if (raw.startsWith('\\')) continue
    const kind = raw[0]
    if (kind === '-') {
      anchors.add(`LEFT:${oldLine}`)
      out.push(`L${oldLine++}\t-${raw.slice(1)}`)
    } else if (kind === '+') {
      anchors.add(`RIGHT:${newLine}`)
      out.push(`R${newLine++}\t+${raw.slice(1)}`)
    } else if (kind === ' ' || raw === '') {
      anchors.add(`RIGHT:${newLine}`)
      out.push(`R${newLine++}\t ${raw.slice(1)}`)
      oldLine++
    }
  }
  return { text: out.join('\n'), anchors }
}

/** Reads Claude's JSON answer, keeping line suggestions only where the diff has that line. */
export function parseAiReview(text: string, files: PrAiReviewInput['files'], idPrefix = 'ai'): PrAiReview {
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) throw new Error("The AI review didn't come back as JSON. Try again.")
  let parsed: { summary?: unknown; comments?: unknown }
  try {
    parsed = JSON.parse(match[0]) as typeof parsed
  } catch {
    throw new Error("The AI review didn't come back as JSON. Try again.")
  }
  const anchors = new Map(files.filter((f) => f.patch).map((f) => [f.path, labelPatch(f.patch!).anchors]))
  const suggestions: PrAiSuggestion[] = []
  const items = Array.isArray(parsed.comments) ? (parsed.comments as unknown[]) : []
  items.forEach((item, i) => {
    if (!item || typeof item !== 'object') return
    const c = item as Record<string, unknown>
    const body = typeof c.comment === 'string' ? c.comment.trim() : ''
    if (!body) return
    const severity = SEVERITIES.includes(c.severity as AiFinding['severity']) ? (c.severity as AiFinding['severity']) : 'info'
    const side: DiffSide = c.side === 'LEFT' ? 'LEFT' : 'RIGHT'
    const line = typeof c.line === 'number' ? c.line : Number(String(c.line ?? '').replace(/^[LR]/, ''))
    const path = typeof c.file === 'string' ? c.file : undefined
    const onDiff = path && Number.isInteger(line) && anchors.get(path)?.has(`${side}:${line}`)
    suggestions.push(
      onDiff
        ? { id: `${idPrefix}-${i}`, path, line, side, severity, body }
        : // Not on a line of the diff: it can still go in the review summary.
          { id: `${idPrefix}-${i}`, severity, body: path ? `\`${path}\`: ${body}` : body }
    )
  })
  return { summary: typeof parsed.summary === 'string' ? parsed.summary : undefined, suggestions }
}
