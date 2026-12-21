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
}

export type StatusCheck = {
  date: string
  atms: { rows: number; usual: number; partial: boolean }
  /** จำนวนเอกสารกราฟของวันนั้น แยกแหล่ง: 0 = แหล่งนั้นไม่เข้าทั้งวัน */
  gps: { docs: number; besttech: number; terminus: number }
  counts: Record<StatusFlag | "ok", number>
  rows: StatusRow[]
}

export type StatusFilter = StatusFlag | "ok" | "flagged" | "all"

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

export function matchesStatus(row: StatusRow, filter: StatusFilter, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (q && ![row.plate, row.plate_key, row.truck_code ?? ""].some((s) => s.toLowerCase().includes(q))) return false
  if (filter === "all") return true
  if (filter === "flagged") return !!row.flag && FLAGGED.includes(row.flag)
  if (filter === "ok") return row.flag === null
  return row.flag === filter
}
