import { labelPatch, parseAiReview, type PrAiReview, type PrAiReviewInput } from '../../shared/prAiReview'
import { MAX_DIFF_CHARS, MAX_FILE_CONTEXT_CHARS, MAX_TOTAL_CONTEXT_CHARS, callClaude } from './client'
import type { FileContext } from './review'

// AI review of a pull request: suggested line comments the reviewer can
// accept into their own review. Nothing here posts anything.

export function buildPrReviewPrompt(input: PrAiReviewInput, contexts: FileContext[] = []): string {
  const lines = [
    'You are reviewing a pull request as a careful senior code reviewer. Write the line comments you would leave on it.',
    `Title: ${input.title}`,
    input.body.trim() ? `Description:\n${input.body.trim().slice(0, 4000)}` : '',
    ''
  ]
  let total = 0
  const shown = contexts.filter((c) => {
    if (total >= MAX_TOTAL_CONTEXT_CHARS) return false
    total += Math.min(c.content.length, MAX_FILE_CONTEXT_CHARS)
    return true
  })
  if (shown.length) {
    lines.push('Full content of changed files after the change, for context only (check here before calling something missing or undefined):')
    for (const c of shown)
      lines.push('```' + c.path, c.content.length > MAX_FILE_CONTEXT_CHARS ? c.content.slice(0, MAX_FILE_CONTEXT_CHARS) + '\n[truncated]' : c.content, '```')
    lines.push('')
  }
  lines.push(
    'The diff. Each line starts with a label and a tab: R<n> is line n of the new file (added "+" or unchanged " "), L<n> is line n of the old file (removed "-").'
  )
  let diffChars = 0
  for (const f of input.files) {
    if (!f.patch) continue
    const text = labelPatch(f.patch).text
    if (diffChars + text.length > MAX_DIFF_CHARS) {
      lines.push(`(${f.path}: diff left out for length)`)
      continue
    }
    diffChars += text.length
    lines.push(`=== ${f.path} (${f.status})`, text)
  }
  lines.push(
    '',
    'Comment on real, concrete problems only: bugs, correctness risks, security problems, missing error handling, regressions, or clearly confusing code. No style nitpicks or praise. Each comment should read like a helpful reviewer wrote it: say what is wrong and what to do, briefly, in Markdown (use `code` for identifiers; a ```suggestion block is fine for a small fix). Put each comment on the most relevant line, using the label: side "RIGHT" with the R number, or side "LEFT" with the L number for a removed line. A point about the whole pull request goes without file and line. If it looks fine, return no comments.',
    '',
    'Respond with ONLY valid JSON, no prose outside it:',
    '{"summary": "one or two sentence overall verdict", "comments": [{"file": "path", "line": 12, "side": "RIGHT", "severity": "high|medium|low|info", "comment": "the review comment"}]}'
  )
  return lines.filter((l, i) => l !== '' || lines[i - 1] !== '').join('\n')
}

export async function reviewPullRequest(input: PrAiReviewInput, contexts: FileContext[] = []): Promise<PrAiReview> {
  const text = await callClaude(buildPrReviewPrompt(input, contexts))
  return parseAiReview(text, input.files, `ai-${Date.now()}`)
}
