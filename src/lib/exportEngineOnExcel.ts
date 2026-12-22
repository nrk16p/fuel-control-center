import * as XLSX from "xlsx"
import { saveAs } from "file-saver"
import type { EngineTripSummary } from "@/components/engineon/types"
import { thaiDateKey } from "@/lib/thai-time"

/** วันที่ตามเวลาไทย "dd/mm/yyyy" — ค่าที่อ่านไม่ได้ส่งคืนตามเดิม */
function excelDate(d: string): string {
  const ts = Date.parse(d)
  if (!Number.isFinite(ts)) return d ?? ""
  const [y, m, day] = thaiDateKey(ts).split("-")
  return `${day}/${m}/${y}`
}

export function exportEngineOnExcel(
  rows: EngineTripSummary[],
  filename = "engineon-summary.xlsx",
  gpsOf: (r: EngineTripSummary) => string
) {
  if (!rows || rows.length === 0) return

  // 🔁 map data → column ที่อยาก export
  const data = rows.map((r) => ({
    วันที่: excelDate(r.Date),
    ทะเบียน: r.TruckPlateNo,
    GPS: gpsOf(r),
    คนขับ: r.Supervisor ?? "",
    "Engine-On นอกแพลนท์ (นาที)": r.total_engine_on_min_not_plant ?? "",
    "Engine-On นอกแพลนท์": r.not_plant_hhmm ?? "",
    "ลิตร นอกแพลนท์": r.not_plant_liter ?? "",
    "Engine-On ในแพลนท์ (นาที)": r.TotalMinutes,
    "Engine-On ในแพลนท์": r.Duration_str,
    "สำรองเวลาโหลด (นาที)": r["สำรองเวลาโหลด"] ?? "",
    "ส่วนต่าง (นาที)": r["ส่วนต่าง"] ?? "",
    ส่วนต่าง: r["ส่วนต่าง_hhmm"] ?? "",
    Trip: r["#trip"],
    "ลิตร ในแพลนท์": r.จำนวนลิตร ?? "",
    Version: r.version_type,
    ปี: r.year,
    เดือน: r.month,
  }))

  const worksheet = XLSX.utils.json_to_sheet(data)
  const workbook = XLSX.utils.book_new()

  XLSX.utils.book_append_sheet(workbook, worksheet, "Engine-On")

  const excelBuffer = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
  })

  const blob = new Blob([excelBuffer], {
    type:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  })

  saveAs(blob, filename)
}
