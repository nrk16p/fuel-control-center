import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { getToken } from "next-auth/jwt"

const ALLOWED_DOMAIN = "@menatransport.co.th"

// กันเฉพาะหน้าเว็บ — /api/* ยังเปิดเหมือนเดิม (มีระบบอื่นเรียกตรง)
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl

  if (pathname === "/login") return NextResponse.next()

  // ถอด JWT จริง ไม่ใช่แค่ดูว่ามี cookie — cookie เก่า/เปลี่ยน secret แล้วจะถูกส่งไปล็อกอินใหม่
  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET })
  const email = typeof token?.email === "string" ? token.email.toLowerCase() : ""

  if (!email.endsWith(ALLOWED_DOMAIN)) {
    const loginUrl = new URL("/login", request.url)
    loginUrl.searchParams.set("callbackUrl", pathname + search)
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    "/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|ico|webp|woff2?|ttf|otf|eot|json|geojson)$).*)",
  ],
}
