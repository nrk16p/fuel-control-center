import clientPromise from "@/lib/mongodb"
import { NextResponse } from "next/server"
import { escapeRegex } from "@/lib/query-text"
import { thaiDateKey, DAY_MS, MAX_DATE_KEYS } from "@/lib/thai-time"

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)

    const plate = searchParams.get("plate")
    const client = searchParams.get("client")
    const keyword = searchParams.get("keyword")
    const daysAgo = searchParams.get("daysAgo")

    const mongo = await clientPromise
    const db = mongo.db("analytics")
    const collection = db.collection("processed_ldf")

    const filter: any = {}

    // ================================
    // 🚚 plate
    // ================================
    if (plate) {
      filter["ทะเบียนหัว"] = { $regex: escapeRegex(plate.trim()), $options: "i" }
    }

    // ================================
    // 🧠 client
    // ================================
    if (client) {
      filter["client"] = client
    }

    // ================================
    // 📅 daysAgo
    // ================================
    if (daysAgo) {
      const days = Number(daysAgo)
      if (!Number.isInteger(days) || days < 0 || days > MAX_DATE_KEYS - 1) {
        return NextResponse.json(
          { error: "daysAgo ต้องเป็นเลขจำนวนเต็ม 0–365" },
          { status: 400 }
        )
      }

      // วันตามเวลาไทย ไม่ใช้นาฬิกาเครื่อง (server เป็น UTC)
      const dateList: string[] = []

      for (let i = 0; i <= days; i++) {
        const key = thaiDateKey(Date.now() - i * DAY_MS)
        const [y, m, d] = key.split("-")
        dateList.push(`${d}/${m}/${y}`)
      }

      filter["วันที่"] = { $in: dateList }
    }

    // ================================
    // 🔍 keyword (search all important fields)
    // ================================
    if (keyword) {
      filter["$or"] = [
        { LDT: { $regex: escapeRegex(keyword), $options: "i" } },
        { "ทะเบียนหัว": { $regex: escapeRegex(keyword), $options: "i" } },
        { "แพล้นท์": { $regex: escapeRegex(keyword), $options: "i" } },
        { "บริการ": { $regex: escapeRegex(keyword), $options: "i" } }
      ]
    }

    console.log("🧠 FILTER:", filter)

    // ================================
    // 🚀 QUERY (NO projection)
    // ================================
    const docs = await collection
      .find(filter) // 🔥 เอาทุก field
      .sort({ updated_at: -1 })
      .limit(1000) // กัน data ระเบิด
      .toArray()

    return NextResponse.json(docs)

  } catch (error) {
    console.error("❌ processed_ldf error:", error)
    return NextResponse.json(
      { error: "Server error" },
      { status: 500 }
    )
  }
}