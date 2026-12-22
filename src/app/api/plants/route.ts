import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { ObjectId } from "mongodb"
import { requireUser } from "@/lib/api-guard"

const bad = (error: string) => NextResponse.json({ error }, { status: 400 })

// ข้อความว่างหรือไม่ใช่ string → null
const cleanText = (v: unknown) =>
  typeof v === "string" && v.trim() !== "" ? v.trim() : null

// พิกัดต้องเป็นตัวเลขและอยู่ในไทย ไม่งั้น besttech-live ตัดแพลนท์ทิ้งเป็น NaN
const cleanLatLng = (lat: unknown, lng: unknown) => {
  if (lat == null || lng == null || lat === "" || lng === "") return null
  const la = Number(lat)
  const lo = Number(lng)
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return null
  if (la < 5 || la > 21 || lo < 97 || lo > 106) return null
  return { Latitude: la, Longitude: lo }
}

/* ============================================================================
   GET – list plants (optional filter by client)
   GET /api/plants
   GET /api/plants?client=Acon
============================================================================ */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const clientName = searchParams.get("client")

    const client = await clientPromise
    const db = client.db("atms")
    const col = db.collection("plants")

    const query: any = {}
    if (clientName) query.client = clientName

    const data = await col.find(query).sort({ plant_code: 1 }).toArray()

    return NextResponse.json(data)
  } catch (error) {
    console.error("❌ GET plants error:", error)
    return NextResponse.json(
      { error: "Failed to fetch plants" },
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
    const client = cleanText(body?.client)
    const plant_code = cleanText(body?.plant_code)

    if (!client || !plant_code || body?.Latitude == null || body?.Longitude == null) {
      return NextResponse.json(
        { error: "client, plant_code, Latitude, Longitude are required" },
        { status: 400 }
      )
    }

    const coords = cleanLatLng(body.Latitude, body.Longitude)
    if (!coords) return bad("Latitude must be 5-21 and Longitude 97-106")
    const { Latitude, Longitude } = coords

    const latlng = `${Latitude}, ${Longitude}`

    const clientMongo = await clientPromise
    const db = clientMongo.db("atms")
    const col = db.collection("plants")

    if (await col.findOne({ client, plant_code })) {
      return NextResponse.json(
        { error: "plant already exists" },
        { status: 409 }
      )
    }

    const result = await col.insertOne({
      client,
      plant_code,
      Latitude,
      Longitude,
      latlng,
      created_at: new Date(),
      updated_at: new Date(),
    })

    return NextResponse.json({
      success: true,
      insertedId: result.insertedId,
    })
  } catch (error) {
    console.error("❌ POST plant error:", error)
    return NextResponse.json(
      { error: "Failed to create plant" },
      { status: 500 }
    )
  }
}

/* ============================================================================
   PUT – update plant
   PUT /api/plants
============================================================================ */
export async function PUT(request: Request) {
  const user = await requireUser()
  if (!("email" in user)) return user
  try {
    const body = await request.json()
    const { _id, client, plant_code, Latitude, Longitude } = body

    if (!_id) {
      return NextResponse.json(
        { error: "_id is required" },
        { status: 400 }
      )
    }
    if (typeof _id !== "string" || !ObjectId.isValid(_id)) return bad("invalid id")

    const update: any = {
      updated_at: new Date(),
    }

    if (client !== undefined) {
      const v = cleanText(client)
      if (!v) return bad("client must be a non-empty string")
      update.client = v
    }
    if (plant_code !== undefined) {
      const v = cleanText(plant_code)
      if (!v) return bad("plant_code must be a non-empty string")
      update.plant_code = v
    }

    // ต้องส่งพิกัดมาคู่กัน ไม่งั้น latlng ค้างค่าเก่า
    if ((Latitude !== undefined) !== (Longitude !== undefined)) {
      return bad("Latitude and Longitude must be sent together")
    }
    if (Latitude !== undefined) {
      const coords = cleanLatLng(Latitude, Longitude)
      if (!coords) return bad("Latitude must be 5-21 and Longitude 97-106")
      update.Latitude = coords.Latitude
      update.Longitude = coords.Longitude
      update.latlng = `${coords.Latitude}, ${coords.Longitude}`
    }

    const clientMongo = await clientPromise
    const db = clientMongo.db("atms")
    const col = db.collection("plants")

    const result = await col.updateOne(
      { _id: new ObjectId(_id) },
      { $set: update }
    )
    if (result.matchedCount === 0) {
      return NextResponse.json({ error: "plant not found" }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("❌ PUT plant error:", error)
    return NextResponse.json(
      { error: "Failed to update plant" },
      { status: 500 }
    )
  }
}

/* ============================================================================
   DELETE – delete plant by id
   DELETE /api/plants?id=xxxx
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
    if (!ObjectId.isValid(id)) return bad("invalid id")

    const clientMongo = await clientPromise
    const db = clientMongo.db("atms")
    const col = db.collection("plants")

    const result = await col.deleteOne({ _id: new ObjectId(id) })
    if (result.deletedCount === 0) {
      return NextResponse.json({ error: "plant not found" }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("❌ DELETE plant error:", error)
    return NextResponse.json(
      { error: "Failed to delete plant" },
      { status: 500 }
    )
  }
}
