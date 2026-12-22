import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"

/* ============================================================================
   GET – list plate (optional filter by date range)
   GET /api/driver
   GET /api/drivers?month=xx&year=xxxx
============================================================================ */

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)

    const month = searchParams.get("month") || ""
    const year = searchParams.get("year") || ""

    const [month_from, month_to] = month.split(",").map(Number)
    const [year_from, year_to] = year.split(",").map(Number)
    if (![month_from, month_to, year_from, year_to].every(Number.isInteger)) {
      return NextResponse.json([])
    }

    const client = await clientPromise
    const db = client.db("atms")
    const col = db.collection("drivers_risk")

    // เทียบเป็น year*12+month — ช่วงข้ามปี (ธ.ค.→ม.ค.) ถึงจะเจอข้อมูล
    const ym = { $add: [{ $multiply: ["$year", 12] }, "$month"] }
    const plates = await col.distinct("plateh", {
      $expr: {
        $and: [
          { $gte: [ym, year_from * 12 + month_from] },
          { $lte: [ym, year_to * 12 + month_to] },
        ],
      },
    })
    const distincts = plates
      .filter((p): p is string => typeof p === "string" && p !== "")
      .sort((x, y) => (x < y ? -1 : x > y ? 1 : 0)) // ลำดับเดียวกับ sort({ plateh: 1 }) เดิม

    return NextResponse.json(distincts)
  } catch (error) {
    console.error("❌ GET drivers error:", error)
    return NextResponse.json(
      { error: "Failed to fetch drivers" },
      { status: 500 }
    )
  }
}