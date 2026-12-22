/** อ่าน JSON จาก /api อย่างปลอดภัย: ถ้า API ตอบ error หรือไม่ใช่รายการ จะโยน Error ข้อความไทย
 *  แทนที่จะปล่อย {error} เข้าไปในหน้าแล้ว .map / .filter พังทั้งหน้า */

const THAI = /[\u0E00-\u0E7F]/

export function apiErrorText(body: unknown, status: number): string {
  if (body && typeof body === "object") {
    const b = body as { error?: unknown; message?: unknown }
    // แสดงคำจาก server เฉพาะที่เป็นภาษาไทย ข้อความอังกฤษอย่าง "Failed to fetch ..." พนักงานอ่านไม่รู้เรื่อง
    if (typeof b.error === "string" && THAI.test(b.error)) return `โหลดข้อมูลไม่สำเร็จ: ${b.error}`
    if (typeof b.message === "string" && THAI.test(b.message)) return `โหลดข้อมูลไม่สำเร็จ: ${b.message}`
  }
  return `โหลดข้อมูลไม่สำเร็จ (${status}) ลองรีเฟรชอีกครั้ง`
}

export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  const body: unknown = await res.json().catch(() => null)
  if (!res.ok) throw new Error(apiErrorText(body, res.status))
  if (body === null) throw new Error(`โหลดข้อมูลไม่สำเร็จ (${res.status}) ข้อมูลที่ได้อ่านไม่ออก`)
  return body as T
}

export async function fetchList<T>(url: string, init?: RequestInit): Promise<T[]> {
  const body = await fetchJson<unknown>(url, init)
  if (!Array.isArray(body)) throw new Error("โหลดข้อมูลไม่สำเร็จ: ข้อมูลที่ได้ไม่ใช่รายการ")
  return body as T[]
}

/** ใช้กับ .catch ของ fetch: คืนข้อความ error เว้นแต่ request ถูกยกเลิกเอง (เปลี่ยนตัวกรองเร็ว ๆ) */
export function errorText(err: unknown): string | null {
  if (err instanceof DOMException && err.name === "AbortError") return null
  if (err instanceof Error && err.name === "AbortError") return null
  return err instanceof Error ? err.message : String(err)
}
