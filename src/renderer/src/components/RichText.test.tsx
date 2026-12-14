// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RichText from './RichText'

const prImage = vi.fn()
const openExternal = vi.fn()

beforeEach(() => {
  prImage.mockReset()
  openExternal.mockReset()
  ;(window as unknown as { api: unknown }).api = { prImage, openExternal }
})

afterEach(cleanup)

describe('RichText', () => {
  it('renders Markdown as elements', () => {
    const { container } = render(<RichText markdown={'## Overview\n\n- [x] Yes\n- [ ] No\n\n**bold** and `code`'} />)
    expect(screen.getByRole('heading', { name: 'Overview' })).toBeTruthy()
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[]
    expect(boxes.map((b) => b.checked)).toEqual([true, false])
    expect(boxes.every((b) => b.disabled)).toBe(true)
    expect(container.querySelector('strong')?.textContent).toBe('bold')
    expect(container.querySelector('code')?.textContent).toBe('code')
  })

  it('never passes through scripts, event handlers or javascript: links', () => {
    const { container } = render(
      <RichText
        markdown={'<script>window.hacked = 1</script><img src="x" onerror="window.hacked = 1"><a href="javascript:alert(1)">click</a><iframe src="https://evil"></iframe>'}
      />
    )
    expect(container.querySelector('script, iframe, [onerror]')).toBeNull()
    expect(container.querySelector('a')?.getAttribute('href')).toBeNull()
    expect(container.innerHTML).not.toContain('javascript:')
  })

  it('opens links in the browser', () => {
    render(<RichText markdown="[docs](https://example.com/docs)" />)
    screen.getByRole('link', { name: 'docs' }).click()
    expect(openExternal).toHaveBeenCalledWith('https://example.com/docs')
  })

  it('loads images through the main process and shows them as data URLs', async () => {
    prImage.mockResolvedValue({ ok: true, data: 'data:image/png;base64,AAAA' })
    await act(async () => {
      render(<RichText markdown="![screenshot](https://dev.azure.com/org/proj/_apis/git/repositories/r/pullRequests/1/attachments/a.png)" />)
    })
    const img = (await screen.findByRole('img', { name: 'screenshot' })) as HTMLImageElement
    expect(img.src).toBe('data:image/png;base64,AAAA')
    expect(prImage).toHaveBeenCalledWith('https://dev.azure.com/org/proj/_apis/git/repositories/r/pullRequests/1/attachments/a.png')
  })

  it('offers a link when an image cannot be loaded', async () => {
    prImage.mockResolvedValue({ ok: true, data: null })
    await act(async () => {
      render(<RichText markdown={'<img src="https://example.com/missing.png" alt="diagram">'} />)
    })
    expect(await screen.findByRole('link', { name: /diagram/ })).toBeTruthy()
  })

  it("prefers the host's own HTML when it has one", () => {
    render(<RichText markdown="@bryn" html={'<p><a class="user-mention" href="https://github.com/bryn">@bryn</a></p>'} />)
    expect(screen.getByRole('link', { name: '@bryn' }).getAttribute('href')).toBe('https://github.com/bryn')
  })

  it('renders hard line breaks and thematic breaks without crashing', () => {
    const { container } = render(<RichText markdown="unused" html={'<p>line one<br>line two</p><hr>'} />)
    expect(container.querySelectorAll('br')).toHaveLength(1)
    expect(container.querySelectorAll('hr')).toHaveLength(1)
  })
})
