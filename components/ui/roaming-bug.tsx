// components/ui/roaming-bug.tsx
"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { usePathname } from "next/navigation"
import { BugMark } from "@/components/ui/bug-mark"

type Point = { x: number; y: number }

let activeBugInstance = false

function shortestAngleDiff(current: number, target: number): number {
  return ((((target - current) % 360) + 540) % 360) - 180
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2
}

function evalBezier(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t
  const tt = t * t
  const uu = u * u
  const uuu = uu * u
  const ttt = tt * t
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  }
}

function evalBezierTangent(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t
  return {
    x:
      3 * u * u * (p1.x - p0.x) +
      6 * u * t * (p2.x - p1.x) +
      3 * t * t * (p3.x - p2.x),
    y:
      3 * u * u * (p1.y - p0.y) +
      6 * u * t * (p2.y - p1.y) +
      3 * t * t * (p3.y - p2.y),
  }
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}

function emitBugState(docked: boolean, twitching = false) {
  window.dispatchEvent(
    new CustomEvent("probcheck:bug-state", { detail: { docked, twitching } })
  )
}

export function RoamingBug() {
  const pathname = usePathname()
  const bugRef = useRef<HTMLDivElement | null>(null)
  const [mounted, setMounted] = useState(false)
  const [visible, setVisible] = useState(false)
  const [walking, setWalking] = useState(false)
  const [twitching, setTwitching] = useState(false)

  // Keep /scan and /reports distraction-free; roam on landing & marketing pages
  const enabled = !pathname?.startsWith("/scan") && !pathname?.startsWith("/reports")

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!mounted || !enabled) {
      setVisible(false)
      emitBugState(true, false)
      return
    }

    if (activeBugInstance) return
    activeBugInstance = true

    let rafId = 0
    let destroyed = false

    const getNestCenter = (): { x: number; y: number; w: number; h: number } | null => {
      const el =
        document.querySelector('[data-probcheck-bug-nest="true"]') ||
        document.querySelector('header a[href="/"] svg') ||
        document.querySelector("header svg")
      if (!el) return null
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) return null
      return {
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
        w: r.width,
        h: r.height,
      }
    }

    let phase: "docked" | "moving" | "paused" | "returning" = "docked"
    let pos: Point = { x: 40, y: 32 }
    let angleDeg = 0
    let size = { w: 32, h: 36 }
    let legsCompleted = 0

    let p0: Point = { x: 40, y: 32 }
    let p1: Point = { x: 40, y: 32 }
    let p2: Point = { x: 40, y: 32 }
    let p3: Point = { x: 40, y: 32 }
    let segStart = 0
    let segDuration = 2200
    let pauseUntil = 0
    let nextLaunchAt = performance.now() + 2000
    let lastScurryAt = 0

    const mouse: Point = { x: -9999, y: -9999 }

    const applyTransform = (x: number, y: number, deg: number, scale = 1) => {
      const el = bugRef.current
      if (!el) return
      el.style.width = `${size.w}px`
      el.style.height = `${size.h}px`
      el.style.transform = `translate3d(${x - size.w / 2}px, ${y - size.h / 2}px, 0) rotate(${deg}deg) scale(${scale})`
    }

    const pickNextWaypoint = (from: Point, preferEdge = false): Point => {
      const vw = window.innerWidth
      const vh = window.innerHeight
      const padX = Math.max(44, vw * 0.05)
      const padTop = 84
      const padBottom = 56

      const zones: Array<() => Point> = [
        () => ({ x: padX + Math.random() * (vw * 0.18), y: padTop + Math.random() * (vh - padTop - padBottom) }),
        () => ({ x: vw - padX - Math.random() * (vw * 0.18), y: padTop + Math.random() * (vh - padTop - padBottom) }),
        () => ({ x: padX + Math.random() * (vw - padX * 2), y: padTop + Math.random() * 110 }),
        () => ({ x: padX + Math.random() * (vw - padX * 2), y: vh - padBottom - Math.random() * 90 }),
      ]

      let best: Point = { x: vw * 0.25, y: 140 }
      for (let attempt = 0; attempt < 6; attempt++) {
        const candidate = preferEdge
          ? zones[Math.floor(Math.random() * 2)]()
          : zones[Math.floor(Math.random() * zones.length)]()
        const d = Math.hypot(candidate.x - from.x, candidate.y - from.y)
        const dMouse = Math.hypot(candidate.x - mouse.x, candidate.y - mouse.y)
        if (d > 160 && d < Math.min(vw, vh) * 0.85 && dMouse > 140) {
          best = candidate
          break
        }
        best = candidate
      }

      return {
        x: clamp(best.x, padX, vw - padX),
        y: clamp(best.y, padTop, vh - padBottom),
      }
    }

    const startCurveTo = (target: Point, speedPxPerSec: number, nextPhase: "moving" | "returning") => {
      const now = performance.now()
      const dist = Math.max(60, Math.hypot(target.x - pos.x, target.y - pos.y))

      const headingRad = ((angleDeg - 90) * Math.PI) / 180
      const leadDist = clamp(dist * 0.32, 35, 160)

      const dx = target.x - pos.x
      const dy = target.y - pos.y
      const perpX = -dy / dist
      const perpY = dx / dist
      const bend = (Math.random() > 0.5 ? 1 : -1) * clamp(dist * (0.14 + Math.random() * 0.18), 24, 110)

      p0 = { ...pos }
      p1 = {
        x: pos.x + Math.cos(headingRad) * leadDist,
        y: pos.y + Math.sin(headingRad) * leadDist,
      }
      p2 = {
        x: pos.x + dx * 0.68 + perpX * bend,
        y: pos.y + dy * 0.68 + perpY * bend,
      }
      p3 = { ...target }

      segStart = now
      segDuration = clamp((dist / speedPxPerSec) * 1000, 900, 4800)
      phase = nextPhase
      setWalking(true)
      setTwitching(false)
    }

    const launchFromNest = () => {
      const nest = getNestCenter()
      if (!nest) {
        nextLaunchAt = performance.now() + 800
        return
      }
      console.log("🐞 ProbCheck RoamingBug launched from:", nest)
      size = { w: nest.w, h: nest.h }
      pos = { x: nest.x, y: nest.y }
      angleDeg = 0
      legsCompleted = 0

      applyTransform(pos.x, pos.y, angleDeg, 1)
      setVisible(true)
      emitBugState(false, false)

      const firstTarget: Point = {
        x: clamp(nest.x + 120 + Math.random() * 140, 70, window.innerWidth - 70),
        y: clamp(nest.y + 95 + Math.random() * 120, 100, window.innerHeight - 90),
      }
      startCurveTo(firstTarget, 110, "moving")
    }

    const recallHome = () => {
      if (phase === "docked") return
      const nest = getNestCenter()
      if (!nest) return
      startCurveTo({ x: nest.x, y: nest.y }, 165, "returning")
    }

    const onMouseMove = (e: MouseEvent) => {
      mouse.x = e.clientX
      mouse.y = e.clientY

      if (phase === "paused" || phase === "moving") {
        const now = performance.now()
        const d = Math.hypot(mouse.x - pos.x, mouse.y - pos.y)
        if (d < 72 && now - lastScurryAt > 1200) {
          lastScurryAt = now
          const awayAngle = Math.atan2(pos.y - mouse.y, pos.x - mouse.x) + (Math.random() - 0.5) * 0.7
          const jump = 190 + Math.random() * 110
          const target = {
            x: clamp(pos.x + Math.cos(awayAngle) * jump, 48, window.innerWidth - 48),
            y: clamp(pos.y + Math.sin(awayAngle) * jump, 86, window.innerHeight - 56),
          }
          startCurveTo(target, 210, "moving")
        }
      }
    }

    const onRecall = () => recallHome()

    window.addEventListener("mousemove", onMouseMove, { passive: true })
    window.addEventListener("probcheck:bug-recall", onRecall)

    const twitchTimer = window.setTimeout(() => {
      if (!destroyed && phase === "docked") {
        emitBugState(true, true)
      }
    }, 1300)

    const tick = (now: number) => {
      if (destroyed) return

      if (phase === "docked") {
        if (now >= nextLaunchAt) {
          launchFromNest()
        }
      } else if (phase === "moving" || phase === "returning") {
        const rawT = clamp((now - segStart) / segDuration, 0, 1)
        const t = easeInOutSine(rawT)

        if (phase === "returning") {
          const nest = getNestCenter()
          if (nest) {
            p3 = { x: nest.x, y: nest.y }
          }
        }

        const nextPos = evalBezier(p0, p1, p2, p3, t)
        const tan = evalBezierTangent(p0, p1, p2, p3, Math.min(t, 0.995))

        if (Math.hypot(tan.x, tan.y) > 0.5) {
          const desiredAngle = (Math.atan2(tan.y, tan.x) * 180) / Math.PI + 90
          const targetDeg = phase === "returning" && rawT > 0.82 ? 0 : desiredAngle
          angleDeg += shortestAngleDiff(angleDeg, targetDeg) * 0.16
        }

        pos = nextPos
        applyTransform(pos.x, pos.y, angleDeg, 1)

        if (rawT >= 1) {
          if (phase === "returning") {
            phase = "docked"
            setWalking(false)
            setVisible(false)
            emitBugState(true, false)
            nextLaunchAt = now + 8000
          } else {
            legsCompleted += 1
            phase = "paused"
            setWalking(false)
            setTwitching(true)
            pauseUntil = now + 1300 + Math.random() * 1500
          }
        }
      } else if (phase === "paused") {
        applyTransform(pos.x, pos.y, angleDeg, 1)
        if (now >= pauseUntil) {
          if (legsCompleted >= 5) {
            recallHome()
          } else {
            const next = pickNextWaypoint(pos, legsCompleted % 2 === 0)
            startCurveTo(next, 95 + Math.random() * 35, "moving")
          }
        }
      }

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)

    return () => {
      destroyed = true
      activeBugInstance = false
      window.clearTimeout(twitchTimer)
      window.cancelAnimationFrame(rafId)
      window.removeEventListener("mousemove", onMouseMove)
      window.removeEventListener("probcheck:bug-recall", onRecall)
      emitBugState(true, false)
    }
  }, [mounted, enabled])

  if (!mounted || !enabled) return null

  return createPortal(
    <div
      style={{
        position: "fixed",
        inset: 0,
        pointerEvents: "none",
        zIndex: 2147483647,
        overflow: "hidden",
      }}
      aria-hidden="true"
    >
      <div
        ref={bugRef}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          color: "#18290f",
          willChange: "transform",
          opacity: visible ? 1 : 0,
          transition: "opacity 200ms ease",
          filter: "drop-shadow(0 3px 6px rgba(24, 41, 15, 0.18))",
        }}
      >
        <BugMark className="w-full h-full" walking={walking} twitching={twitching} />
      </div>
    </div>,
    document.body
  )
}