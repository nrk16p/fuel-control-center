import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { bkkMonthRange, bkkYearRange } from "@/lib/query-text"

/**
 * Convert UTC datetime -> Bangkok time (UTC+7)
 */
function toBkkDate(dt: Date | string) {
  const d = new Date(dt)
  return new Date(d.getTime() + 7 * 60 * 60 * 1000)
}

function dateOnly(d: Date) {
  return d.toISOString().slice(0, 10) // YYYY-MM-DD
}

function timeOnly(d: Date) {
  return d.toISOString().slice(11, 19) // HH:mm:ss (d เลื่อนเป็นเวลาไทยแล้ว — อ่านแบบ UTC ไม่ขึ้นกับ TZ ของเครื่อง)
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)

    const yearParam = searchParams.get("year")
    const monthParam = searchParams.get("month")

    const year =
      yearParam && yearParam !== "all" ? Number(yearParam) : undefined
    const month =
      monthParam && monthParam !== "all" ? Number(monthParam) : undefined

    const client = await clientPromise
    const db = client.db("analytics")
    const collection = db.collection("overspeed")

    const query: any = {}

    // ขอบเดือน/ปีตามเวลาไทย — start_datetime เก็บเป็น UTC (00:00–06:59 ไทยวันที่ 1 = วันก่อนใน UTC)
    if (year && month) {
      query.start_datetime = bkkMonthRange(year, month)
    } else if (year && !month) {
      query.start_datetime = bkkYearRange(year)
    } else if (!year && month) {
      query.$expr = { $eq: [{ $month: { date: "$start_datetime", timezone: "Asia/Bangkok" } }, month] }
    }

    // --------------------------------------------------
    // 📦 Fetch data
    // --------------------------------------------------
    const data = await collection
      .find(query)
      .project({
        _id: 1,
        segment_id: 1,
        vehicle: 1,
        start_datetime: 1,
        end_datetime: 1,
        duration_minutes: 1,
        sum_distance_km: 1,
        record:1,
        avg_speed: 1,
        max_speed: 1,
        w_speed: 1,
        speed_group: 1,
        source: 1,
      })
      .sort({ start_datetime: -1, vehicle: 1 })
      .toArray()

    // --------------------------------------------------
    // 🔁 Enrich response (UTC -> BKK)
    // --------------------------------------------------
    const enriched = data.map((item) => {
      const startBkk = toBkkDate(item.start_datetime)
      const endBkk = toBkkDate(item.end_datetime)

      return {
        ...item,

        // ✅ keep original UTC
        start_datetime: item.start_datetime,
        end_datetime: item.end_datetime,

        // ✅ Bangkok date & time
        start_date: dateOnly(startBkk),
        start_time: timeOnly(startBkk),
        end_date: dateOnly(endBkk),
        end_time: timeOnly(endBkk),

        // ✅ month/year (BKK based)
        month: startBkk.getUTCMonth() + 1,
        year: startBkk.getUTCFullYear(),
      }
    })

    return NextResponse.json(enriched)
  } catch (error) {
    console.error("MongoDB Fetch Error:", error)
    return NextResponse.json(
      { error: "Failed to fetch overspeed" },
      { status: 500 }
    )
  }
}
