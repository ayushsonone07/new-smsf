import { useEffect, useState } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { router } from '../../app/router'
import './MbgLoader.css'

interface RouteLoadingSkeletonProps {
  overlay?: boolean
  leaving?: boolean
}

export function RouteLoadingSkeleton({
  leaving = false,
}: RouteLoadingSkeletonProps) {
  return (
    <div
      className={`mbg-loader${leaving ? ' is-leaving' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Loading MBG"
    >
      <div className="mbg-loader__cloud mbg-loader__cloud--1" aria-hidden="true" />
      <div className="mbg-loader__cloud mbg-loader__cloud--2" aria-hidden="true" />
      <div className="mbg-loader__card">
        <svg className="mbg-loader__mascot" viewBox="0 0 200 200" role="img" aria-label="MBG mascot loading">
          <defs>
            <radialGradient id="mbgLoaderGrad" cx=".35" cy=".3" r=".85">
              <stop offset="0" stopColor="#8cbcff" />
              <stop offset=".6" stopColor="#2f6bff" />
              <stop offset="1" stopColor="#1b3fc4" />
            </radialGradient>
          </defs>
          <ellipse cx="100" cy="184" rx="46" ry="8" fill="#1d4fe0" opacity=".2" />
          <circle cx="100" cy="106" r="72" fill="url(#mbgLoaderGrad)" />
          <ellipse cx="72" cy="62" rx="22" ry="12" fill="#fff" opacity=".28" transform="rotate(-30 72 62)" />
          <g className="mbg-loader__eye">
            <ellipse cx="74" cy="100" rx="14" ry="17" fill="#fff" />
            <circle className="mbg-loader__pupil" cx="76" cy="103" r="7.5" fill="#14213d" />
          </g>
          <g className="mbg-loader__eye">
            <ellipse cx="126" cy="100" rx="14" ry="17" fill="#fff" />
            <circle className="mbg-loader__pupil" cx="128" cy="103" r="7.5" fill="#14213d" />
          </g>
          <path d="M78 130q22 26 44 0z" fill="#fff" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="56" cy="124" r="8" fill="#ff8fb0" opacity=".5" />
          <circle cx="144" cy="124" r="8" fill="#ff8fb0" opacity=".5" />
          <g className="mbg-loader__spark" fill="#ffd34d">
            <path d="M34 54l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" />
            <path d="M168 96l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
          </g>
        </svg>
        <p className="mbg-loader__title">Getting things ready…</p>
        <p className="mbg-loader__sub">Fetching your MBG workspace</p>
        <div className="mbg-loader__track" aria-hidden="true">
          <div className="mbg-loader__bar" />
        </div>
      </div>
    </div>
  )
}

export function GlobalPreloader() {
  const routeIsLoading = useRouterState({
    router,
    select: (state) => state.isLoading,
  })
  const [visible, setVisible] = useState(false)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    let delayTimer: number | undefined
    if (routeIsLoading) {
      delayTimer = window.setTimeout(() => {
        setLeaving(false)
        setVisible(true)
      }, 250)
      return () => {
        if (delayTimer) window.clearTimeout(delayTimer)
      }
    }

    if (!visible) return
    setLeaving(true)
    const timer = window.setTimeout(() => {
      setVisible(false)
      setLeaving(false)
    }, 180)
    return () => window.clearTimeout(timer)
  }, [routeIsLoading, visible])

  if (!visible) return null

  return <RouteLoadingSkeleton overlay leaving={leaving} />
}
