// components/ui/logo.tsx
"use client"

import Link from "next/link"
import { motion } from "framer-motion"
import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"
import { BugMark } from "@/components/ui/bug-mark"

interface LogoProps {
  size?: "sm" | "md" | "lg"
  animated?: boolean
  showText?: boolean
  headerNest?: boolean
  className?: string
}

interface LogoLinkProps extends LogoProps {
  href?: string
}

export function Logo({
  size = "md",
  animated = true,
  showText = true,
  headerNest = false,
  className,
}: LogoProps) {
  const [bugOut, setBugOut] = useState(false)
  const [twitching, setTwitching] = useState(false)

  useEffect(() => {
    if (!headerNest) return

    const onState = (e: Event) => {
      const detail = (e as CustomEvent<{ docked: boolean; twitching?: boolean }>).detail
      if (!detail) return
      setBugOut(!detail.docked)
      setTwitching(Boolean(detail.twitching))
    }

    window.addEventListener("probcheck:bug-state", onState)
    return () => window.removeEventListener("probcheck:bug-state", onState)
  }, [headerNest])

  const sizes = {
    sm: {
      container: "gap-2",
      icon: "w-7 h-8",
      text: "text-lg",
    },
    md: {
      container: "gap-2.5",
      icon: "w-8 h-9",
      text: "text-xl",
    },
    lg: {
      container: "gap-3",
      icon: "w-10 h-11",
      text: "text-2xl",
    },
  }

  const handleNestClick = (e: React.MouseEvent) => {
    if (headerNest && bugOut) {
      e.preventDefault()
      window.dispatchEvent(new CustomEvent("probcheck:bug-recall"))
    }
  }

  const LogoContent = (
    <div
      className={cn("inline-flex items-center select-none group", sizes[size].container, className)}
      onClick={handleNestClick}
      title={headerNest && bugOut ? "Call ProbCheck bug back home" : undefined}
    >
      <div
        data-probcheck-bug-nest={headerNest ? "true" : undefined}
        className={cn(
          "relative flex items-center justify-center shrink-0 text-[#18290f] transition-transform duration-300 group-hover:scale-105",
          sizes[size].icon
        )}
      >
        {headerNest && bugOut ? (
          <BugMark
            className="w-full h-full opacity-20 transition-opacity duration-300 group-hover:opacity-40"
            ghost
          />
        ) : (
          <BugMark className="w-full h-full" twitching={twitching} />
        )}
      </div>

      {showText && (
        <span
          className={cn(
            sizes[size].text,
            "font-semibold tracking-[-0.03em] text-[#18290f] leading-none"
          )}
        >
          ProbCheck
        </span>
      )}
    </div>
  )

  if (animated) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        {LogoContent}
      </motion.div>
    )
  }

  return LogoContent
}

export function LogoLink({
  size = "md",
  animated = true,
  showText = true,
  headerNest = false,
  href = "/",
  className,
}: LogoLinkProps) {
  const LinkContent = (
    <Link href={href} className={cn("inline-flex items-center no-underline group", className)}>
      <Logo size={size} animated={false} showText={showText} headerNest={headerNest} />
    </Link>
  )

  if (animated) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
      >
        {LinkContent}
      </motion.div>
    )
  }

  return LinkContent
}