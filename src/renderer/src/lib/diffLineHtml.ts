import type { WordRange } from '../../../shared/wordDiff'
import { highlightLine } from './highlight'

/** Visible markers for whitespace: a dot per space, an arrow per tab. */
export function whitespaceMarkers(whitespace: string): string {
  return [...whitespace]
    .map((ch) => `<span class="${ch === '\t' ? 'ws-tab' : 'ws-space'}">${ch === '\t' ? '→' : '·'}</span>`)
    .join('')
}

/** One diff line's highlighted HTML (Prism escapes it), with trailing whitespace marked when asked. */
export function renderLineHtml(text: string, lang: string | null, showWhitespace: boolean, words?: WordRange[] | null): string {
  if (!showWhitespace) return highlightLine(text, lang, words)
  const trailingMatch = text.match(/[ \t]+$/)
  if (!trailingMatch) return highlightLine(text, lang, words)
  const main = text.slice(0, text.length - trailingMatch[0].length)
  return highlightLine(main, lang, words) + whitespaceMarkers(trailingMatch[0])
}
