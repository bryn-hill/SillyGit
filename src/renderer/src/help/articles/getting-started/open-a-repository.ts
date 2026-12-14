import type { HelpArticle } from '../../../../../shared/help/types'

const article: HelpArticle = {
  id: 'getting-started/open-a-repository',
  title: 'Open, clone and switch repositories',
  category: 'getting-started',
  summary: 'Open repositories in tabs, clone new ones, pin favourites and come back to where you left off.',
  keywords: ['open', 'clone', 'tabs', 'repository', 'repo', 'recent', 'pin', 'session', 'restore', 'folder', 'groups', 'work', 'personal', 'projects'],
  related: [
    'remotes-prs/publish-repository',
    'getting-started/command-line',
    'getting-started/welcome',
    'getting-started/the-window',
    'getting-started/keyboard-shortcuts'
  ],
  body: `Each repository opens in its own tab in the strip at the very top of the window. SillyGit remembers your open tabs, which one was active and your panel layout, and puts them all back the next time you launch it.

## Opening and cloning

- **Open a repository:** click the folder button or **+** in the tab bar, or press **Cmd+O** / **Cmd+T**. Pick any folder inside a Git repository.
- **Clone:** **Actions > Clone repository…** (or **Clone Repository** when nothing is open) takes a URL, or lets you search the repositories of your signed-in accounts. It then asks for the folder to clone into and opens the result in a new tab. See [Clone from your accounts and publish repositories](help:remotes-prs/publish-repository).
- **From a terminal:** run \`sillygit .\` once you've installed the command. See [Open repositories from the terminal](help:getting-started/command-line).
- **Recent repositories:** the repository name in the top bar opens a list of recent repos; it replaces the current tab. **Actions > Open recent repository** does the same from the keyboard.

## Working with tabs

- Click a tab to switch; its graph, selection and status come back instantly.
- Drag tabs to reorder them. Right-click a tab to **pin** it, close it, close the others or copy its path. Pinned tabs sit on the left with no close button.
- Middle-click or click **×** to close a tab.
- The **Launchpad** tab shows pull requests and issues across all your open repositories. See [Launchpad](help:remotes-prs/launchpad).

## Repo groups

If you look after several projects, put their repositories in groups, such as *Work*, *Personal* or one per client. The pill at the left of the tab bar names the group you're in, and the tab bar only shows that group's tabs. Click the pill to switch group, or press **Option+Cmd+1** to **9**. **All repos** (**Option+Cmd+0**) shows every open tab, grouped or not.

Switching to a group opens every repository in it as a tab, and brings back the tab you were on. Closing a tab only closes it for now: the repository stays in the group and opens again the next time you switch to it. To take it out for good, move it to another group on the Repositories page. A repository you add to the group you're in opens straight away.

- **Make a group:** click the pill and choose **New group…**. From **All repos**, the new group takes every open tab that isn't in a group yet.
- **Add many at once:** **Add repositories…** in the pill's menu lets you pick several folders, or one folder full of repositories, and tick the ones to add to the group. See [Repositories](help:remotes-prs/repository-overview).
- **Opening a repository inside a group** adds it to that group. Opening one that belongs to another group switches to that group.
- **Edit groups…** opens the [Repositories](help:remotes-prs/repository-overview) page, where you can rename, reorder and delete groups, move repositories between them, and click a group's dot to change its colour.

## Shortcuts

| Keys | What it does |
| --- | --- |
| Cmd+O, Cmd+T | Open a repository in a new tab |
| Ctrl+Tab, Ctrl+Shift+Tab | Next or previous tab |
| Cmd+Shift+[ and ] | Previous or next tab |
| Cmd+1 to Cmd+8 | Go to that tab; Cmd+9 goes to the last |
| Option+Cmd+1 to 9 | Switch to that repo group |
| Option+Cmd+0 | Show all repos |

## Example

You work on an API and a web app at the same time. Open both with **Cmd+T**, right-click each tab and choose **Pin**. Tomorrow both are open again when SillyGit starts, and **Cmd+1** / **Cmd+2** jump between them.

In the evening you click the pill, choose **New group…** and call it *Work*: the API and web app go into it. Make a *Personal* group for your side projects the same way. Now **Option+Cmd+1** gives you just the work tabs and **Option+Cmd+2** just the personal ones.`
}

export default article
