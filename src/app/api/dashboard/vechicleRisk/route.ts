import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { escapeRegex } from "@/lib/query-text"


export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)

    const yearsParam = searchParams.get("years") || ''
    const plate = searchParams.get("plate") || ""

    // Parse years (comma-separated, e.g., "2024,2025,2026")
    const curYear = new Date().getFullYear()
    const years = yearsParam
      ? [...new Set(yearsParam.split(',').map(y => parseInt(y.trim())))]
          .filter(y => !isNaN(y) && y >= 2020 && y <= curYear + 1)
          .slice(0, 5)
      : [curYear]
    if (years.length === 0) {
      return NextResponse.json({ error: "years ต้องอยู่ระหว่าง 2020 ถึงปีหน้า" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("atms")
    const col = db.collection("drivers_risk")

    const data = await col
      .find({
        year: { $in: years },
        ...(plate.trim() ? { plateh: { $regex: escapeRegex(plate.trim()), $options: "i" } } : {}),
      })
      .project({ driver: 1, plateh: 1, truckno: 1, month: 1, year: 1 })
      .sort({ year: -1, month: -1, driver: 1 })
      .limit(5000)
      .maxTimeMS(10000)
      .toArray()

    return NextResponse.json(data)
  } catch (error) {
    console.error("❌ GET vehicle risk error:", error)
    return NextResponse.json(
      { error: "Failed to fetch vehicle risk data" },
      { status: 500 }
    )
  }
}