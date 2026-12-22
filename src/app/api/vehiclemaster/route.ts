import clientPromise from "@/lib/mongodb"
import { NextResponse } from "next/server"
import { escapeRegex } from "@/lib/query-text"

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)

    // ================================
    // 🎯 PARAMS
    // ================================
    const plate = searchParams.get("plate")
    const branch = searchParams.get("branch")
    const type = searchParams.get("type")
    const project = searchParams.get("project")
    const keyword = searchParams.get("keyword")

    // ================================
    // 🧠 CONNECT
    // ================================
    const mongo = await clientPromise
    const db = mongo.db("atms")
    const collection = db.collection("vehiclemaster")

    // ================================
    // 🧠 BUILD FILTER
    // ================================
    const filter: any = {}

    if (plate) {
      filter["ทะเบียน"] = { $regex: escapeRegex(plate), $options: "i" }
    }

    if (branch) {
      filter["สาขา"] = branch
    }

    if (type) {
      filter["ประเภทยานพาหนะ"] = type
    }

    if (project) {
      filter["โปรเจค"] = { $regex: escapeRegex(project), $options: "i" }
    }

    if (keyword) {
      filter["$or"] = [
        { "ทะเบียน": { $regex: escapeRegex(keyword), $options: "i" } },
        { "ยี่ห้อ": { $regex: escapeRegex(keyword), $options: "i" } },
        { "ประเภทยานพาหนะ": { $regex: escapeRegex(keyword), $options: "i" } },
        { "โปรเจค": { $regex: escapeRegex(keyword), $options: "i" } }
      ]
    }

    // ================================
    // 🚀 QUERY (ALL DATA)
    // ================================
    const docs = await collection.find(filter, {
      projection: {
        _id: 0,
        ทะเบียน: 1,
        เลขรถ: 1,
        สาขา: 1,
        ยี่ห้อ: 1,
        ประเภทยานพาหนะ: 1,
        โปรเจค: 1,
        แพล้นท์: 1,
        ปี: 1,
        น้ำหนัก: 1,
        เป็นหาง: 1,
        มีปัมป์: 1
      }
    }).toArray()

    // ================================
    // 🧠 CLEAN DATA
    // ================================
    const clean = (val: any) =>
      val === "nan" || val === "-" ? null : val

    const data = docs.map((d: any) => ({
      plate: d["ทะเบียน"],
      truck_no: clean(d["เลขรถ"]),
      branch: clean(d["สาขา"]),
      brand: clean(d["ยี่ห้อ"]),
      type: clean(d["ประเภทยานพาหนะ"]),
      project: clean(d["โปรเจค"]),
      plant: clean(d["แพล้นท์"]),
      year: Number(clean(d["ปี"])) || 0,
      weight: Number(clean(d["น้ำหนัก"])) || 0,
      is_trailer: d["เป็นหาง"] === "1",
      has_pump: d["มีปัมป์"] === "1"
    }))

    return NextResponse.json(data)

  } catch (error) {
    console.error("❌ vehiclemaster error:", error)
    return NextResponse.json(
      { error: "Server error" },
      { status: 500 }
    )
  }
}