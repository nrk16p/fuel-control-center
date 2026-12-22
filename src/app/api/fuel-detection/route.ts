import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { toDateFromThai, overlap, parseDDMMYYYY } from "@/lib/dt-th"

/* -------------------------------------------------
   Convert row to timestamp (for review overlap only)
------------------------------------------------- */
function toTs(row: any) {
  const dt = toDateFromThai(row["วันที่"], row["เวลา"])
  return dt ? dt.getTime() : null
}

/* -------------------------------------------------
   🔧 Parse "DD/MM/YYYY" + "เวลา" → timestamp
   ใช้สำหรับ sort ใน API (ไม่แตะ DB)
------------------------------------------------- */
function parseThaiDateTime(row: any): number {
  try {
    if (!row["วันที่"]) return 0
    const parts = String(row["วันที่"]).split("/")
    if (parts.length !== 3) return 0

    const dd = parts[0].padStart(2, "0")
    const mm = parts[1].padStart(2, "0")
    const yyyy = parts[2]
    const time = row["เวลา"] && String(row["เวลา"]).length >= 5 ? row["เวลา"] : "00:00:00"

    const iso = `${yyyy}-${mm}-${dd}T${time}`
    const d = new Date(iso)
    return isNaN(d.getTime()) ? 0 : d.getTime()
  } catch {
    return 0
  }
}

/* -------------------------------------------------
   Build list of "DD/MM/YYYY" strings between start-end (inclusive)
   ✅ Fix for string-date comparison issue in Mongo
------------------------------------------------- */
function pad2(n: number) {
  return String(n).padStart(2, "0")
}

// สร้างรายการวันแบบ UTC ล้วน — ไม่ขึ้นกับ TZ ของเครื่อง (Vercel/backend = UTC)
function buildDateListDDMMYYYY(startDate: string, endDate: string) {
  const a = parseDDMMYYYY(startDate)
  const b = parseDDMMYYYY(endDate)
  if (!a || !b) return []

  let cur = Date.UTC(a.yyyy, a.mm - 1, a.dd)
  let end = Date.UTC(b.yyyy, b.mm - 1, b.dd)
  if (cur > end) [cur, end] = [end, cur]

  const out: string[] = []
  while (cur <= end) {
    const d = new Date(cur)
    out.push(`${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`)
    cur += DAY_MS
  }
  return out
}

const DAY_MS = 86_400_000
const MAX_RANGE_DAYS = 31
const MAX_ROWS = 100_000

// วันที่ DD/MM/YYYY ที่ใช้ได้จริง (กันปี 1 หรือ 9999 และวันที่อย่าง 31/02)
function validDay(dateStr: string) {
  const d = /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(dateStr) ? parseDDMMYYYY(dateStr) : null
  if (!d || d.yyyy < 2015 || d.yyyy > 2100) return null
  const ms = Date.UTC(d.yyyy, d.mm - 1, d.dd)
  const back = new Date(ms)
  if (back.getUTCDate() !== d.dd || back.getUTCMonth() !== d.mm - 1) return null
  return ms
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams

    const plateDriver = params.get("plateDriver")?.trim() || ""
    const startDate = params.get("startDate") || "" // DD/MM/YYYY
    const endDate = params.get("endDate") || ""     // DD/MM/YYYY

    const statusesParam = params.get("statuses")
    const statuses = statusesParam
      ? statusesParam.split(",").map(s => s.trim()).filter(Boolean)
      : []

    const movingOnly = params.get("movingOnly") === "true"

    // default = false (ไม่ซ่อน)
    const skipReviewed = params.get("skipReviewed") === "true"

    // ต้องมีครบทะเบียน + ช่วงวัน และช่วงไม่เกิน 31 วัน — กันดึงทั้งคอลเลกชัน
    const startMs = validDay(startDate)
    const endMs = validDay(endDate)
    if (!plateDriver || startMs == null || endMs == null) {
      return NextResponse.json(
        { error: "ต้องระบุ plateDriver, startDate, endDate (DD/MM/YYYY)" },
        { status: 400 }
      )
    }
    if (Math.abs(endMs - startMs) / DAY_MS + 1 > MAX_RANGE_DAYS) {
      return NextResponse.json(
        { error: `เลือกช่วงได้ไม่เกิน ${MAX_RANGE_DAYS} วัน` },
        { status: 400 }
      )
    }

    const client = await clientPromise
    const db = client.db("terminus")

    const query: any = {}

    /* -------------------------------------------------
       ✅ ACCURACY: Do NOT use $gte/$lte on "DD/MM/YYYY" string
       Use exact date list only (prevents year 2026 leaking)
    ------------------------------------------------- */
    query["วันที่"] = { $in: buildDateListDDMMYYYY(startDate, endDate) }
    query["ทะเบียนพาหนะ"] = plateDriver
    if (statuses.length > 0) query["สถานะ"] = { $in: statuses }

    /* -------------------------------------------------
       🔴 NO SAMPLING: fetch raw points only (visual layer)
       ❌ ไม่ sort ใน Mongo ด้วย "วันที่/เวลา" (เพราะเป็น string)
       ✅ จะ sort ใน API ด้วย Date จริงด้านล่าง
    ------------------------------------------------- */
    let jobs = await db
      .collection("driving_log")
      .find(query)
      .project({
        "ทะเบียนพาหนะ": 1,
        "วันที่": 1,
        "เวลา": 1,
        "น้ำมัน": 1,
        "ความเร็ว(กม./ชม.)": 1,
        "สถานะ": 1,
      })
      .limit(MAX_ROWS)
      .maxTimeMS(20_000)
      .toArray()

    /* -------------------------------------------------
       🧭 FILTER: moving only
    ------------------------------------------------- */
    if (movingOnly) {
      jobs = jobs.filter(j => Number(j["ความเร็ว(กม./ชม.)"] ?? 0) > 0)
    }

    /* -------------------------------------------------
       🧮 SORT: Year → Month → Day → Time (ใน API)
       แก้ปัญหา: 01/05/2026 มาก่อน 30/12/2025
    ------------------------------------------------- */
    jobs.sort((a, b) => {
      const ta = parseThaiDateTime(a)
      const tb = parseThaiDateTime(b)
      return ta - tb
    })

    /* -------------------------------------------------
       Optional: hide reviewed points (visual only)
       Business truth remains in fuel_drop_reviews
    ------------------------------------------------- */
    if (skipReviewed) {
      const wStart = toDateFromThai(startDate, "00:00:00")
      const wEnd = toDateFromThai(endDate, "23:59:59")
      if (wStart && wEnd) {
        const adb = client.db("analytics")
        const reviews = await adb
          .collection("fuel_drop_reviews")
          .find({
            plate: plateDriver,
            start_ts: { $lte: wEnd.getTime() },
            end_ts: { $gte: wStart.getTime() },
          })
          .project({ start_ts: 1, end_ts: 1 })
          .toArray()

        const windows = reviews.map(r => [Number(r.start_ts), Number(r.end_ts)] as const)

        jobs = jobs.filter(row => {
          const ts = toTs(row)
          if (ts == null) return true
          for (const [a, b] of windows) {
            if (overlap(ts, ts, a, b)) return false
          }
          return true
        })
      }
    }

    return NextResponse.json(jobs)
  } catch (err) {
    console.error("FUEL DETECTION FETCH ERROR:", err)
    return NextResponse.json(
      { error: "Failed to fetch fuel detection data" },
      { status: 500 }
    )
  }
}
