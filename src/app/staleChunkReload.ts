// After a new build is deployed (or the local stack is rebuilt), a tab that was opened
// earlier still holds the old index and asks for page files whose hashed names no longer
// exist: "Failed to fetch dynamically imported module …". Reloading the page picks up the
// new build, so do that once instead of showing the error.

const RELOAD_KEY = 'tcrm:stale-chunk-reload-at'
// Do not reload again within this window: if the file is really missing, show the error.
const RELOAD_GUARD_MS = 15_000

const STALE_CHUNK_PATTERN =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|ChunkLoadError/i

export function isStaleChunkError(error: unknown): boolean {
  const message =
    error instanceof Error ? `${error.name} ${error.message}` : typeof error === 'string' ? error : ''
  return STALE_CHUNK_PATTERN.test(message)
}

/** Reloads the page once; returns false when it already reloaded a moment ago. */
export function reloadForStaleChunk(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0)
    if (Date.now() - last < RELOAD_GUARD_MS) return false
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  } catch {
    // Storage blocked: still reload once.
  }
  window.location.reload()
  return true
}

/** Vite fires this when a preload for a lazy page fails. */
export function installStaleChunkReload(): void {
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadForStaleChunk()) event.preventDefault()
  })
}
