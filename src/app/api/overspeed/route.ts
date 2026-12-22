import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"

/**
 * start_datetime/end_datetime เก็บเวลาไทยตรง ๆ (naive) แต่ติด Z มา
 * อ่านค่า UTC ตรง ๆ ได้เลย ไม่ต้องบวก 7 ชม.
 */
function toBkkDate(dt: Date | string) {
  return new Date(dt)
}

function dateOnly(d: Date) {
  return d.toISOString().slice(0, 10) // YYYY-MM-DD
}

function timeOnly(d: Date) {
  return d.toISOString().slice(11, 19) // HH:mm:ss (ค่าที่เก็บเป็นเวลาไทยอยู่แล้ว — อ่านแบบ UTC ไม่ขึ้นกับ TZ ของเครื่อง)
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

    // start_datetime เป็นเวลาไทยที่เก็บในช่อง UTC — ใช้ขอบเที่ยงคืนตรง ๆ ไม่ต้องเลื่อน timezone
    if (year && month) {
      query.start_datetime = {
        $gte: new Date(Date.UTC(year, month - 1, 1)),
        $lt: new Date(Date.UTC(year, month, 1)),
      }
    } else if (year && !month) {
      query.start_datetime = {
        $gte: new Date(Date.UTC(year, 0, 1)),
        $lt: new Date(Date.UTC(year + 1, 0, 1)),
      }
    } else if (!year && month) {
      query.$expr = { $eq: [{ $month: "$start_datetime" }, month] }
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
    // 🔁 Enrich response (ค่าที่เก็บเป็นเวลาไทยอยู่แล้ว)
    // --------------------------------------------------
    const enriched = data.map((item) => {
      const startBkk = toBkkDate(item.start_datetime)
      const endBkk = toBkkDate(item.end_datetime)

      return {
        ...item,

        // ✅ keep original value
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
