import { getServerSession } from "next-auth"
import { NextResponse } from "next/server"
import { authOptions } from "@/lib/auth"

/**
 * Route ที่เขียนข้อมูล: ต้องล็อกอินด้วยบัญชีบริษัทก่อน — คืนอีเมลผู้ใช้ หรือ 401 ให้ส่งกลับทันที
 * (บน backend ตัวนี้ถาม /api/auth/session ของแอปบน Vercel ผ่าน next-bridge)
 * message = ข้อความตอน 401 — route อ่านอย่างเดียวใช้ค่าเริ่มต้น route เขียนส่งข้อความของตัวเองได้
 */
export async function requireUser(message = "กรุณาเข้าสู่ระบบก่อน"): Promise<{ email: string } | NextResponse> {
  let email: string | null | undefined
  try {
    email = (await getServerSession(authOptions))?.user?.email
  } catch (e) {
    console.error("[auth] session lookup failed", e)
    return NextResponse.json({ error: "ตรวจสอบการเข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 503 })
  }
  if (!email) return NextResponse.json({ error: message }, { status: 401 })
  return { email }
}
