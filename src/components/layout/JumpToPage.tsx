import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { CornerDownLeft, Search, type LucideIcon } from 'lucide-react'

export interface JumpTarget {
  key: string
  label: string
  /** Shown on the right, e.g. the sidebar section or the parent page. */
  group?: string
  icon?: LucideIcon
  onSelect: () => void
}

interface JumpToPageProps {
  targets: JumpTarget[]
}

const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform)

/**
 * Design (TaskCRM UI): "Jump to a page…" search in the top bar.
 * Opens with a click or Ctrl/⌘ + K, filters the sidebar pages, Enter opens the highlighted one.
 */
export function JumpToPage({ targets }: JumpToPageProps) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((value) => !value)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <button
        type="button"
        className="jump-trigger"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label="Jump to a page"
      >
        <Search size={15} aria-hidden="true" />
        <span className="jump-trigger__text">Jump to a page…</span>
        <kbd className="jump-trigger__kbd">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
      {open ? <JumpDialog targets={targets} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

function JumpDialog({ targets, onClose }: { targets: JumpTarget[]; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return targets
    return targets.filter(
      (t) => t.label.toLowerCase().includes(q) || t.group?.toLowerCase().includes(q),
    )
  }, [query, targets])

  useEffect(() => {
    inputRef.current?.focus()
    const previous = document.activeElement as HTMLElement | null
    return () => previous?.focus?.()
  }, [])

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${index}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [index])

  function choose(target: JumpTarget | undefined) {
    if (!target) return
    onClose()
    target.onSelect()
  }

  function onKeyDown(event: ReactKeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      setIndex((i) => (results.length ? (i + 1) % results.length : 0))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setIndex((i) => (results.length ? (i - 1 + results.length) % results.length : 0))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      choose(results[index])
    }
  }

  return createPortal(
    <div className="jump-overlay" role="presentation" onMouseDown={onClose}>
      <div
        className="jump-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Jump to a page"
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="jump-dialog__search">
          <Search size={16} aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setIndex(0)
            }}
            placeholder="Search pages…"
            aria-label="Search pages"
            aria-controls="jump-results"
            aria-activedescendant={results[index] ? `jump-${results[index].key}` : undefined}
          />
          <kbd className="jump-trigger__kbd">Esc</kbd>
        </div>
        <ul className="jump-dialog__list" id="jump-results" role="listbox" ref={listRef}>
          {results.length === 0 ? (
            <li className="jump-dialog__empty">No page matches “{query}”</li>
          ) : (
            results.map((target, i) => {
              const Icon = target.icon
              return (
                <li
                  key={target.key}
                  id={`jump-${target.key}`}
                  data-index={i}
                  role="option"
                  aria-selected={i === index}
                  className={`jump-dialog__item${i === index ? ' is-on' : ''}`}
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => choose(target)}
                >
                  <span className="jump-dialog__icon">
                    {Icon ? <Icon size={15} aria-hidden="true" /> : null}
                  </span>
                  <span className="jump-dialog__label">{target.label}</span>
                  {target.group ? <span className="jump-dialog__group">{target.group}</span> : null}
                  {i === index ? <CornerDownLeft size={14} aria-hidden="true" /> : null}
                </li>
              )
            })
          )}
        </ul>
      </div>
    </div>,
    document.body,
  )
}
