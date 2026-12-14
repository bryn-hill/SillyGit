import { describe, expect, it } from 'vitest'
import { codeLanguage, markdownToHtml, unindentStrayLists } from './markdown'

// The Azure DevOps PR template Bryn's team uses: checklists indented under headings.
const TEMPLATE = [
  '## Did you write unit tests?',
  '      - [x] Yes',
  '      - [ ] No',
  '            - If not, please explain why:',
  '',
  '## Checklist',
  '\t- [ ] No front-end vulnerabilities',
  '\t- [ ] No back-end vulnerabilities'
].join('\n')

describe('unindentStrayLists', () => {
  it('shifts checklists indented under a heading back to the margin, keeping their nesting', () => {
    expect(unindentStrayLists(TEMPLATE).split('\n')).toEqual([
      '## Did you write unit tests?',
      '- [x] Yes',
      '- [ ] No',
      '    - If not, please explain why:',
      '',
      '## Checklist',
      '- [ ] No front-end vulnerabilities',
      '- [ ] No back-end vulnerabilities'
    ])
  })

  it('leaves real code blocks, fenced code and nested lists alone', () => {
    const text = ['Para', '', '    const x = 1', '', '```', '    - not a list', '```', '', '- a', '', '    - b'].join('\n')
    expect(unindentStrayLists(text)).toBe(text)
  })
})

describe('markdownToHtml', () => {
  it('renders the template as headings and task lists, not code', () => {
    const html = markdownToHtml(TEMPLATE)
    expect(html).toContain('<h2>Did you write unit tests?</h2>')
    expect(html).toMatch(/<input checked="" disabled="" type="checkbox"> Yes/)
    expect(html).toMatch(/No\s*<ul>\s*<li>If not, please explain why:/)
    expect(html).toContain('No back-end vulnerabilities')
    expect(html).not.toContain('<pre>')
  })

  it('handles GFM tables, strikethrough, autolinks and line breaks', () => {
    const html = markdownToHtml('| a | b |\n|---|---|\n| 1 | 2 |\n\n~~gone~~ see https://example.com\nnext line')
    expect(html).toContain('<table>')
    expect(html).toContain('<del>gone</del>')
    expect(html).toContain('<a href="https://example.com">')
    expect(html).toContain('<br>')
  })
})

describe('codeLanguage', () => {
  it('reads marked and GitHub class names', () => {
    expect(codeLanguage('language-ts')).toBe('ts')
    expect(codeLanguage('highlight highlight-source-js notranslate')).toBe('js')
    expect(codeLanguage('notranslate')).toBeNull()
  })
})
