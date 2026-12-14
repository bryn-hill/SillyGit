import { useState, type JSX } from 'react'
import type { DraftReviewComment, PrReviewThread } from '../../../../shared/prReview'
import type { PrAiSuggestion } from '../../../../shared/prAiReview'
import { timeAgo } from '../../lib/timeAgo'
import Avatar from '../Avatar'
import RichText from '../RichText'

export function Body({ text, html }: { text: string; html?: string }): JSX.Element {
  return text.trim() ? <RichText className="pr-body-text" markdown={text} html={html} /> : <div className="pr-body-empty">No description.</div>
}

export function CommentBox({
  placeholder,
  submitLabel,
  initial = '',
  autoFocus,
  onSubmit,
  onCancel
}: {
  placeholder: string
  submitLabel: string
  initial?: string
  autoFocus?: boolean
  onSubmit: (body: string) => Promise<boolean> | boolean
  onCancel?: () => void
}): JSX.Element {
  const [text, setText] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(false)
  const submit = async (): Promise<void> => {
    if (!text.trim()) return
    setBusy(true)
    const done = await onSubmit(text)
    setBusy(false)
    if (done) setText('')
  }
  return (
    <div className="pr-comment-box">
      {preview ? (
        <div className="pr-comment-preview" data-testid="pr-comment-preview">
          {text.trim() ? <RichText className="pr-body-text" markdown={text} /> : <div className="pr-body-empty">Nothing to preview.</div>}
        </div>
      ) : (
        <textarea
          value={text}
          placeholder={placeholder}
          autoFocus={autoFocus}
          rows={3}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              void submit()
            }
            if (e.key === 'Escape' && onCancel) onCancel()
          }}
        />
      )}
      <div className="pr-comment-box-actions">
        <button className="link-button pr-preview-toggle" aria-pressed={preview} onClick={() => setPreview((v) => !v)}>
          {preview ? 'Edit' : 'Preview'}
        </button>
        <span className="pr-comment-box-hint">Markdown supported</span>
        {onCancel && (
          <button className="subtle" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button className="pr-primary" disabled={busy || !text.trim()} onClick={() => void submit()}>
          {busy ? 'Sending…' : submitLabel}
        </button>
      </div>
    </div>
  )
}

export function CommentView({
  author,
  createdAt,
  body,
  bodyHtml
}: {
  author: string
  createdAt: string
  body: string
  bodyHtml?: string
}): JSX.Element {
  return (
    <div className="pr-comment">
      <div className="pr-comment-head">
        <Avatar name={author} size={18} />
        <span className="pr-comment-author">{author}</span>
        <span className="pr-comment-time">{createdAt ? timeAgo(createdAt) : ''}</span>
      </div>
      {(body.trim() || bodyHtml) && <RichText className="pr-body-text" markdown={body} html={bodyHtml} />}
    </div>
  )
}

export function ThreadView({
  thread,
  onReply,
  onResolve
}: {
  thread: PrReviewThread
  onReply: (thread: PrReviewThread, body: string) => Promise<boolean>
  onResolve: (thread: PrReviewThread, resolved: boolean) => void
}): JSX.Element {
  const [open, setOpen] = useState(!thread.isResolved)
  const [replying, setReplying] = useState(false)
  return (
    <div className={`pr-thread ${thread.isResolved ? 'resolved' : ''}`} data-testid="pr-thread">
      <div className="pr-thread-head">
        <button className="link-button" onClick={() => setOpen((v) => !v)}>
          {open ? '▾' : '▸'} {thread.comments[0]?.author ?? 'Thread'}
          {thread.comments.length > 1 ? ` and ${thread.comments.length - 1} more` : ''}
        </button>
        {thread.isResolved && <span className="pr-tag">Resolved</span>}
        {thread.isOutdated && <span className="pr-tag">Outdated</span>}
        <span className="pr-thread-spacer" />
        <button className="subtle" onClick={() => onResolve(thread, !thread.isResolved)}>
          {thread.isResolved ? 'Unresolve' : 'Resolve'}
        </button>
      </div>
      {open && (
        <>
          {thread.isOutdated && thread.diffHunk && <pre className="pr-thread-hunk">{thread.diffHunk}</pre>}
          {thread.comments.map((c) => (
            <CommentView key={c.id} {...c} />
          ))}
          {replying ? (
            <CommentBox
              placeholder="Reply…"
              submitLabel="Reply"
              autoFocus
              onSubmit={async (body) => {
                const ok = await onReply(thread, body)
                if (ok) setReplying(false)
                return ok
              }}
              onCancel={() => setReplying(false)}
            />
          ) : (
            <button className="pr-reply-button" onClick={() => setReplying(true)}>
              Reply…
            </button>
          )}
        </>
      )}
    </div>
  )
}

export function DraftView({
  draft,
  onEdit,
  onDelete
}: {
  draft: DraftReviewComment
  onEdit: (body: string) => void
  onDelete: () => void
}): JSX.Element {
  const [editing, setEditing] = useState(false)
  if (editing)
    return (
      <div className="pr-thread pr-draft">
        <CommentBox
          placeholder="Leave a comment"
          submitLabel="Update comment"
          initial={draft.body}
          autoFocus
          onSubmit={(body) => {
            onEdit(body)
            setEditing(false)
            return true
          }}
          onCancel={() => setEditing(false)}
        />
      </div>
    )
  return (
    <div className="pr-thread pr-draft" data-testid="pr-draft">
      <div className="pr-thread-head">
        <span className="pr-tag pr-tag-pending">Pending</span>
        {draft.startLine != null && draft.startLine < draft.line && (
          <span className="pr-comment-time">
            lines {draft.startLine}–{draft.line}
          </span>
        )}
        <span className="pr-thread-spacer" />
        <button className="subtle" onClick={() => setEditing(true)}>
          Edit
        </button>
        <button className="subtle" onClick={onDelete}>
          Delete
        </button>
      </div>
      <RichText className="pr-body-text" markdown={draft.body} />
    </div>
  )
}

const SEVERITY_TEXT: Record<PrAiSuggestion['severity'], string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  info: 'Note'
}

/** A comment the AI review suggests: nothing is sent until it's accepted and the review goes out. */
export function SuggestionView({
  suggestion,
  acceptLabel = 'Accept',
  onAccept,
  onDismiss
}: {
  suggestion: PrAiSuggestion
  acceptLabel?: string
  onAccept: (body: string) => void
  onDismiss: () => void
}): JSX.Element {
  const [editing, setEditing] = useState(false)
  return (
    <div className="pr-thread pr-suggestion" data-testid="pr-ai-suggestion">
      <div className="pr-thread-head">
        <span className="pr-tag pr-tag-ai">✨ Suggested</span>
        <span className={`pr-tag pr-severity-${suggestion.severity}`}>{SEVERITY_TEXT[suggestion.severity]}</span>
        <span className="pr-thread-spacer" />
        {!editing && (
          <>
            <button className="pr-verdict pr-suggestion-accept" onClick={() => onAccept(suggestion.body)}>
              {acceptLabel}
            </button>
            <button className="subtle" onClick={() => setEditing(true)}>
              Edit
            </button>
            <button className="subtle" onClick={onDismiss}>
              Dismiss
            </button>
          </>
        )}
      </div>
      {editing ? (
        <CommentBox
          placeholder="Edit the suggestion"
          submitLabel={acceptLabel}
          initial={suggestion.body}
          autoFocus
          onSubmit={(body) => {
            onAccept(body)
            return true
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <RichText className="pr-body-text" markdown={suggestion.body} />
      )}
    </div>
  )
}
