import { Suspense, use, useMemo, type CSSProperties, type JSX, type ReactNode } from 'react'
import { highlightLine, languageForPath } from '../lib/highlight'
import { codeLanguage, isExternalLink, markdownToHtml } from '../lib/markdown'
import { remoteImage } from '../lib/remoteImages'

// Pull request descriptions and comments: Markdown (or the HTML GitHub
// already rendered from it) shown as React elements. Nothing from the body is
// injected as markup: the HTML is parsed in an inert document and only the
// tags below are rebuilt, with only the attributes they need. Code blocks go
// through Prism, which escapes its input.

const PASS_THROUGH = new Set([
  'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'b', 'em', 'i', 'del', 's', 'strike', 'ins', 'u',
  'mark', 'sub', 'sup', 'kbd', 'code', 'blockquote', 'ul', 'li', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'caption',
  'details', 'summary', 'dl', 'dt', 'dd', 'small', 'abbr', 'cite', 'q', 'var', 'samp'
])

/** Dropped with everything inside them. */
const DROP = new Set([
  'script', 'style', 'template', 'iframe', 'object', 'embed', 'noscript', 'svg', 'math', 'form', 'button', 'select',
  'textarea', 'link', 'meta', 'base', 'head', 'title', 'clipboard-copy', 'source', 'track', 'audio', 'canvas'
])

function openLink(href: string): void {
  if (isExternalLink(href)) void window.api.openExternal(href)
}

function alignStyle(el: Element): CSSProperties | undefined {
  const align = (el.getAttribute('align') ?? (el as HTMLElement).style?.textAlign ?? '').toLowerCase()
  return align === 'left' || align === 'right' || align === 'center' ? { textAlign: align } : undefined
}

function size(value: string | null): number | undefined {
  const n = value ? parseInt(value, 10) : NaN
  return n > 0 && n < 10000 ? n : undefined
}

function Img({ src, alt, width, height }: { src: string; alt: string; width?: number; height?: number }): JSX.Element {
  const placeholder = (
    <span className="rt-image-loading" style={{ width: width ?? undefined, height: height ? Math.min(height, 240) : undefined }}>
      {alt || 'Image'}
    </span>
  )
  return (
    <Suspense fallback={placeholder}>
      <LoadedImg src={src} alt={alt} width={width} height={height} />
    </Suspense>
  )
}

function LoadedImg({ src, alt, width, height }: { src: string; alt: string; width?: number; height?: number }): JSX.Element {
  const data = use(remoteImage(src))
  const external = isExternalLink(src)
  if (!data)
    return (
      <a
        className="rt-image-missing"
        href={external ? src : undefined}
        title={external ? `Couldn't load the image. Open ${src}` : "Couldn't load the image"}
        onClick={(e) => {
          e.preventDefault()
          openLink(src)
        }}
      >
        🖼 {alt || 'Image'}
      </a>
    )
  return <img className="rt-image" src={data} alt={alt} width={width} height={width ? undefined : height} />
}

function CodeBlock({ pre }: { pre: Element }): JSX.Element {
  const code = pre.querySelector('code')
  const lang =
    codeLanguage(code?.getAttribute('class') ?? '') ??
    codeLanguage(pre.getAttribute('lang') ? `lang-${pre.getAttribute('lang')}` : '') ??
    codeLanguage(pre.parentElement?.getAttribute('class') ?? '')
  const text = (code ?? pre).textContent?.replace(/\n$/, '') ?? ''
  const language = lang ? (languageForPath(`file.${lang}`) ?? lang.toLowerCase()) : null
  return (
    <pre className="rt-code">
      <code dangerouslySetInnerHTML={{ __html: highlightLine(text, language) }} />
    </pre>
  )
}

function children(node: Node, key: string): ReactNode[] {
  return Array.from(node.childNodes, (child, i) => toReact(child, `${key}.${i}`))
}

function toReact(node: Node, key: string): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent
  if (node.nodeType !== Node.ELEMENT_NODE) return null
  const el = node as Element
  const tag = el.tagName.toLowerCase()
  if (DROP.has(tag)) return null

  switch (tag) {
    case 'a': {
      const href = el.getAttribute('href') ?? ''
      // An image GitHub wraps in a link to itself opens at full size from the image instead.
      return (
        <a
          key={key}
          href={isExternalLink(href) ? href : undefined}
          title={isExternalLink(href) ? href : undefined}
          onClick={(e) => {
            e.preventDefault()
            openLink(href)
          }}
        >
          {children(el, key)}
        </a>
      )
    }
    case 'img': {
      const src = el.getAttribute('data-canonical-src') && !el.getAttribute('src') ? el.getAttribute('data-canonical-src')! : el.getAttribute('src') ?? ''
      if (!src) return null
      return <Img key={key} src={src} alt={el.getAttribute('alt') ?? ''} width={size(el.getAttribute('width'))} height={size(el.getAttribute('height'))} />
    }
    case 'video': {
      const src = el.getAttribute('src') ?? el.querySelector('source')?.getAttribute('src') ?? ''
      return isExternalLink(src) ? (
        <a key={key} href={src} onClick={(e) => (e.preventDefault(), openLink(src))}>
          ▶ Video
        </a>
      ) : null
    }
    case 'input':
      return el.getAttribute('type') === 'checkbox' ? (
        <input key={key} type="checkbox" className="rt-task" checked={el.hasAttribute('checked')} disabled readOnly />
      ) : null
    case 'pre':
      return <CodeBlock key={key} pre={el} />
    case 'ol': {
      const start = size(el.getAttribute('start'))
      return (
        <ol key={key} start={start}>
          {children(el, key)}
        </ol>
      )
    }
    case 'th':
    case 'td': {
      const Tag = tag
      return (
        <Tag key={key} style={alignStyle(el)}>
          {children(el, key)}
        </Tag>
      )
    }
    case 'div':
    case 'section':
    case 'article':
    case 'figure':
    case 'figcaption':
    case 'center':
      return (
        <div key={key} style={tag === 'center' ? { textAlign: 'center' } : alignStyle(el)}>
          {children(el, key)}
        </div>
      )
    case 'details':
      return (
        <details key={key} open={el.hasAttribute('open')}>
          {children(el, key)}
        </details>
      )
    // Void elements: never pass children, even an empty array trips React's void-element check.
    case 'br':
      return <br key={key} />
    case 'hr':
      return <hr key={key} />
  }
  if (PASS_THROUGH.has(tag)) {
    const Tag = tag as 'p'
    const className = tag === 'li' && el.querySelector(':scope > input[type=checkbox]') ? 'rt-task-item' : undefined
    const style = tag === 'p' || /^h\d$/.test(tag) ? alignStyle(el) : undefined
    return (
      <Tag key={key} className={className} style={style}>
        {children(el, key)}
      </Tag>
    )
  }
  // Anything else (span, g-emoji, picture, custom elements): keep what's inside.
  return <span key={key}>{children(el, key)}</span>
}

function render(html: string): ReactNode[] {
  // DOMParser documents are inert: no scripts run and no images load.
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return children(doc.body, 'n')
}

interface Props {
  /** The body as written. */
  markdown: string
  /** The host's own rendering of it, when it gave one (GitHub). */
  html?: string
  className?: string
}

/** A pull request body or comment, rendered. */
export default function RichText({ markdown, html, className }: Props): JSX.Element {
  // Memoised so a long thread doesn't re-parse on every keystroke in a comment box.
  const nodes = useMemo(() => render(html ?? markdownToHtml(markdown)), [html, markdown])
  return <div className={`rich-text ${className ?? ''}`}>{nodes}</div>
}
