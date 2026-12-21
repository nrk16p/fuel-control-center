// ตัวช่วยสร้าง query Mongo จากค่าที่ผู้ใช้พิมพ์/เลือก — ไม่พึ่งโมดูลอื่น ใช้ได้ใต้ `node --test`

const TH_OFFSET_MS = 7 * 3_600_000 // เวลาไทย UTC+7 (เหมือน thai-time.ts — ไม่ import เพื่อให้ node --test รันได้ตรง)

/** คำค้นที่ผู้ใช้พิมพ์ → ใช้ใน $regex ได้ตรงตัว (ทะเบียนมี "(" หรือ "+" ไม่ทำให้ query พัง) */
export const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** ช่วงเดือนตามเวลาไทย: [00:00 วันที่ 1, 00:00 วันที่ 1 เดือนถัดไป) เป็นเวลา UTC ที่เก็บใน Mongo */
export function bkkMonthRange(year: number, month: number): { $gte: Date; $lt: Date } {
  return {
    $gte: new Date(Date.UTC(year, month - 1, 1) - TH_OFFSET_MS),
    $lt: new Date(Date.UTC(year, month, 1) - TH_OFFSET_MS),
  }
}

/** ช่วงปีตามเวลาไทย: [1 ม.ค. 00:00, 1 ม.ค. ปีถัดไป 00:00) */
export function bkkYearRange(year: number): { $gte: Date; $lt: Date } {
  return {
    $gte: new Date(Date.UTC(year, 0, 1) - TH_OFFSET_MS),
    $lt: new Date(Date.UTC(year + 1, 0, 1) - TH_OFFSET_MS),
  }
}
