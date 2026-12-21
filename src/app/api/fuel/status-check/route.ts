import { NextResponse } from "next/server"
import { fixturesOn } from "@/lib/fuel-db"
import type { StatusCheck } from "@/lib/fuel-status"
import fixture from "@/lib/__fixtures__/fuel-status-sample.json"

// ของจริงอยู่ที่ mena-backend-services (services/fuel/status-check) — บน Vercel ตั้ง BACKEND_API_URL แล้ว rewrite ใน
// next.config ส่ง /api/fuel/status-check ไปที่นั่นก่อนถึงไฟล์นี้ ไฟล์นี้มีไว้ตอน dev (FUEL_FIXTURES=1) เท่านั้น
// และไม่ถูกคัดลอกเข้า BE (packages/next-bridge/scripts/apps.mjs exclude)
export async function GET(request: Request) {
  if (fixturesOn()) {
    const date = new URL(request.url).searchParams.get("date") || fixture.date
    return NextResponse.json({ ...(fixture as StatusCheck), date })
  }
  return NextResponse.json({ error: "หน้านี้อ่านจาก mena-backend-services: ตั้ง BACKEND_API_URL ก่อน" }, { status: 503 })
}
