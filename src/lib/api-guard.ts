import { getServerSession } from "next-auth"
import { NextResponse } from "next/server"
import { authOptions } from "@/lib/auth"

/**
 * Route ที่เขียนข้อมูล: ต้องล็อกอินด้วยบัญชีบริษัทก่อน — คืนอีเมลผู้ใช้ หรือ 401 ให้ส่งกลับทันที
 * (บน backend ตัวนี้ถาม /api/auth/session ของแอปบน Vercel ผ่าน next-bridge)
 */
export async function requireUser(): Promise<{ email: string } | NextResponse> {
  const email = (await getServerSession(authOptions))?.user?.email
  if (!email) return NextResponse.json({ error: "ต้องเข้าสู่ระบบก่อนบันทึก" }, { status: 401 })
  return { email }
}
