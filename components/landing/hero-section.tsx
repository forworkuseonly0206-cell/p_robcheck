// components/landing/hero-section.tsx
"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { motion } from "framer-motion"
import { ArrowRight, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { CornerBrackets } from "@/components/ui/corner-brackets"
import { WireShield } from "./wire-shield"
import Matter from "matter-js"

interface CodeBlockSpec {
  risky: string
  safe: string
  cwe: string
  width: number
}

interface BlockMeta extends CodeBlockSpec {
  height: number
  safeState: boolean
  scanProgress: number // 0 -> 1 while inside scanner
  patchedAt: number
}

const CODE_BLOCKS: CodeBlockSpec[] = [
  { risky: "eval(formula)", safe: "✓ safeExpr()", cwe: "CWE-95", width: 136 },
  { risky: "SELECT + id", safe: "✓ SELECT $1", cwe: "CWE-89", width: 128 },
  { risky: "shell=True", safe: "✓ shell=False", cwe: "CWE-78", width: 126 },
  { risky: "jwt.decode()", safe: "✓ jwt.verify()", cwe: "CWE-347", width: 134 },
  { risky: "sk_live_98a...", safe: "✓ env.STRIPE", cwe: "CWE-798", width: 138 },
  { risky: "pickle.loads()", safe: "✓ json.loads()", cwe: "CWE-502", width: 142 },
  { risky: "SkipVerify: true", safe: "✓ TLS 1.3", cwe: "CWE-295", width: 146 },
  { risky: "md5(password)", safe: "✓ bcrypt.hash()", cwe: "CWE-328", width: 144 },
  { risky: "echo $_GET['q']", safe: "✓ escape(q)", cwe: "CWE-79", width: 144 },
  { risky: "axios(req.url)", safe: "✓ allowlist()", cwe: "CWE-918", width: 138 },
]

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

export function HeroSection() {
  const sceneRef = useRef<HTMLDivElement>(null)
  const [safeCount, setSafeCount] = useState(0)
  const [lastPatched, setLastPatched] = useState<string | null>(null)
  const [resetKey, setResetKey] = useState(0)

  useEffect(() => {
    const container = sceneRef.current
    if (!container) return

    setSafeCount(0)
    setLastPatched(null)

    const { Engine, Render, Runner, Bodies, Body, Composite, Events, Mouse, MouseConstraint, Query } =
      Matter

    const engine = Engine.create()
    engine.gravity.y = 0.85

    const width = container.clientWidth || 840
    const height = 420
    const dpr = Math.max(1, Math.min(2, Math.round(window.devicePixelRatio || 1)))

    const render = Render.create({
      element: container,
      engine,
      options: {
        width,
        height,
        background: "transparent",
        wireframes: false,
        pixelRatio: dpr,
      },
    })

    // Scanner drop zone centered in the upper-middle of the canvas
    const scanW = Math.min(256, Math.max(190, width - 96))
    const scanH = 108
    const scanRect = {
      x: (width - scanW) / 2,
      y: 66,
      w: scanW,
      h: scanH,
    }

    // Solid boundaries (including ceiling so flung blocks stay inside)
    const wallOpts = { isStatic: true, render: { visible: false } }
    const ground = Bodies.rectangle(width / 2, height + 25, width + 100, 50, wallOpts)
    const ceiling = Bodies.rectangle(width / 2, -25, width + 100, 50, wallOpts)
    const wallLeft = Bodies.rectangle(-25, height / 2, 50, height + 100, wallOpts)
    const wallRight = Bodies.rectangle(width + 25, height / 2, 50, height + 100, wallOpts)

    const metaMap = new WeakMap<Matter.Body, BlockMeta>()
    const blockHeight = 36

    // Spawn code blocks on the left and right lower halves so they tumble cleanly below the scanner
    const blockBodies = CODE_BLOCKS.map((spec, idx) => {
      const side = idx % 2 === 0 ? "left" : "right"
      const halfSpan = Math.max(60, width / 2 - spec.width / 2 - 28)
      const x =
        side === "left"
          ? spec.width / 2 + 20 + Math.random() * Math.max(20, halfSpan - 30)
          : width / 2 + 20 + Math.random() * Math.max(20, halfSpan - 30)
      const y = 200 + Math.floor(idx / 2) * 34 + Math.random() * 14

      const body = Bodies.rectangle(x, y, spec.width, blockHeight, {
        restitution: 0.45,
        friction: 0.25,
        frictionAir: 0.015,
        angle: (Math.random() - 0.5) * 0.28,
        chamfer: { radius: 7 },
        render: { visible: false }, // Drawn crisply in afterRender with text
      })

      metaMap.set(body, {
        ...spec,
        height: blockHeight,
        safeState: false,
        scanProgress: 0,
        patchedAt: 0,
      })

      return body
    })

    // Mouse / touch drag interaction
    const mouse = Mouse.create(render.canvas)
    mouse.pixelRatio = dpr
    const mouseConstraint = MouseConstraint.create(engine, {
      mouse,
      constraint: {
        stiffness: 0.22,
        render: { visible: false },
      },
    })

    // Prevent canvas from hijacking normal page scrolling
    const matterMouse = mouseConstraint.mouse as any
    matterMouse.element.removeEventListener("mousewheel", matterMouse.mousewheel)
    matterMouse.element.removeEventListener("DOMMouseScroll", matterMouse.mousewheel)
    matterMouse.element.removeEventListener("wheel", matterMouse.mousewheel)

    Composite.add(engine.world, [
      ground,
      ceiling,
      wallLeft,
      wallRight,
      ...blockBodies,
      mouseConstraint,
    ])

    let activeScanCount = 0
    let scannerFlashUntil = 0
    let scannerBanner = "DROP RISKY CODE HERE"
    let patchedTotal = 0

    // Cursor grab feedback without React re-renders
    const onPointerMove = () => {
      if (mouseConstraint.body) {
        render.canvas.style.cursor = "grabbing"
        return
      }
      const hovered = Query.point(blockBodies, mouse.position)
      render.canvas.style.cursor = hovered.length > 0 ? "grab" : "default"
    }
    render.canvas.addEventListener("pointermove", onPointerMove)

    // Physics update: detect risky blocks placed or tossed into the scanner
    let lastTime = performance.now()
    Events.on(engine, "afterUpdate", () => {
      const now = performance.now()
      const dt = Math.min(now - lastTime, 50)
      lastTime = now

      let currentlyScanning = 0

      for (const body of blockBodies) {
        const meta = metaMap.get(body)
        if (!meta) continue

        const { x, y } = body.position
        const insideScanner =
          x > scanRect.x &&
          x < scanRect.x + scanRect.w &&
          y > scanRect.y &&
          y < scanRect.y + scanRect.h

        if (!meta.safeState && insideScanner) {
          currentlyScanning += 1
          meta.scanProgress = Math.min(1, meta.scanProgress + dt / 360)

          // Gently slow tossed blocks inside the scanner so they scan reliably
          if (mouseConstraint.body !== body) {
            Body.setVelocity(body, {
              x: body.velocity.x * 0.84,
              y: body.velocity.y * 0.84,
            })
            Body.setAngularVelocity(body, body.angularVelocity * 0.8)
          }

          if (meta.scanProgress >= 1) {
            meta.safeState = true
            meta.patchedAt = now
            patchedTotal += 1
            scannerFlashUntil = now + 900
            scannerBanner = `PATCHED · ${meta.cwe}`
            setSafeCount(patchedTotal)
            setLastPatched(`${meta.cwe} fixed`)

            // Give released blocks a crisp hop out of the scanner back into the pile
            if (mouseConstraint.body !== body) {
              Body.setVelocity(body, {
                x: (Math.random() > 0.5 ? 1 : -1) * (3.2 + Math.random() * 2.2),
                y: 2.5,
              })
            }
          }
        } else if (!meta.safeState) {
          meta.scanProgress = Math.max(0, meta.scanProgress - dt / 250)
        }
      }

      activeScanCount = currentlyScanning
    })

    // Custom crisp flat rendering for Scanner Zone + Code Blocks
    Events.on(render, "afterRender", () => {
      const ctx = render.context
      const now = performance.now()

      ctx.save()
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      // 1. Draw Scanner Zone
      const isScanning = activeScanCount > 0
      const isFlashing = now < scannerFlashUntil
      const borderColor = isScanning || isFlashing ? "#c8f56a" : "#4e7346"

      drawRoundedRect(ctx, scanRect.x, scanRect.y, scanRect.w, scanRect.h, 12)
      ctx.fillStyle = isScanning ? "rgba(12, 34, 10, 0.92)" : "rgba(10, 26, 8, 0.78)"
      ctx.fill()

      ctx.setLineDash(isScanning || isFlashing ? [] : [6, 5])
      ctx.strokeStyle = borderColor
      ctx.lineWidth = isScanning || isFlashing ? 1.75 : 1.25
      ctx.stroke()
      ctx.setLineDash([])

      // Subtle corner L-brackets on the scanner box
      const cLen = 10
      ctx.strokeStyle = "#c8f56a"
      ctx.lineWidth = 1.5
      const { x: sx, y: sy, w: sw, h: sh } = scanRect
      ctx.beginPath()
      // top-left
      ctx.moveTo(sx, sy + cLen)
      ctx.lineTo(sx, sy)
      ctx.lineTo(sx + cLen, sy)
      // top-right
      ctx.moveTo(sx + sw - cLen, sy)
      ctx.lineTo(sx + sw, sy)
      ctx.lineTo(sx + sw, sy + cLen)
      // bottom-left
      ctx.moveTo(sx, sy + sh - cLen)
      ctx.lineTo(sx, sy + sh)
      ctx.lineTo(sx + cLen, sy + sh)
      // bottom-right
      ctx.moveTo(sx + sw - cLen, sy + sh)
      ctx.lineTo(sx + sw, sy + sh)
      ctx.lineTo(sx + sw, sy + sh - cLen)
      ctx.stroke()

      // Moving crisp horizontal scan line while scanning
      if (isScanning) {
        const sweepY = sy + 24 + (((now * 0.14) % (sh - 44)))
        ctx.strokeStyle = "#c8f56a"
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(sx + 10, sweepY)
        ctx.lineTo(sx + sw - 10, sweepY)
        ctx.stroke()
      }

      // Scanner labels
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
      ctx.fillStyle = isScanning || isFlashing ? "#c8f56a" : "#9ec296"
      ctx.fillText("[ PROBCHECK SCANNER ]", sx + sw / 2, sy + 18)

      ctx.font = "500 10.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
      ctx.fillStyle = isFlashing ? "#eaf5e4" : isScanning ? "#c8f56a" : "#6b9163"
      const footerText = isScanning
        ? "SCANNING & PATCHING..."
        : isFlashing
        ? scannerBanner
        : patchedTotal === CODE_BLOCKS.length
        ? "ALL CODE VERIFIED SAFE"
        : "DROP RISKY CODE HERE"
      ctx.fillText(footerText, sx + sw / 2, sy + sh - 16)

      // 2. Draw Each Interactive Code Block
      for (const body of blockBodies) {
        const meta = metaMap.get(body)
        if (!meta) continue

        const bw = meta.width
        const bh = meta.height
        const isHeld = mouseConstraint.body === body

        ctx.save()
        ctx.translate(body.position.x, body.position.y)
        ctx.rotate(body.angle)

        // Block body
        drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 7)

        if (meta.safeState) {
          const justFixed = now - meta.patchedAt < 450
          ctx.fillStyle = justFixed ? "#c8f56a" : "#1b3312"
          ctx.strokeStyle = "#c8f56a"
        } else if (meta.scanProgress > 0) {
          ctx.fillStyle = "#1c2b14"
          ctx.strokeStyle = "#c8f56a"
        } else {
          ctx.fillStyle = "#261310"
          ctx.strokeStyle = isHeld ? "#eaf5e4" : "#e0644c"
        }

        ctx.lineWidth = isHeld ? 2 : 1.5
        ctx.fill()
        ctx.stroke()

        // Progress bar along bottom edge while actively scanning
        if (!meta.safeState && meta.scanProgress > 0) {
          ctx.fillStyle = "#c8f56a"
          ctx.fillRect(-bw / 2 + 6, bh / 2 - 4, (bw - 12) * meta.scanProgress, 2)
        }

        // Tiny status indicator dot (only on risky blocks)
        if (!meta.safeState) {
          ctx.beginPath()
          ctx.arc(-bw / 2 + 12, 0, 3, 0, Math.PI * 2)
          ctx.fillStyle = "#e0644c"
          ctx.fill()
        }

        // Code label inside rectangle
        const justFixed = meta.safeState && now - meta.patchedAt < 450
        ctx.font = "500 11.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"
        ctx.fillStyle = justFixed
          ? "#071206"
          : meta.safeState
          ? "#d8fa93"
          : "#f5c2b8"

        const textX = meta.safeState ? 0 : 5
        ctx.fillText(meta.safeState ? meta.safe : meta.risky, textX, 0.5)

        ctx.restore()
      }

      ctx.restore()
    })

    Render.run(render)
    const runner = Runner.create()
    Runner.run(runner, engine)

    return () => {
      render.canvas.removeEventListener("pointermove", onPointerMove)
      Render.stop(render)
      Runner.stop(runner)
      if (render.canvas) render.canvas.remove()
      Matter.World.clear(engine.world, false)
      Matter.Engine.clear(engine)
    }
  }, [resetKey])

  const allSafe = safeCount === CODE_BLOCKS.length

  return (
    <section className="relative border-b border-border py-20 md:py-28">
      <div className="container px-4 md:px-6">
        <div className="mx-auto max-w-4xl text-center">
          <p className="mono-label mb-6">[ source code security analysis ]</p>
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-5xl md:text-7xl"
          >
            Find security holes
            <br />
            before attackers do
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.6 }}
            className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground"
          >
            ProbCheck scans your codebase, shows how issues chain into real attack paths, and tells you what to fix first.
          </motion.p>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.25 }}
            className="mt-8 flex items-center justify-center gap-5"
          >
            <Link href="/scan">
              <Button size="lg" className="px-6">
                Start free scan <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
            <Link
              href="/docs"
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              View documentation
            </Link>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.3, duration: 0.7 }}
          className="mx-auto mt-16 max-w-4xl"
        >
          <CornerBrackets>
            <div className="halftone relative h-[420px] overflow-hidden rounded-3xl bg-[#143010] select-none">
              {/* Background grid & WireShield stay underneath the interactive Matter.js canvas */}
              <div className="pointer-events-none absolute inset-0 z-0">
                <div className="absolute inset-0 grid-pattern opacity-60" />
                <div className="opacity-35">
                  <WireShield />
                </div>
              </div>

              {/* Matter.js interactive physics canvas */}
              <div ref={sceneRef} className="relative z-10 h-full w-full" />

              {/* Compact flat status overlay */}
              <div className="pointer-events-none absolute inset-x-4 top-4 z-20 flex items-center justify-between gap-2">
                <div
                  className={`rounded-md px-3 py-1.5 font-mono text-[11px] shadow-sm transition-colors ${
                    allSafe
                      ? "bg-[#c8f56a] text-[#050a04]"
                      : "bg-[#eaf5e4] text-[#050a04]"
                  }`}
                >
                  <span className="font-bold">
                    {safeCount}/{CODE_BLOCKS.length} SAFE
                  </span>
                  {lastPatched && !allSafe && (
                    <span className="ml-2 text-[#2d4a26]">&middot; {lastPatched}</span>
                  )}
                  {allSafe && (
                    <span className="ml-2 font-medium">&middot; 0 vulnerabilities left</span>
                  )}
                </div>

                {safeCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setResetKey((k) => k + 1)}
                    className="pointer-events-auto inline-flex items-center gap-1.5 rounded-md border border-[#35592e] bg-[#0e220b]/90 px-2.5 py-1.5 font-mono text-[11px] text-[#c7e0c0] transition-colors hover:border-[#c8f56a] hover:text-[#eaf5e4]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                ) : (
                  <div className="rounded-md border border-[#2d4f27] bg-[#0e220b]/85 px-2.5 py-1.5 font-mono text-[11px] text-[#9ec296]">
                    Drag code blocks into scanner
                  </div>
                )}
              </div>
            </div>
          </CornerBrackets>
          <p className="mono-label mt-3 text-center">
            Interactive physics. Grab and drop risky code blocks into the scanner to patch them.
          </p>
        </motion.div>
      </div>
    </section>
  )
}