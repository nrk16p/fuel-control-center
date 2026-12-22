"use client"

import { useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { keyAction } from "@/lib/fuel-decision"
import {
  DEFAULT_LIMIT, eventPath, eventsUrl, listCaption, neighbourId, nextLimit, nextWaitingId, type StatusFilter,
} from "@/lib/fuel-events"
import type { DailySummary, Decision, EventClass, FuelEvent, Source } from "@/lib/fuel-types"
import { DecisionBar } from "./DecisionBar"
import { EventCard } from "./EventCard"
import { EventFilters, type QueueFilters } from "./EventFilters"
import { EventPanel } from "./EventPanel"
import { MorningCard } from "./MorningCard"
import { useJson } from "./useJson"

type SummaryResponse = { date: string; summary: DailySummary | null; checkFirst: FuelEvent[] }
type EventsResponse = { filter: { from: string; to: string }; total: number; truncated: boolean; events: FuelEvent[] }

/** null = บันทึกแล้ว; ไม่งั้นคืนรหัส HTTP + ข้อความ */
async function postDecision(id: string, decision: Decision, note: string): Promise<{ status: number; error: string } | null> {
  try {
    const res = await fetch(`${eventPath(id)}/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, note }),
    })
    if (res.ok) return null
    if (res.status === 401) return { status: 401, error: "ต้องเข้าสู่ระบบใหม่ก่อนบันทึก" }
    const body: unknown = await res.json().catch(() => null)
    const error =
      body && typeof body === "object" && "error" in body ? String((body as { error: unknown }).error) : `บันทึกไม่สำเร็จ (${res.status})`
    return { status: res.status, error }
  } catch {
    return { status: 0, error: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ — ลองอีกครั้ง" }
  }
}

export function QueueTab() {
  const params = useSearchParams()
  const [filters, setFilters] = useState<QueueFilters>(() => ({
    from: params.get("from") ?? "",
    to: params.get("to") ?? "",
    status: (params.get("status") as StatusFilter | null) ?? "waiting",
    cls: (params.get("class") as EventClass | null) ?? "",
    source: (params.get("source") as Source | null) ?? "",
    branch: "",
    fleet: "",
    plant: "",
  }))
  const [selectedId, setSelectedId] = useState<string | null>(() => params.get("event"))
  const [limit, setLimit] = useState(DEFAULT_LIMIT)
  const [decided, setDecided] = useState<Record<string, Decision>>({})
  const [note, setNote] = useState("")
  const [pendingLoss, setPendingLoss] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [panelTick, setPanelTick] = useState(0)
  const noteRef = useRef<HTMLTextAreaElement>(null)

  const summary = useJson<SummaryResponse>(filters.to ? `/api/fuel/summary?date=${filters.to}` : "/api/fuel/summary")
  const list = useJson<EventsResponse>(
    eventsUrl({
      from: filters.from,
      to: filters.to,
      status: filters.status,
      class: filters.cls,
      source: filters.source,
      branch: filters.branch,
      fleet: filters.fleet,
      plant: filters.plant,
      limit: limit === DEFAULT_LIMIT ? null : limit,
    }),
  )

  // ผลการตัดสินที่เพิ่งบันทึก ทับบนรายการ (ไม่ต้องรอโหลดใหม่)
  const withDecided = (e: FuelEvent): FuelEvent =>
    decided[e._id] ? { ...e, status: "decided" as const, decision: decided[e._id] } : e
  // รายการโหลดไม่ผ่าน = ไม่โชว์ข้อมูลชุดเก่าค้างไว้
  const events = list.error ? [] : (list.data?.events ?? []).map(withDecided)
  const ids = events.map((e) => e._id)
  const more = list.data && !list.error ? nextLimit(limit, list.data.total) : null
  // เหตุการณ์ที่เลือกอาจไม่อยู่ในรายการ (กดจาก "ตรวจก่อน" หรือลิงก์ ?event=) — แผงจะโหลดเองจาก id
  const listed =
    events.find((e) => e._id === selectedId) ?? summary.data?.checkFirst.find((e) => e._id === selectedId) ?? null
  const selected = listed ? withDecided(listed) : null
  const shownFilters: QueueFilters = {
    ...filters,
    from: filters.from || list.data?.filter.from || "",
    to: filters.to || list.data?.filter.to || "",
  }

  function select(id: string | null) {
    setSelectedId(id)
    setNote("")
    setPendingLoss(false)
    setError(null)
  }

  async function save(decision: Decision) {
    const id = selectedId
    if (!id || saving) return
    setSaving(true)
    setError(null)
    const failed = await postDecision(id, decision, note)
    setSaving(false)
    if (failed) {
      if (failed.status === 409) {
        // มีคนตัดสินไปก่อน — โหลดรายการกับแผงใหม่ให้เห็นผลล่าสุด
        setError("มีคนตัดสินเหตุการณ์นี้ไปก่อนแล้ว โหลดผลล่าสุดมาให้แล้ว")
        setPendingLoss(false)
        setPanelTick((t) => t + 1)
        list.reload()
        return
      }
      setError(failed.error)
      if (failed.status === 404) list.reload() // งานกลางคืนแทนที่เหตุการณ์แล้ว
      return
    }
    const updated = events.map((e) => (e._id === id ? { ...e, status: "decided" as const, decision } : e))
    setDecided((prev) => ({ ...prev, [id]: decision }))
    select(nextWaitingId(updated, id))
  }

  function choose(decision: Decision) {
    if (decision === "real_loss") {
      setPendingLoss(true)
      noteRef.current?.focus()
      return
    }
    void save(decision)
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      const inText = !!target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)
      const action = keyAction(e.key, inText)
      if (!action) return
      e.preventDefault()
      if (action.type === "next" || action.type === "prev") select(neighbourId(ids, selectedId, action.type === "next" ? 1 : -1))
      else if (action.type === "close") select(null)
      else if (!selectedId) return
      else if (action.type === "note") noteRef.current?.focus()
      else choose(action.decision)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  return (
    <div className="space-y-4">
      <MorningCard
        date={summary.data?.date ?? null}
        summary={summary.data?.summary ?? null}
        checkFirst={summary.data?.checkFirst ?? []}
        loading={summary.loading}
        onOpen={select}
      />
      {summary.error && (
        <p role="alert" className="text-[14px] text-clay">
          {summary.error}
        </p>
      )}
      <EventFilters
        value={shownFilters}
        onChange={(next) => {
          setFilters(next)
          setLimit(DEFAULT_LIMIT)
          select(null)
        }}
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(300px,400px)_minmax(0,1fr)]">
        <section aria-label="คิวเหตุการณ์" className="space-y-2">
          {list.error ? (
            <p role="alert" className="text-[14px] text-clay">
              {list.error}
            </p>
          ) : (
            <p className="text-[13px] text-muted-ink">
              {list.loading
                ? "กำลังโหลด…"
                : listCaption(events.length, list.data?.total ?? events.length)}
            </p>
          )}
          {!list.loading && !list.error && events.length === 0 && (
            <p className="rounded-[18px] border border-line bg-surface p-4 text-[14px] text-muted-ink">ไม่มีเหตุการณ์ตามตัวกรองนี้</p>
          )}
          {events.map((e) => (
            <EventCard key={e._id} event={e} selected={e._id === selectedId} onSelect={() => select(e._id)} />
          ))}
          {more !== null && !list.loading && (
            <button
              type="button"
              onClick={() => setLimit(more)}
              className="w-full rounded-[14px] border border-line bg-surface px-3 py-2 text-[13px] font-semibold text-forest hover:bg-mint"
            >
              แสดงเพิ่ม (ถึง {more} รายการ)
            </button>
          )}
        </section>
        {selectedId ? (
          <div className="fixed inset-0 z-40 overflow-y-auto bg-cream p-4 lg:static lg:z-auto lg:overflow-visible lg:bg-transparent lg:p-0">
            <EventPanel key={`${selectedId}#${panelTick}`} eventId={selectedId} onClose={() => select(null)}>
              {(loaded) => {
                const shown = selected ?? withDecided(loaded)
                return (
                  <DecisionBar
                    suggestion={shown.suggestion}
                    current={shown.decision}
                    pendingLoss={pendingLoss}
                    note={note}
                    saving={saving}
                    error={error}
                    noteRef={noteRef}
                    onChoose={choose}
                    onNoteChange={setNote}
                    onSaveLoss={() => void save("real_loss")}
                  />
                )
              }}
            </EventPanel>
          </div>
        ) : (
          <p className="hidden rounded-[22px] border border-dashed border-line p-8 text-center text-[14px] text-muted-ink lg:block">
            เลือกเหตุการณ์ทางซ้าย หรือกด J เพื่อเริ่ม
          </p>
        )}
      </div>
    </div>
  )
}
