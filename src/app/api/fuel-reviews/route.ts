import { NextResponse } from "next/server"
import { NOTE_MAX, withLegacyDecision } from "@/lib/fuel-decision"
import clientPromise from "@/lib/mongodb"
import { requireUser } from "@/lib/api-guard"

type Decision =
  | "reviewed_ok"
  | "reviewed_suspicious"
  | "false_positive"
  | "need_follow_up"

const DECISIONS: readonly Decision[] = ["reviewed_ok", "reviewed_suspicious", "false_positive", "need_follow_up"]

// ช่องแสดงผล (วันที่/เวลา) — รับเฉพาะสตริงสั้น ๆ
const shortStr = (v: unknown) => (typeof v === "string" && v.length <= 20 ? v : undefined)

/* ============================================================
   GET: Fetch reviews (DB-first on timestamp)
============================================================ */
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams
    const plate = params.get("plate")?.trim() || ""
    const startTs = Number(params.get("startTs") || 0)
    const endTs = Number(params.get("endTs") || 0)

    const client = await clientPromise
    const db = client.db("analytics")

    const q: Record<string, unknown> = {}
    if (plate) q.plate = plate

    // 🔎 Filter by DB timestamps only (Accuracy)
    if (startTs && endTs) {
      q.start_ts = { $lte: endTs }
      q.end_ts = { $gte: startTs }
    }

    const rows = await db
      .collection("fuel_drop_reviews")
      .find(q)
      .sort({ created_at: -1 })
      .limit(500)
      .toArray()

    return NextResponse.json(rows.map(withLegacyDecision))
  } catch (err) {
    console.error("FUEL REVIEWS GET ERROR:", err)
    return NextResponse.json(
      { error: "Failed to fetch reviews" },
      { status: 500 }
    )
  }
}

/* ============================================================
   POST: Create review (DB-first on timestamp + business values)
============================================================ */
export async function POST(request: Request) {
  const user = await requireUser()
  if (!("email" in user)) return user
  try {
    const body = await request.json()
    const bad = (error: string) => NextResponse.json({ error }, { status: 400 })

    if (typeof body?.plate !== "string") return bad("plate must be a string")
    const plate: string = body.plate.trim()

    // 🔴 Source of Truth: timestamps from FE
    const startTs: number = Number(body.start_ts)
    const endTs: number = Number(body.end_ts)

    // (optional) keep for display only
    const startDate = shortStr(body.startDate)
    const startTime = shortStr(body.startTime)
    const endDate = shortStr(body.endDate)
    const endTime = shortStr(body.endTime)

    const fuelStart = Number(body.fuelStart)
    const fuelEnd = Number(body.fuelEnd)
    const fuelDiff = Number(body.fuelDiff)
    const durationMin = Number(body.durationMin ?? 0)

    const decision: Decision = body.decision ?? "reviewed_ok"
    if (!DECISIONS.includes(decision)) return bad("invalid decision")

    if (body.note != null && typeof body.note !== "string") return bad("note must be a string")
    const note: string = (body.note ?? "").trim()
    if (note.length > NOTE_MAX) return bad(`note too long (max ${NOTE_MAX})`)
    // ผู้บันทึก = บัญชีที่ล็อกอิน (เดิมหน้าเว็บส่ง "fuel team" ตายตัว)
    const reviewer: string = user.email

    const revisionOf = body.revisionOf ?? null
    if (revisionOf !== null && !(typeof revisionOf === "string" && /^[0-9a-f]{24}$/.test(revisionOf))) {
      return bad("invalid revisionOf")
    }

    // 🔒 Enforce business fields for Accuracy
    if (
      !plate ||
      !Number.isFinite(startTs) ||
      !Number.isFinite(endTs) ||
      !startTs ||
      !endTs ||
      !Number.isFinite(fuelStart) ||
      !Number.isFinite(fuelEnd) ||
      !Number.isFinite(fuelDiff) ||
      !Number.isFinite(durationMin)
    ) {
      return NextResponse.json(
        { error: "Missing required business fields (timestamps, fuelStart, fuelEnd, fuelDiff)" },
        { status: 400 }
      )
    }

    const safeStartTs = Math.min(startTs, endTs)
    const safeEndTs = Math.max(startTs, endTs)

    const client = await clientPromise
    const db = client.db("analytics")

    const doc = {
      plate,

      // Display only (not for logic)
      start_date: startDate,
      start_time: startTime,
      end_date: endDate,
      end_time: endTime,

      // 🔴 Business truth
      start_ts: safeStartTs,
      end_ts: safeEndTs,

      fuel_start: fuelStart,
      fuel_end: fuelEnd,
      fuel_diff: fuelDiff,
      duration_min: durationMin,

      decision,
      note,
      reviewer,

      revision_of: revisionOf,
      created_at: new Date(),
    }

    const result = await db.collection("fuel_drop_reviews").insertOne(doc)
    return NextResponse.json({ ok: true, insertedId: result.insertedId })
  } catch (err) {
    console.error("FUEL REVIEWS POST ERROR:", err)
    return NextResponse.json(
      { error: "Failed to create review" },
      { status: 500 }
    )
  }
}
