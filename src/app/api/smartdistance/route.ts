import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { escapeRegex } from "@/lib/query-text"

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)

    const year = searchParams.get("year")
    const month = searchParams.get("month")
    const search = searchParams.get("search")
    const plant = searchParams.get("plant")
    const site = searchParams.get("site")

    const client = await clientPromise
    const db = client.db("analytics")
    const collection = db.collection("smartdistance")

    const query: any = {}

    /* ---------------------------------
       📅 Date filter (TicketCreateAt is string)
    ---------------------------------- */
    if (year && !/^\d{4}$/.test(year)) {
      return NextResponse.json({ error: "ปีไม่ถูกต้อง" }, { status: 400 })
    }
    const monthNum = month ? Number(month) : null
    if (month && (!/^\d{1,2}$/.test(month) || monthNum! < 1 || monthNum! > 12)) {
      return NextResponse.json({ error: "เดือนไม่ถูกต้อง" }, { status: 400 })
    }
    const mm = monthNum ? String(monthNum).padStart(2, "0") : null

    if (year && mm) {
      query.TicketCreateAt = { $regex: `^${year}-${mm}` }
    } else if (year) {
      query.TicketCreateAt = { $regex: `^${year}` }
    } else if (mm) {
      // เลือกเดือนแต่ปี = ทุกปี → เดือนนั้นของทุกปี
      query.TicketCreateAt = { $regex: `^\\d{4}-${mm}` }
    }

    /* ---------------------------------
       🔍 Search (Ticket / Plate)
    ---------------------------------- */
    if (search && search.trim() !== "") {
      query.$or = [
        { TicketNo: { $regex: escapeRegex(search.trim()), $options: "i" } },
        { TruckPlateNo: { $regex: escapeRegex(search.trim()), $options: "i" } },
      ]
    }

    /* ---------------------------------
       🏭 PlantCode
    ---------------------------------- */
    if (plant && plant.trim() !== "") {
      query.PlantCode = plant
    }

    /* ---------------------------------
       📍 SiteCode
    ---------------------------------- */
    if (site && site.trim() !== "") {
      query.SiteCode = site
    }

    const data = await collection
      .find(query)
      .sort({ TicketCreateAt: -1 })
      .toArray()

    return NextResponse.json(data)
  } catch (error) {
    console.error("Smartdistance API Error:", error)
    return NextResponse.json(
      { error: "Failed to fetch smartdistance" },
      { status: 500 }
    )
  }
}
