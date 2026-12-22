"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import EngineonDetailClient, { type RawEngineonData } from "@/components/engineon/EngineonDetailClient"
import { thaiDate } from "@/lib/gps-provider"
import { fmtThaiTime } from "@/lib/thai-time"

type LivePayload = { day?: string; vehicles?: string[]; events: RawEngineonData[]; points: number; limit_per_min: number }
type State =
  | { kind: "loading" }
  | { kind: "ready"; data: LivePayload; at: number }
  | { kind: "limited"; reason: "ours" | "besttech"; until: number; limit: number }
  | { kind: "failed"; message: string; login?: boolean }

const cacheKey = (id: string) => `besttech-engineon:${id}`
// เก็บผลไว้ 10 นาที — วันนี้รถยังวิ่งอยู่ ข้อมูลเก่าเกินนี้ควรดึงใหม่
const CACHE_TTL_MS = 10 * 60_000

function readCache(id: string): { data: LivePayload; at: number } | null {
  try {
    const raw = sessionStorage.getItem(cacheKey(id))
    if (!raw) return null
    const c = JSON.parse(raw) as { data?: LivePayload; at?: number }
    if (!c.data || typeof c.at !== "number" || Date.now() - c.at > CACHE_TTL_MS) return null
    return { data: c.data, at: c.at }
  } catch {
    return null
  }
}

function writeCache(id: string, data: LivePayload, at: number) {
  try {
    sessionStorage.setItem(cacheKey(id), JSON.stringify({ data, at }))
  } catch {
    // storage blocked — the page still works, a refresh just calls Besttech again
  }
}

export default function BesttechLiveDetail({ id }: { id: string }) {
  const [state, setState] = useState<State>({ kind: "loading" })
  const [now, setNow] = useState(() => Date.now())

  const load = useCallback(async (useCache = false) => {
    const cached = useCache ? readCache(id) : null
    if (cached) {
      setState({ kind: "ready", data: cached.data, at: cached.at })
      return
    }
    setState({ kind: "loading" })
    try {
      const res = await fetch(`/api/engineon/besttech?id=${encodeURIComponent(id)}`, { cache: "no-store" })
      const body = await res.json().catch(() => ({}))
      if (res.status === 401) {
        setState({ kind: "failed", message: "กรุณาเข้าสู่ระบบ", login: true })
        return
      }
      if (res.status === 429) {
        setState({
          kind: "limited", reason: body.reason === "besttech" ? "besttech" : "ours",
          until: Date.now() + (Number(body.retry_after_s) || 60) * 1000, limit: Number(body.limit_per_min) || 5,
        })
        return
      }
      if (!res.ok) {
        setState({ kind: "failed", message: failedText(res.status, body) })
        return
      }
      const at = Date.now()
      writeCache(id, body, at)
      setState({ kind: "ready", data: body, at })
    } catch {
      setState({ kind: "failed", message: "ต่อเซิร์ฟเวอร์ไม่ได้ เช็กเน็ตแล้วลองใหม่" })
    }
  }, [id])

  useEffect(() => {
    // deferred one tick: React dev mode mounts twice, and the cleanup stops the first call
    // from spending one of the 5 shared Besttech calls
    const t = setTimeout(() => load(true), 0)
    return () => clearTimeout(t)
  }, [load])

  useEffect(() => {
    if (state.kind !== "limited") return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [state.kind])

  const notice = (
    <div className="mt-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
      รถคันนี้ใช้ GPS Besttech ดึงสดตอนเปิดแล้วเก็บไว้ 10 นาที ทั้งระบบดึงได้ไม่เกิน 5 ครั้งต่อนาที
      {state.kind === "ready" && (
        <div className="mt-1 flex items-center justify-between gap-2">
          <span>ดึงล่าสุด {fmtThaiTime(state.at)} น.</span>
          <button onClick={() => load()} className="rounded border border-sky-300 bg-white px-2 py-0.5 text-sky-700 hover:bg-sky-100">
            ดึงใหม่
          </button>
        </div>
      )}
    </div>
  )

  if (state.kind === "ready") {
    if (!state.data.events.length) {
      const day = state.data.day ?? id.split("_").pop() ?? ""
      const dayText = /^\d{4}-\d{2}-\d{2}$/.test(day) ? `วันที่ ${thaiDate(day)} ` : ""
      return (
        <Centered>
          {notice}
          <p className="mt-4 text-gray-600">
            {state.data.vehicles && state.data.vehicles.length === 0
              ? "ไม่เจอทะเบียนนี้ในรายชื่อรถของ Besttech"
              : `${dayText}รถคันนี้ไม่มีช่วงจอดติดเครื่อง (Besttech ส่งจุดมา ${state.data.points.toLocaleString()} จุด)`}
          </p>
          <BackLink />
        </Centered>
      )
    }
    return <EngineonDetailClient events={state.data.events} sourceLabel="Besttech · สด" notice={notice} />
  }

  if (state.kind === "limited") {
    const left = Math.max(0, Math.ceil((state.until - now) / 1000))
    return (
      <Centered>
        <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {state.reason === "ours"
            ? `นาทีนี้ดึงข้อมูล Besttech ครบ ${state.limit} ครั้งแล้ว (นับรวมทุกคนที่เปิดหน้านี้)`
            : "Besttech ยังไม่ให้ดึงข้อมูลตอนนี้ เพราะมีงานอื่นดึงอยู่"}
          <br />
          {left > 0 ? `รออีก ${left} วินาทีแล้วกดลองใหม่` : "กดลองใหม่ได้เลย"}
        </div>
        <button
          onClick={() => load()}
          disabled={left > 0}
          className="mt-4 rounded-md bg-blue-600 px-4 py-2 text-white disabled:cursor-not-allowed disabled:bg-gray-300"
        >
          ลองใหม่
        </button>
        <BackLink />
      </Centered>
    )
  }

  if (state.kind === "failed") {
    return (
      <Centered>
        <p className="text-red-600">{state.message}</p>
        {state.login ? (
          <a
            href={`/login?callbackUrl=${encodeURIComponent(`/engineon/${encodeURIComponent(id)}`)}`}
            className="mt-4 rounded-md bg-blue-600 px-4 py-2 text-white"
          >
            เข้าสู่ระบบ
          </a>
        ) : (
          <button onClick={() => load()} className="mt-4 rounded-md bg-blue-600 px-4 py-2 text-white">ลองใหม่</button>
        )}
        <BackLink />
      </Centered>
    )
  }

  return (
    <Centered>
      {notice}
      <p className="mt-4 text-gray-500">กำลังดึงข้อมูลจาก Besttech…</p>
    </Centered>
  )
}

function failedText(status: number, body: { error?: unknown; reason?: unknown }): string {
  if (status === 400) return "ลิงก์ไม่ถูกต้อง กลับไปเปิดจากหน้าตารางอีกครั้ง"
  if (status === 503 && typeof body.error === "string") return body.error
  if (body.reason === "network_or_db") return "ต่อ Besttech หรือฐานข้อมูลไม่ได้ ลองใหม่อีกครั้ง"
  if (typeof body.reason === "string") return `Besttech ตอบกลับผิดพลาด (${body.reason}) ลองใหม่อีกครั้ง`
  return "ดึงข้อมูลจาก Besttech ไม่สำเร็จ ลองใหม่อีกครั้ง"
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 text-center">{children}</div>
}

function BackLink() {
  return <Link href="/engineon" className="mt-6 text-sm text-blue-600 hover:underline">← กลับไปหน้าตาราง</Link>
}
