import { promises as fsp } from 'fs'
import { join } from 'path'

// Folders never worth looking inside for repos: dependencies and build output.
const SKIP = new Set(['node_modules', 'vendor', 'Pods', 'build', 'dist', 'target'])

async function isRepoRoot(dir: string): Promise<boolean> {
  try {
    // A folder, or a file for worktrees and submodules.
    await fsp.stat(join(dir, '.git'))
    return true
  } catch {
    return false
  }
}

/**
 * The git repos among `folders`: each folder that is a repo itself, else the
 * repos found in its subfolders, `depth` levels down at most. A repo's own
 * subfolders aren't searched, and hidden folders and dependency or build
 * folders are skipped. Sorted, each once.
 */
export async function findRepos(folders: string[], depth = 2): Promise<string[]> {
  const found = new Set<string>()
  const visit = async (dir: string, levelsLeft: number): Promise<void> => {
    if (await isRepoRoot(dir)) {
      found.add(dir)
      return
    }
    if (levelsLeft === 0) return
    let entries
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    await Promise.all(
      entries
        .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !SKIP.has(e.name))
        .map((e) => visit(join(dir, e.name), levelsLeft - 1))
    )
  }
  await Promise.all(folders.map((f) => visit(f, depth)))
  return [...found].sort((a, b) => a.localeCompare(b))
}
