import { redirect } from "next/navigation"

// หน้านี้เคยดึง /api/raw-engineon?date=01/12/2025 ซึ่ง API ไม่รับ (รับแค่ id) จึงขึ้น error ทุกครั้ง
// และไม่มีเมนูลิงก์มา — แผนที่ของแต่ละวันอยู่ในหน้ารายละเอียด /engineon/[id] แล้ว
export default function EngineonMapPage() {
  redirect("/engineon")
}
