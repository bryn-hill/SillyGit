import type { HelpArticle } from '../../../../../shared/help/types'

const article: HelpArticle = {
  id: 'remotes-prs/review-pull-requests',
  title: 'Review pull requests',
  category: 'remotes-prs',
  summary: 'Read the conversation and changed files, leave line comments, and approve or request changes.',
  keywords: ['ai review', 'suggestions', 'review', 'approve', 'request changes', 'reject', 'wait for author', 'markdown', 'images', 'comment', 'line comment', 'conversation', 'files changed', 'checks'],
  related: ['remotes-prs/launchpad', 'remotes-prs/check-out-pull-request', 'ai/ai-review'],
  body: `Click a pull request in Launchpad to open the review screen. It has two tabs:

- **Conversation:** the description, checks, reviews and comments, rendered from Markdown with their images. Reply to a thread, resolve it, or add a comment (**Preview** shows how your Markdown will look).
- **Files changed:** every changed file as a diff, with the same tools as the main diff viewer: **Unified** or **Side by side**, **File View** for the whole file, ↑ ↓ to jump between changes, ¶ for whitespace and wrapping in ☰. **Up** and **Down** move through the file list. Click **+** in the gutter to comment on a line; **Shift+click** to comment on a range.

Line comments are kept as **Pending** drafts until you send your review. At the bottom, write an optional summary and click **Approve**, **Request changes** or **Comment**: the button sends the review straight away, with your pending line comments. **Approve** is also in the header, and once you've approved or asked for changes the header says so. On Azure DevOps the buttons are its votes: **Approve**, **Wait for author** and **Reject**. On your own pull request you can only comment.

**✨ AI review** in the header asks Claude to read the changes and suggest comments. Suggestions on a line show in **Files changed** under that line: **Accept** turns one into a pending line comment, **Edit** lets you reword it first, and **Dismiss** drops it. **Accept all** on the Conversation tab takes every line suggestion at once, and suggestions about the whole pull request can be added to your summary. Nothing is posted until you send your review.

The header has **Check out** to try the branch locally.

## Example

A teammate's pull request needs your review. Open it, read the description, switch to **Files changed** and leave two line comments. Back at the bottom, write "Nearly there, two small things" and click **Request changes**; the two line comments go with it.`
}

export default article
