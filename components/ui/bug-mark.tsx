// components/ui/bug-mark.tsx
"use client"

import React from "react"
import { cn } from "@/lib/utils"

interface BugMarkProps {
  className?: string
  walking?: boolean
  twitching?: boolean
  ghost?: boolean
}

export function BugMark({
  className,
  walking = false,
  twitching = false,
  ghost = false,
}: BugMarkProps) {
  return (
    <svg
      viewBox="0 0 120 134"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("select-none overflow-visible", className)}
      aria-hidden="true"
    >
      <style>{`
        @keyframes pc-leg-a {
          0%, 100% { transform: rotate(-9deg); }
          50% { transform: rotate(9deg); }
        }
        @keyframes pc-leg-b {
          0%, 100% { transform: rotate(9deg); }
          50% { transform: rotate(-9deg); }
        }
        @keyframes pc-ant-l {
          0%, 100% { transform: rotate(0deg); }
          30% { transform: rotate(-10deg); }
          65% { transform: rotate(5deg); }
        }
        @keyframes pc-ant-r {
          0%, 100% { transform: rotate(0deg); }
          35% { transform: rotate(10deg); }
          70% { transform: rotate(-5deg); }
        }
        .pc-walk-a { animation: pc-leg-a 0.24s ease-in-out infinite; }
        .pc-walk-b { animation: pc-leg-b 0.24s ease-in-out infinite; }
        .pc-twitch-l { animation: pc-ant-l 0.65s ease-in-out infinite; }
        .pc-twitch-r { animation: pc-ant-r 0.65s ease-in-out infinite; }
      `}</style>

      {/* Antennae */}
      <path
        d="M51 27 C46 18, 37 13, 27 10"
        stroke="currentColor"
        strokeWidth="5.5"
        strokeLinecap="round"
        className={cn(
          "transition-transform",
          (walking || twitching) && "pc-twitch-l"
        )}
        style={{ transformOrigin: "51px 27px" }}
        strokeDasharray={ghost ? "4 5" : undefined}
      />
      <path
        d="M69 27 C74 18, 83 13, 93 10"
        stroke="currentColor"
        strokeWidth="5.5"
        strokeLinecap="round"
        className={cn(
          "transition-transform",
          (walking || twitching) && "pc-twitch-r"
        )}
        style={{ transformOrigin: "69px 27px" }}
        strokeDasharray={ghost ? "4 5" : undefined}
      />

      {/* Head Dome */}
      <path
        d="M42 36 C43 22, 77 22, 78 36 Q60 31.5 42 36 Z"
        fill={ghost ? "none" : "currentColor"}
        stroke={ghost ? "currentColor" : "none"}
        strokeWidth={ghost ? "4" : undefined}
        strokeDasharray={ghost ? "4 5" : undefined}
      />

      {/* 6 Articulated Legs (Tripod Gait: A = LF, RM, LH | B = RF, LM, RH) */}
      <path
        d="M30 50 C23 46, 22 36, 14 29"
        stroke="currentColor"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={cn(walking && "pc-walk-a")}
        style={{ transformOrigin: "30px 50px" }}
        opacity={ghost ? 0.5 : 1}
      />
      <path
        d="M90 50 C97 46, 98 36, 106 29"
        stroke="currentColor"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={cn(walking && "pc-walk-b")}
        style={{ transformOrigin: "90px 50px" }}
        opacity={ghost ? 0.5 : 1}
      />
      <path
        d="M28 73 C19 76, 17 85, 13 96"
        stroke="currentColor"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={cn(walking && "pc-walk-b")}
        style={{ transformOrigin: "28px 73px" }}
        opacity={ghost ? 0.5 : 1}
      />
      <path
        d="M92 73 C101 76, 103 85, 107 96"
        stroke="currentColor"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={cn(walking && "pc-walk-a")}
        style={{ transformOrigin: "92px 73px" }}
        opacity={ghost ? 0.5 : 1}
      />
      <path
        d="M34 97 C26 102, 24 112, 26 123"
        stroke="currentColor"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={cn(walking && "pc-walk-a")}
        style={{ transformOrigin: "34px 97px" }}
        opacity={ghost ? 0.5 : 1}
      />
      <path
        d="M86 97 C94 102, 96 112, 94 123"
        stroke="currentColor"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={cn(walking && "pc-walk-b")}
        style={{ transformOrigin: "86px 97px" }}
        opacity={ghost ? 0.5 : 1}
      />

      {/* Outer Rounded Shield Carapace with Split Wing Base */}
      <path
        d="M55 121 C36 114, 28 97, 28 76 L28 53 C28 49, 43 43, 60 43 C77 43, 92 49, 92 53 L92 76 C92 97, 84 114, 65 121"
        stroke="currentColor"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={ghost ? "5 6" : undefined}
      />

      {/* Inner Interlocking "PC" Monogram */}
      {!ghost && (
        <>
          {/* P: vertical stem + top rounded bar */}
          <path
            d="M41 112 L41 62 C41 56, 45 54, 51 54 L59 54"
            stroke="currentColor"
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* P: lower bowl curving cleanly back into stem */}
          <path
            d="M66 61 C71 66, 70 79, 57 79 L41 79"
            stroke="currentColor"
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* C: upper arm interlocking through P counter */}
          <path
            d="M49 72 C53 64, 61 57, 67 54 C70 52.5, 73 53.5, 76 56 L84 64"
            stroke="currentColor"
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* C: lower arm + split carapace wing spine */}
          <path
            d="M55 121 L55 88 L67 98 C69.5 100, 72 99.5, 74.5 97 L84 85"
            stroke="currentColor"
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Right inner split stub */}
          <path
            d="M65 121 L65 107"
            stroke="currentColor"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  )
}