import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { withLegacyDecision } from "@/lib/fuel-decision"
import { bkkMonthRange, bkkYearRange, escapeRegex } from "@/lib/query-text"


export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)

    const yearsParam = searchParams.get("years") 
    const monthParam = searchParams.get("months") 
    const plate = searchParams.get("plate")
  
    // จำกัดปี 2020..ปีหน้า ไม่เกิน 5 ปี — กันคำขอที่ใส่ปีมาเป็นร้อยจนสร้าง $or หลายพันข้อ
    const curYear = new Date().getFullYear()
    const years = yearsParam
      ? [...new Set(yearsParam.split(',').map(y => parseInt(y.trim())))]
          .filter(y => !isNaN(y) && y >= 2020 && y <= curYear + 1)
          .slice(0, 5)
      : [curYear]
    if (years.length === 0) {
      return NextResponse.json({ error: "years ต้องอยู่ระหว่าง 2020 ถึงปีหน้า" }, { status: 400 })
    }

      // monthParam = 1,2,3,4,5,6,7,8,9,10,11,12
    const months = monthParam
      ? [...new Set(monthParam.split(',').map(m => parseInt(m.trim())))].filter(m => !isNaN(m) && m >= 1 && m <= 12)
      : []

    const client = await clientPromise
    const db = client.db("analytics")
    const col = db.collection("fuel_drop_reviews")

    // ขอบเดือน/ปีตามเวลาไทย (server รันเป็น UTC — new Date(y, m, 1) จะได้ขอบแบบ UTC)
    const dateQueries =
      months.length > 0
        ? years.flatMap((year) => months.map((month) => ({ created_at: bkkMonthRange(year, month) })))
        : years.map((year) => ({ created_at: bkkYearRange(year) }))

    const data = await col
      .find({
        $or: dateQueries,
        plate: plate ? { $regex: escapeRegex(plate.trim()), $options: "i" } : { $exists: true },
      })
      // แดชบอร์ดใช้แค่ช่องเหล่านี้ (_id + revision_of ไว้ตัดรีวิวที่ถูกแก้ทับ) — ไม่ส่ง reviewer/note ออกไป
      .project({ plate: 1, decision: 1, fuel_diff: 1, created_at: 1, revision_of: 1 })
      .sort({ created_at: -1 })
      .maxTimeMS(10000)
      .toArray()

    // รีวิวจากหน้าใหม่ใช้คำตัดสินชุดใหม่ — แปลงเป็นคำเดิมให้กราฟ/ตัวนับของแดชบอร์ดนับต่อได้
    return NextResponse.json(data.map(withLegacyDecision))
  } catch (error) {
    console.error("❌ GET fuel detection error:", error)
    return NextResponse.json(
      { error: "Failed to fetch fuel detection data" },
      { status: 500 }
    )
  }
}