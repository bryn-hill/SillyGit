import { Fragment, useContext, useEffect, useMemo, useRef, useState, type JSX, type MouseEvent, type ReactNode } from 'react'
import {
  threadsByLine,
  type DiffSide,
  type DraftReviewComment,
  type PrFile,
  type PrReviewThread
} from '../../../../shared/prReview'
import { pairForSplit, renderFileDiff, type RenderedDiffLine } from '../../lib/diffRender'
import { DiffLayoutContext } from '../../lib/diffLayout'
import { renderLineHtml } from '../../lib/diffLineHtml'
import { languageForPath } from '../../lib/highlight'
import { FileViewPane } from '../FileDiffViewer'
import { CommentBox, DraftView, SuggestionView, ThreadView } from './comments'
import type { PrAiSuggestion } from '../../../../shared/prAiReview'

// A pull request file's diff with the main diff viewer's tools (unified or
// side by side, the whole file, change navigation, whitespace and wrapping)
// plus the review's line comments under the lines they're on.

export interface Composer {
  path: string
  side: DiffSide
  line: number
  startLine?: number
}

/** Which side and line a diff row is commented on: removed lines on the old side, the rest on the new. */
function rowAnchor(line: RenderedDiffLine): { side: DiffSide; line: number } {
  return line.type === 'remove' ? { side: 'LEFT', line: line.oldLine! } : { side: 'RIGHT', line: line.newLine! }
}

interface Props {
  repoPath: string
  headSha: string
  file: PrFile
  threads: PrReviewThread[]
  drafts: DraftReviewComment[]
  /** The AI review's suggested comments still waiting for a decision. */
  suggestions: PrAiSuggestion[]
  onAcceptSuggestion: (suggestion: PrAiSuggestion, body: string) => void
  onDismissSuggestion: (suggestion: PrAiSuggestion) => void
  composer: Composer | null
  onStartComment: (anchor: Composer, extend: boolean) => void
  onAddDraft: (body: string) => void
  onCancelComment: () => void
  onEditDraft: (id: string, body: string) => void
  onDeleteDraft: (id: string) => void
  onReply: (thread: PrReviewThread, body: string) => Promise<boolean>
  onResolve: (thread: PrReviewThread, resolved: boolean) => void
}

export default function FileDiff(props: Props): JSX.Element {
  const { repoPath, headSha, file, threads, drafts, composer, onStartComment } = props
  const { onAddDraft, onCancelComment, onEditDraft, onDeleteDraft, onReply, onResolve } = props
  const { suggestions, onAcceptSuggestion, onDismissSuggestion } = props
  const lang = languageForPath(file.path)
  const { layout, setLayout } = useContext(DiffLayoutContext)
  const [mode, setMode] = useState<'diff' | 'file'>('diff')
  const [showWhitespace, setShowWhitespace] = useState(false)
  const [wrapLines, setWrapLines] = useState(false)
  const [showMenu, setShowMenu] = useState(false)
  const [activeHunk, setActiveHunk] = useState(0)
  const hunkRefs = useRef<Array<HTMLDivElement | null>>([])

  // Another file: back to its diff, from the top.
  const [shownPath, setShownPath] = useState(file.path)
  if (shownPath !== file.path) {
    setShownPath(file.path)
    setMode('diff')
    setActiveHunk(0)
  }

  // The whole file at the pull request's head, for File View.
  const fileRequest = `${repoPath}\0${headSha}\0${file.path}`
  const [content, setContent] = useState<{ request: string; text: string | null; error?: string } | null>(null)
  const fileLoaded = content?.request === fileRequest
  useEffect(() => {
    if (mode !== 'file' || file.status === 'removed') return
    let cancelled = false
    window.api.prFileAtHead(repoPath, file.path, headSha).then((res) => {
      if (!cancelled) setContent({ request: fileRequest, text: res.ok ? res.data : null, error: res.ok ? undefined : res.error })
    })
    return () => {
      cancelled = true
    }
  }, [mode, repoPath, file.path, file.status, headSha, fileRequest])

  const hunks = useMemo(
    () => (file.patch ? renderFileDiff(`diff --git a/${file.path} b/${file.path}\n${file.patch}\n`) : []),
    [file.path, file.patch]
  )
  const { byLine, outdated } = useMemo(() => threadsByLine(threads, file.path), [threads, file.path])
  const inComposerRange = (side: DiffSide, line: number): boolean =>
    !!composer &&
    composer.path === file.path &&
    composer.side === side &&
    line <= composer.line &&
    line >= (composer.startLine ?? composer.line)

  const gotoHunk = (index: number): void => {
    if (hunks.length === 0) return
    const next = (index + hunks.length) % hunks.length
    setActiveHunk(next)
    hunkRefs.current[next]?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }

  const threadProps = { onReply, onResolve }

  /** The threads, drafts and open comment box under a line, or null when there are none. */
  const inline = (line: RenderedDiffLine): ReactNode => {
    const anchor = rowAnchor(line)
    const here = [...(byLine.get(`${anchor.side}:${anchor.line}`) ?? [])]
    // A comment on an unchanged line may sit on either side.
    if (line.type === 'context') here.push(...(byLine.get(`LEFT:${line.oldLine}`) ?? []))
    const pending = drafts.filter((d) => d.path === file.path && d.side === anchor.side && d.line === anchor.line)
    const composing = composer?.path === file.path && composer.side === anchor.side && composer.line === anchor.line
    const suggested = suggestions.filter((x) => x.path === file.path && x.side === anchor.side && x.line === anchor.line)
    if (here.length === 0 && pending.length === 0 && suggested.length === 0 && !composing) return null
    return (
      <div className="pr-inline" key={`${anchor.side}:${anchor.line}`}>
        {here.map((t) => (
          <ThreadView key={t.id} thread={t} {...threadProps} />
        ))}
        {suggested.map((x) => (
          <SuggestionView
            key={x.id}
            suggestion={x}
            onAccept={(body) => onAcceptSuggestion(x, body)}
            onDismiss={() => onDismissSuggestion(x)}
          />
        ))}
        {pending.map((d) => (
          <DraftView key={d.id} draft={d} onEdit={(body) => onEditDraft(d.id, body)} onDelete={() => onDeleteDraft(d.id)} />
        ))}
        {composing && (
          <div className="pr-thread pr-draft">
            <CommentBox
              placeholder={
                composer.startLine != null && composer.startLine < composer.line
                  ? `Comment on lines ${composer.startLine}–${composer.line}`
                  : 'Leave a comment'
              }
              submitLabel="Add review comment"
              autoFocus
              onSubmit={(body) => {
                onAddDraft(body)
                return true
              }}
              onCancel={onCancelComment}
            />
          </div>
        )}
      </div>
    )
  }

  const addButton = (line: RenderedDiffLine): JSX.Element => {
    const anchor = rowAnchor(line)
    return (
      <button
        className="pr-add-comment"
        title="Comment on this line (Shift-click to comment on a range)"
        aria-label={`Comment on line ${anchor.line}`}
        onClick={(e: MouseEvent) => onStartComment({ path: file.path, ...anchor }, e.shiftKey)}
      >
        +
      </button>
    )
  }

  const code = (line: RenderedDiffLine | null): JSX.Element => (
    <span
      className="line-code"
      dangerouslySetInnerHTML={{ __html: line ? renderLineHtml(line.text, lang, showWhitespace, line.words) || ' ' : '' }}
    />
  )

  const rowProps = (line: RenderedDiffLine): Record<string, string | number> => {
    const anchor = rowAnchor(line)
    return { 'data-testid': 'pr-diff-row', 'data-side': anchor.side, 'data-line': anchor.line }
  }

  const unified = (
    <div className="diff-unified pr-diff">
      {hunks.map((hunk, hi) => (
        <div
          key={hunk.id}
          ref={(el) => {
            hunkRefs.current[hi] = el
          }}
          className={`diff-hunk-block ${hi === activeHunk ? 'active' : ''}`}
        >
          <div className="diff-hunk-bar">
            <span className="diff-hunk-header-text">{hunk.header}</span>
          </div>
          {hunk.lines.map((line, li) => {
            const anchor = rowAnchor(line)
            return (
              <Fragment key={li}>
                <div
                  className={`diff-row diff-row-${line.type} ${inComposerRange(anchor.side, anchor.line) ? 'pr-row-selected' : ''}`}
                  {...rowProps(line)}
                >
                  <span className="gutter-num gutter-old">{line.oldLine ?? ''}</span>
                  <span className="gutter-num gutter-new">{line.newLine ?? ''}</span>
                  {addButton(line)}
                  <span className="gutter-marker">{line.type === 'add' ? '+' : line.type === 'remove' ? '−' : ' '}</span>
                  {code(line)}
                </div>
                {inline(line)}
              </Fragment>
            )
          })}
        </div>
      ))}
    </div>
  )

  const split = (
    <div className="diff-split pr-diff" data-testid="split-diff">
      {hunks.map((hunk, hi) => (
        <div
          key={hunk.id}
          ref={(el) => {
            hunkRefs.current[hi] = el
          }}
          className={`diff-hunk-block ${hi === activeHunk ? 'active' : ''}`}
        >
          <div className="diff-hunk-bar">
            <span className="diff-hunk-header-text">{hunk.header}</span>
          </div>
          <div className="diff-split-rows">
            {pairForSplit(hunk.lines).map((row, ri) => {
              // An unchanged line is the same line on both sides; its comments show once.
              const lines = [row.left, row.right].filter((l, i, all): l is RenderedDiffLine => !!l && all.indexOf(l) === i)
              const below = lines.map(inline).filter(Boolean)
              return (
                <Fragment key={ri}>
                  <div className="diff-split-row">
                    {(['old', 'new'] as const).map((side) => {
                      const line = side === 'old' ? row.left : row.right
                      // An unchanged line is commented on from the new side only.
                      const commentable = line && !(side === 'old' && line.type === 'context')
                      const anchor = line && rowAnchor(line)
                      return (
                        <div
                          key={side}
                          className={`diff-split-cell diff-row-${line?.type ?? 'blank'} ${
                            anchor && commentable && inComposerRange(anchor.side, anchor.line) ? 'pr-row-selected' : ''
                          }`}
                          {...(line && commentable ? rowProps(line) : {})}
                        >
                          <span className="gutter-num">{(side === 'old' ? line?.oldLine : line?.newLine) ?? ''}</span>
                          {line && commentable ? addButton(line) : <span className="pr-add-comment-space" />}
                          {code(line)}
                        </div>
                      )
                    })}
                  </div>
                  {below.length > 0 && <div className="pr-split-inline">{below}</div>}
                </Fragment>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )

  return (
    <div className="pr-file-diff file-diff-viewer" data-testid="pr-file-diff">
      <div className="diff-toolbar pr-diff-toolbar">
        <div className="diff-toolbar-left pr-file-diff-header">
          <span className="pr-file-diff-path" title={file.path}>
            {file.previousPath ? `${file.previousPath} → ` : ''}
            {file.path}
          </span>
          <span className="launchpad-stat-add">+{file.additions}</span>
          <span className="launchpad-stat-del">-{file.deletions}</span>
        </div>
        <div className="diff-toolbar-right">
          <div className="toggle-group">
            <button
              className={mode === 'file' ? 'active' : ''}
              onClick={() => setMode('file')}
              disabled={file.status === 'removed'}
              title="The whole file as the pull request leaves it"
            >
              File View
            </button>
            <button className={mode === 'diff' ? 'active' : ''} onClick={() => setMode('diff')}>
              Diff View
            </button>
          </div>
          {mode === 'diff' && (
            <div className="hunk-nav">
              <button className="icon-button" onClick={() => gotoHunk(activeHunk - 1)} disabled={hunks.length === 0} title="Previous change">
                ↑
              </button>
              <span className="hunk-nav-count">{hunks.length ? `${activeHunk + 1}/${hunks.length}` : '0/0'}</span>
              <button className="icon-button" onClick={() => gotoHunk(activeHunk + 1)} disabled={hunks.length === 0} title="Next change">
                ↓
              </button>
            </div>
          )}
          {mode === 'diff' && (
            <div className="toggle-group diff-layout-toggle" role="group" aria-label="Diff layout">
              <button
                className={layout === 'unified' ? 'active' : ''}
                aria-pressed={layout === 'unified'}
                onClick={() => setLayout('unified')}
                title="Old and new lines in one column"
              >
                Unified
              </button>
              <button
                className={layout === 'split' ? 'active' : ''}
                aria-pressed={layout === 'split'}
                onClick={() => setLayout('split')}
                title="Old on the left, new on the right"
              >
                Side by side
              </button>
            </div>
          )}
          <button
            className={`icon-button ${showWhitespace ? 'active' : ''}`}
            onClick={() => setShowWhitespace((v) => !v)}
            title="Show trailing whitespace"
            aria-pressed={showWhitespace}
          >
            ¶
          </button>
          <div className="menu-wrap">
            <button className="icon-button" onClick={() => setShowMenu((v) => !v)} title="More actions" aria-label="More actions">
              ☰
            </button>
            {showMenu && (
              <>
                <div className="dropdown-backdrop" onClick={() => setShowMenu(false)} />
                <div className="diff-menu">
                  <label className="diff-menu-item">
                    <input type="checkbox" checked={wrapLines} onChange={(e) => setWrapLines(e.target.checked)} />
                    Wrap long lines
                  </label>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      <div className={`diff-body ${wrapLines ? 'wrap' : ''}`} data-testid="diff-scroller">
        {outdated.length > 0 && mode === 'diff' && (
          <div className="pr-outdated">
            {outdated.map((t) => (
              <ThreadView key={t.id} thread={t} {...threadProps} />
            ))}
          </div>
        )}
        {mode === 'file' ? (
          fileLoaded && content.text == null ? (
            <div className="diff-empty">Couldn't load the file: {content.error}</div>
          ) : (
            <FileViewPane content={fileLoaded ? content.text : null} lang={lang} loading={!fileLoaded} showWhitespace={showWhitespace} />
          )
        ) : hunks.length === 0 ? (
          <div className="diff-empty">
            {file.patch == null ? 'No diff for this file (binary or too large).' : 'No changes.'}
          </div>
        ) : layout === 'split' ? (
          split
        ) : (
          unified
        )}
      </div>
    </div>
  )
}
