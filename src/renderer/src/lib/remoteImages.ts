// Images from pull request bodies, downloaded by the main process (the CSP
// only allows data: images). One promise per URL, kept until the app quits,
// so React's use() can suspend on it and re-renders don't fetch again.

const MAX_CACHED = 200
const cache = new Map<string, Promise<string | null>>()
// One promise for every image that can't be fetched, so use() sees the same one each render.
const NONE = Promise.resolve(null)

/** The image as a data: URL, or null when it can't be shown. Never rejects. */
export function remoteImage(src: string): Promise<string | null> {
  if (/^data:image\//i.test(src)) return Promise.resolve(src)
  if (!/^https:\/\//i.test(src)) return NONE
  let found = cache.get(src)
  if (!found) {
    found = Promise.resolve()
      .then(() => window.api.prImage(src))
      .then((res) => (res.ok ? res.data : null))
      .catch(() => null)
    if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value!)
    cache.set(src, found)
  }
  return found
}
