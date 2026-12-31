/** Runs now, or once the person comes back to this tab: a hidden page does not need fresh data. Returns how to cancel. */
export function whenVisible(run: () => void): () => void {
  if (!document.hidden) {
    run()
    return () => undefined
  }
  const back = () => {
    if (document.hidden) return
    document.removeEventListener('visibilitychange', back)
    run()
  }
  document.addEventListener('visibilitychange', back)
  return () => document.removeEventListener('visibilitychange', back)
}
