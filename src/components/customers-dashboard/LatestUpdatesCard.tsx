import { useEffect, useRef, useState } from 'react'
import { Icon } from '../head/shared/Icon'
import type { RecentUpdate } from './types/customer-dashboard.types'

interface LatestUpdatesCardProps {
  updates: RecentUpdate[]
}

const INITIAL_VISIBLE_COUNT = 5
const LOAD_MORE_STEP = 5

export function LatestUpdatesCard({ updates }: LatestUpdatesCardProps) {
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const loadMoreRef = useRef<HTMLDivElement | null>(null)
  const loadTimerRef = useRef<number | null>(null)

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_COUNT)
    setIsLoadingMore(false)
    if (loadTimerRef.current !== null) {
      window.clearTimeout(loadTimerRef.current)
      loadTimerRef.current = null
    }
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0
    }
  }, [updates])

  useEffect(() => {
    return () => {
      if (loadTimerRef.current !== null) {
        window.clearTimeout(loadTimerRef.current)
      }
    }
  }, [])

  const visibleUpdates = updates.slice(0, visibleCount)
  const hasMore = visibleCount < updates.length

  function triggerLoadMore() {
    if (!hasMore || isLoadingMore) return
    setIsLoadingMore(true)
    loadTimerRef.current = window.setTimeout(() => {
      setVisibleCount((prev) => Math.min(prev + LOAD_MORE_STEP, updates.length))
      setIsLoadingMore(false)
      loadTimerRef.current = null
    }, 150)
  }

  useEffect(() => {
    const root = scrollContainerRef.current
    const target = loadMoreRef.current
    if (!root || !target || !hasMore) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          triggerLoadMore()
        }
      },
      { root, threshold: 0.1 },
    )

    observer.observe(target)
    return () => observer.disconnect()
  }, [hasMore, isLoadingMore, visibleCount, updates.length])

  function handleScroll() {
    const el = scrollContainerRef.current
    if (!el || !hasMore || isLoadingMore) return
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) {
      triggerLoadMore()
    }
  }

  function renderIcon(iconType: RecentUpdate['iconType']) {
    if (iconType === 'help') {
      return (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eaf1ff] text-blue-700">
          <Icon name="help" size={14} strokeWidth={2} />
        </span>
      )
    }

    if (iconType === 'check') {
      return (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e6f4f7] text-[#0e7490]">
          <Icon name="check" size={14} strokeWidth={2.5} />
        </span>
      )
    }

    return (
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e3e8f0] text-[#56627a]">
        <Icon name="progress" size={14} strokeWidth={2} />
      </span>
    )
  }

  return (
    <section className="rounded-xl border border-[#e3e8f0] bg-white px-6 py-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[18px] [font-weight:700] text-[#111c33]">Latest updates</h3>
        {updates.length > 0 && (
          <span className="text-[12px] font-medium text-[#56627a]">
            {visibleUpdates.length} of {updates.length}
          </span>
        )}
      </div>

      {updates.length === 0 ? (
        <p className="mt-3 text-[13px] text-[#56627a]">No updates yet.</p>
      ) : (
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="mt-4 flex max-h-[235px] flex-col gap-3 overflow-y-auto pr-1"
        >
          {visibleUpdates.map((update) => (
            <div key={update.id} className="flex items-start gap-3">
              {renderIcon(update.iconType)}
              <div className="min-w-0">
                <h4 className="text-[14px] font-semibold text-[#111c33]">{update.title}</h4>
                <p className="mt-0.5 text-[13px] text-[#56627a]">{update.category}</p>
              </div>
            </div>
          ))}

          {hasMore && (
            <div
              ref={loadMoreRef}
              className="flex items-center justify-center py-2 text-[12px] font-medium text-[#56627a]"
            >
              {isLoadingMore ? 'Loading more updates...' : 'Scroll down for more updates'}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
