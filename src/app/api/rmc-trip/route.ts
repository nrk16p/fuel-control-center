import { NextResponse } from "next/server";
import pool from "@/lib/mysql";
import { thaiDateKey, addDays } from "@/lib/thai-time";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);

    const days = Number(searchParams.get("daysAgo") || "1"); // default = 1 วันก่อน
    if (!Number.isInteger(days) || days < 0 || days > 365) {
      return NextResponse.json(
        { error: "daysAgo ต้องเป็นเลขจำนวนเต็ม 0–365" },
        { status: 400 }
      );
    }

    // นับวันตามเวลาไทย ไม่พึ่ง time zone ของ MySQL session
    const key = addDays(thaiDateKey(Date.now()), -days);
    const next = addDays(key, 1);

    let query = `
      SELECT 
        *
      FROM rmcconcretetrip
      WHERE TicketCreateAt >= ? AND TicketCreateAt < ?
    `;

    const params: any[] = [`${key} 00:00:00`, `${next} 00:00:00`];

    const [rows] = await pool.query(query, params);

    return NextResponse.json(rows);

  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { error: "Database error" },
      { status: 500 }
    );
  }
}