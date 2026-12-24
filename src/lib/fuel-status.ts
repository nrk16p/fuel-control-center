// หน้า /fuel-status: รถที่วิ่ง เทียบสถานะ ATMS กับสภาพกราฟน้ำมัน
// ข้อมูลมาจาก mena-backend-services GET /api/v1/fuel/fuel/status-check (แอปเรียก /api/fuel/status-check แล้ว Vercel ส่งต่อ)
// รูปร่างต้องตรงกับ services/fuel/status-check/routes.ts ฝั่ง BE

import type { CoverageStatus, Source } from "./fuel-types"

export type StatusFlag = "working_no_graph" | "working_bad_sensor" | "no_atms_status" | "no_fuel_box"

export type GpsBox = {
  source: Source
  status: CoverageStatus
  points: number
  minutes: number
  fuel_valid_share: number
  max_gap_min: number | null
  first: string | null
  last: string | null
  moved_km: number
}

export type StatusRow = {
  plate_key: string
  plate: string
  truck_code: string | null
  fleet: string | null
  plant: string | null
  atms: { code: string; label: string | null; raw: string } | null
  gps: GpsBox[]
  moved_km: number
  /** null = ปกติ */
  flag: StatusFlag | null
  reason: string
  /** เฉพาะคันที่ต้องตรวจ: ป้าย 3 วันล่าสุด เก่าไปใหม่ (วันสุดท้าย = วันที่เลือก) · BE เก่ายังไม่ส่งช่องนี้ */
  history?: DayMark[] | null
  /** ต้องตรวจครบทั้ง 3 วัน */
  streak?: boolean
}

/** idle = วันนั้นไม่ได้วิ่ง · null = ปกติ */
export type DayMark = { date: string; flag: StatusFlag | null | "idle" }

export type StatusCheck = {
  date: string
  atms: { rows: number; usual: number; partial: boolean }
  /** จำนวนเอกสารกราฟของวันนั้น แยกแหล่ง: 0 = แหล่งนั้นไม่เข้าทั้งวัน */
  gps: { docs: number; besttech: number; terminus: number }
  counts: Record<StatusFlag | "ok", number>
  rows: StatusRow[]
}

export type StatusFilter = StatusFlag | "ok" | "flagged" | "streak" | "all"

/** ป้ายสามข้อที่ทีมต้องตรวจ (no_fuel_box ไม่นับ — รถไม่ได้ติดเซนเซอร์น้ำมัน) */
export const FLAGGED: StatusFlag[] = ["working_no_graph", "working_bad_sensor", "no_atms_status"]

export const FLAG_LABEL: Record<StatusFlag | "ok", string> = {
  working_no_graph: "ลงวิ่งงาน ไม่มีกราฟ",
  working_bad_sensor: "ลงวิ่งงาน เซนเซอร์เสีย",
  no_atms_status: "ไม่มีสถานะใน ATMS",
  no_fuel_box: "ไม่เคยมีค่าน้ำมัน 14 วัน",
  ok: "ปกติ",
}

export const FLAG_TONE: Record<StatusFlag | "ok", string> = {
  working_no_graph: "bg-clay/10 text-clay",
  working_bad_sensor: "bg-butter/40 text-ink",
  no_atms_status: "bg-sky-50 text-sky-800",
  no_fuel_box: "bg-line text-muted-ink",
  ok: "bg-mint text-forest-dark",
}

/** ตัวกรองเสริมบนหน้า: ค่าว่าง = ไม่กรอง · box "none" = ไม่มีกล่อง · atms "none" = ไม่มีแถวใน ATMS */
export type RowFilters = { fleet: string; plant: string; box: "" | Source | "none"; atms: string }

export const NO_FILTERS: RowFilters = { fleet: "", plant: "", box: "", atms: "" }

export function matchesFilters(row: StatusRow, f: RowFilters): boolean {
  if (f.fleet && (row.fleet ?? "") !== f.fleet) return false
  if (f.plant && (row.plant ?? "") !== f.plant) return false
  if (f.box === "none" && row.gps.length > 0) return false
  if (f.box && f.box !== "none" && !row.gps.some((b) => b.source === f.box)) return false
  if (f.atms === "none" && row.atms) return false
  if (f.atms && f.atms !== "none" && row.atms?.code !== f.atms) return false
  return true
}

/** ตัวเลือกของ dropdown จากรถของวันนั้น เรียงตามจำนวนคันมากไปน้อย */
export function optionsOf(rows: StatusRow[], pick: (r: StatusRow) => string | null): { value: string; count: number }[] {
  const n = new Map<string, number>()
  for (const r of rows) {
    const v = pick(r)
    if (v) n.set(v, (n.get(v) ?? 0) + 1)
  }
  return [...n].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, "th"))
}

export function matchesStatus(row: StatusRow, filter: StatusFilter, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (q && ![row.plate, row.plate_key, row.truck_code ?? ""].some((s) => s.toLowerCase().includes(q))) return false
  if (filter === "all") return true
  if (filter === "flagged") return !!row.flag && FLAGGED.includes(row.flag)
  if (filter === "streak") return !!row.streak
  if (filter === "ok") return row.flag === null
  return row.flag === filter
}

/** ป้ายรายวันแบบสั้นในช่อง 3 วัน */
export function dayMark(m: DayMark): { text: string; tone: string; label: string } {
  if (m.flag === "idle") return { text: "–", tone: "text-muted-ink", label: "ไม่ได้วิ่ง" }
  if (m.flag === null) return { text: "✓", tone: "bg-mint text-forest-dark", label: "ปกติ" }
  return { text: m.flag === "no_fuel_box" ? "·" : "✗", tone: FLAG_TONE[m.flag], label: FLAG_LABEL[m.flag] }
}
