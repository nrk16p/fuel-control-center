import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { ObjectId } from "mongodb"
import { requireUser } from "@/lib/api-guard"

/* ============================================================================
   GET – list plants (optional filter by client)
   GET /api/driver
   GET /api/drivers?month=xx&year=xxxx
============================================================================ */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)

    const month = Number(searchParams.get("month"))
    const year = Number(searchParams.get("year"))

    // console.log("GET month, year:", month, year)

    const client = await clientPromise
    const db = client.db("atms")
    const col = db.collection("drivers_risk")

    const data = await col
      .find({
        month,
        year,
      })
      .sort({ driver: 1 })
      .toArray()

    return NextResponse.json(data)
  } catch (error) {
    console.error("❌ GET drivers error:", error)
    return NextResponse.json(
      { error: "Failed to fetch drivers" },
      { status: 500 }
    )
  }
}
/* ============================================================================
   POST – create new plant
   POST /api/plants
============================================================================ */
export async function POST(request: Request) {
  const user = await requireUser()
  if (!("email" in user)) return user
  try {
    const body = await request.json()
    const { driver, month, year } = body ?? {}

    if (
      !Array.isArray(driver) ||
      driver.length === 0 ||
      driver.length > 200 ||
      !driver.every((d: unknown) => typeof d === "string")
    ) {
      return NextResponse.json(
        { error: "driver ต้องเป็นรายชื่อ (ข้อความ) 1–200 ชื่อ" },
        { status: 400 }
      )
    }
    const names: string[] = [
      ...new Set(
        (driver as string[]).map((d) => d.replace(/\s+/g, " ").trim()).filter(Boolean)
      ),
    ]
    const m = Number(month)
    const y = Number(year)
    if (
      names.length === 0 ||
      !Number.isInteger(m) || m < 1 || m > 12 ||
      !Number.isInteger(y) || y < 2025
    ) {
      return NextResponse.json(
        { error: "ต้องมีรายชื่อ และเดือน 1–12 กับปีตั้งแต่ 2025" },
        { status: 400 }
      )
    }

    const clientMongo = await clientPromise
    const db = clientMongo.db("atms")

    const colGet = db.collection("driver_cost_ticket")
    const colPost = db.collection("drivers_risk")

    const tickets = await colGet
      .find(
        { พจส1: { $in: names }, mmyy: `${m}/${y}` },
        { projection: { พจส1: 1, หัว: 1, เลขรถ: 1 } }
      )
      .toArray()

    // หนึ่งแถวต่อ คนขับ + ทะเบียนหัว — อัปโหลดซ้ำหรือกดบันทึกสองครั้งก็ไม่เกิดแถวซ้ำ
    const now = new Date()
    const matchedNames = new Set<string>()
    const pairs = new Map<string, { driver: string; plateh: any; truckno: any }>()
    for (const doc of tickets) {
      const name = doc["พจส1"] as string
      matchedNames.add(name)
      const plateh = doc["หัว"] ?? null
      const key = JSON.stringify([name, plateh])
      if (!pairs.has(key)) {
        pairs.set(key, { driver: name, plateh, truckno: doc["เลขรถ"] ?? null })
      }
    }

    let inserted = 0
    if (pairs.size > 0) {
      const result = await colPost.bulkWrite(
        [...pairs.values()].map((p) => ({
          updateOne: {
            filter: { driver: p.driver, plateh: p.plateh, month: m, year: y },
            update: {
              $set: { truckno: p.truckno, updated_at: now },
              $setOnInsert: { created_at: now },
            },
            upsert: true,
          },
        }))
      )
      inserted = result.upsertedCount
    }

    return NextResponse.json({
      success: true,
      inserted,
      notFound: names.filter((n) => !matchedNames.has(n)),
    })
  } catch (error) {
    console.error("❌ POST drivers_risk error:", error)
    return NextResponse.json(
      { error: "Failed to create drivers_risk" },
      { status: 500 }
    )
  }
}

/* ============================================================================
   PUT – update a drivers_risk row
   PUT /api/drivers
============================================================================ */
export async function PUT(request: Request) {
  const user = await requireUser()
  if (!("email" in user)) return user
  try {
    const body = await request.json()
    const { _id, driver, plateh, truckno, month, year } = body

    if (!_id) {
      return NextResponse.json(
        { error: "_id is required" },
        { status: 400 }
      )
    }

    const update: any = {
      updated_at: new Date(),
    }

    if (driver !== undefined) update.driver = driver
    if (plateh !== undefined) update.plateh = plateh
    if (truckno !== undefined) update.truckno = truckno
    if (month !== undefined) update.month = Number(month)
    if (year !== undefined) update.year = Number(year)

    const clientMongo = await clientPromise
    const db = clientMongo.db("atms")
    const col = db.collection("drivers_risk")

    const result = await col.updateOne(
      { _id: new ObjectId(_id) },
      { $set: update }
    )

    if (result.matchedCount === 0) {
      return NextResponse.json({ error: "not found" }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("❌ PUT drivers_risk error:", error)
    return NextResponse.json(
      { error: "Failed to update drivers_risk" },
      { status: 500 }
    )
  }
}

/* ============================================================================
   DELETE – delete a drivers_risk row by id
   DELETE /api/drivers?id=xxxx
============================================================================ */
export async function DELETE(request: Request) {
  const user = await requireUser()
  if (!("email" in user)) return user
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get("id")

    if (!id) {
      return NextResponse.json(
        { error: "id is required" },
        { status: 400 }
      )
    }

    const clientMongo = await clientPromise
    const db = clientMongo.db("atms")
    const col = db.collection("drivers_risk")

    const result = await col.deleteOne({ _id: new ObjectId(id) })

    if (result.deletedCount === 0) {
      return NextResponse.json({ error: "not found" }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("❌ DELETE drivers_risk error:", error)
    return NextResponse.json(
      { error: "Failed to delete drivers_risk" },
      { status: 500 }
    )
  }
}
