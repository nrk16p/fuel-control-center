import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const year = searchParams.get("year")
    const month = searchParams.get("month")

    const client = await clientPromise
    const db = client.db("analytics")
    const collection = db.collection("engineon_trip_summary")

    // ค่าที่ไม่ใช่จำนวนเต็มไม่เอามากรอง (กัน NaN → ได้ผลว่างเปล่า)
    const y = Number(year)
    const m = Number(month)
    const query: any = {}
    if (year && Number.isInteger(y)) query.year = y
    if (month && Number.isInteger(m) && m >= 1 && m <= 12) query.month = m

    const data = await collection
      .find(query)
            .project({
        _id: 1,
        Supervisor: 1,
        driver_source: 1,
        "#trip": 1,
        version_type: 1,
        TotalMinutes: 1,
        total_engine_on_min_not_plant: 1,
        Duration_str: 1,
        Duration_str_not_plant: 1,
        TruckPlateNo: 1,
        Date: 1,
        สำรองเวลาโหลด: 1,
        ส่วนต่าง: 1,
        ส่วนต่าง_hhmm: 1,
        จำนวนลิตร: 1,
        not_plant_minutes: 1,
        not_plant_hhmm: 1,
        not_plant_liter: 1,
        year: 1,
        month: 1,
        เลขรถ:1,
        ประเภทยานพาหนะ:1
      })
      .sort({ Date: -1, TruckPlateNo: 1 })
      .maxTimeMS(20000)
      .toArray()

    return NextResponse.json(data)
  } catch (error) {
    console.error("MongoDB Fetch Error:", error)
    return NextResponse.json(
      { error: "Failed to fetch engineon trip summary" },
      { status: 500 }
    )
  }
}
