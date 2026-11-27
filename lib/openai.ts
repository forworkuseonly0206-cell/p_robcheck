// lib/openai.ts (COMPLETE FILE - Option B Pro Flagship + Claude Fallback Router)

const SYSTEM_PROMPT =
  "You are Principal Bug Bounty Triager AI for ProbCheck (probcheck.in). " +
  "You audit source code with 100% deterministic accuracy and zero false positives. " +
  "Return ONLY a valid JSON array with no markdown formatting."

// Pro Flagship Groq Pool: prioritizes heavy reasoning/coding models when Claude isn't funded yet
const PRO_FLAGSHIP_GROQ_MODELS = [
  "openai/gpt-oss-120b",
  "llama-3.3-70b-versatile",
  "openai/gpt-oss-20b",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "llama-3.1-8b-instant",
]

// Free Tier Groq Pool: balanced rotation across available models
const FREE_GROQ_MODELS = [
  "llama-3.3-70b-versatile",
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "llama-3.1-8b-instant",
]

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function getGroqApiKeys(): string[] {
  const raw = [
    process.env.GROQ_API_KEY,
    process.env.GROQ_API_KEY_2,
    process.env.GROQ_API_KEY_3,
    process.env.GROQ_API_KEY_4,
  ]
    .filter(Boolean)
    .join(",")

  return raw
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean)
}

let roundRobinCounter = 0

// Temporary cooldown (15 mins) when Claude has no credits/quota so Pro scans don't stall
let claudeCooldownUntil = 0
const CLAUDE_COOLDOWN_MS = 15 * 60 * 1000

async function runGroqPool(
  prompt: string,
  models: string[],
  maxTokens = 4000
): Promise<string> {
  const keys = getGroqApiKeys()
  if (keys.length === 0) {
    throw new Error("Groq API not configured")
  }

  const startKeyIndex = roundRobinCounter++ % keys.length
  let lastStatus = 500
  let lastErrorText = ""

  for (let k = 0; k < keys.length; k++) {
    const apiKey = keys[(startKeyIndex + k) % keys.length]

    for (const groqModel of models) {
      try {
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: groqModel,
            messages: [
              { role: "system", content: SYSTEM_PROMPT },
              { role: "user", content: prompt },
            ],
            temperature: 0,
            max_tokens: maxTokens,
          }),
          signal: AbortSignal.timeout(12_000),
        })

        if (response.ok) {
          const data = await response.json()
          return data.choices?.[0]?.message?.content || "[]"
        }

        lastStatus = response.status
        lastErrorText = await response.text().catch(() => "")

        if (lastStatus === 429 || lastStatus >= 500) {
          console.warn(`⚡ Groq ${lastStatus} on ${groqModel} — switching immediately...`)
          continue
        }

        if (lastStatus === 404 || lastStatus === 400) {
          continue
        }
      } catch {
        console.warn(`⚡ Groq timeout/network error on ${groqModel} — switching model...`)
        continue
      }
    }
  }

  await sleep(600)
  try {
    const fallbackRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${keys[0]}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: prompt },
        ],
        temperature: 0,
        max_tokens: maxTokens,
      }),
      signal: AbortSignal.timeout(9_000),
    })
    if (fallbackRes.ok) {
      const data = await fallbackRes.json()
      return data.choices?.[0]?.message?.content || "[]"
    }
  } catch {
    // Fall through to error
  }

  console.error("Groq API exhausted all models:", lastStatus, lastErrorText.slice(0, 200))
  throw new Error(`Groq API failed: ${lastStatus}`)
}

/**
 * FREE TIER: Fast multi-model Groq pool
 */
export async function callGeminiJSON(prompt: string): Promise<string> {
  return runGroqPool(prompt, FREE_GROQ_MODELS, 4000)
}

/**
 * PRO TIER (Option B):
 * Uses Claude Sonnet 4 when ANTHROPIC_API_KEY is configured and has active credits.
 * Automatically routes to the Pro Flagship Groq pool when unconfigured or unfunded.
 */
export async function callClaudeJSON(prompt: string): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim()
  if (!apiKey) {
    return runGroqPool(prompt, PRO_FLAGSHIP_GROQ_MODELS, 4096)
  }

  if (Date.now() < claudeCooldownUntil) {
    return runGroqPool(prompt, PRO_FLAGSHIP_GROQ_MODELS, 4096)
  }

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 4096,
        temperature: 0,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(18_000),
    })

    if (response.ok) {
      const data = await response.json()
      return data.content?.[0]?.text || "[]"
    }

    if (
      response.status === 400 ||
      response.status === 401 ||
      response.status === 402 ||
      response.status === 429
    ) {
      console.warn(
        `⚡ Claude returned ${response.status} (likely unfunded/rate-limited) — cooling down Claude for 15m and using Pro Flagship Groq pool.`
      )
      claudeCooldownUntil = Date.now() + CLAUDE_COOLDOWN_MS
    } else {
      console.warn(`⚠️ Claude returned ${response.status}, falling back to Pro Flagship Groq pool...`)
    }

    return runGroqPool(prompt, PRO_FLAGSHIP_GROQ_MODELS, 4096)
  } catch {
    console.warn("⚠️ Claude request timed out/failed, falling back to Pro Flagship Groq pool...")
    return runGroqPool(prompt, PRO_FLAGSHIP_GROQ_MODELS, 4096)
  }
}

/**
 * Track AI costs for analytics
 */
export async function trackAICost(data: {
  userId: string
  scanId: string
  model: string
  inputTokens: number
  outputTokens: number
  estimatedCost: number
}) {
  try {
    console.log("💰 AI Cost:", {
      model: data.model,
      cost: `$${data.estimatedCost.toFixed(4)}`,
      tokens: data.inputTokens + data.outputTokens,
    })
  } catch (error) {
    console.error("Failed to track AI cost:", error)
  }
}