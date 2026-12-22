import { NextResponse } from "next/server";
import pool from "@/lib/mysql";
export async function GET(req: Request) {
  try {

    const { searchParams } = new URL(req.url);

    const year = searchParams.get("year");
    const month = searchParams.get("month");

    let query = `
      SELECT 
        TicketNo,
        TruckNo,
        TruckPlateNo,
        TruckPlateNo_clean,
        PlantName,
        DATE_FORMAT(SiteMoveInAt, '%Y-%m-%dT%H:%i:%s') AS SiteMoveInAt,
        DATE_FORMAT(SiteMoveOutAt, '%Y-%m-%dT%H:%i:%s') AS SiteMoveOutAt,
        minutes_diff,
        tier,
        truck_type,
        compensate,
        DATE_FORMAT(TicketCreateAt, '%Y-%m-%dT%H:%i:%s') AS TicketCreateAt,
        DATE_FORMAT(date_ticket, '%Y-%m-%d') AS date_ticket,
        is_complete_trip
      FROM mixer_compensation_v2
      WHERE 1=1
    `;

    const params: any[] = [];

    const y = year ? Number(year) : null;
    const m = month ? Number(month) : null;

    if (y !== null && (!Number.isInteger(y) || y < 2000 || y > 2100)) {
      return NextResponse.json(
        { error: "year ต้องเป็นปี ค.ศ. 2000–2100" },
        { status: 400 }
      );
    }

    if (m !== null && (!Number.isInteger(m) || m < 1 || m > 12)) {
      return NextResponse.json(
        { error: "month ต้องเป็นเลข 1–12" },
        { status: 400 }
      );
    }

    const pad = (n: number) => String(n).padStart(2, "0");

    if (y !== null && m !== null) {
      // ใช้ช่วงวันที่แทน YEAR()/MONTH() เพื่อให้ใช้ index ได้
      const nextY = m === 12 ? y + 1 : y;
      const nextM = m === 12 ? 1 : m + 1;
      query += " AND date_ticket >= ? AND date_ticket < ?";
      params.push(`${y}-${pad(m)}-01`, `${nextY}-${pad(nextM)}-01`);
    } else if (y !== null) {
      query += " AND date_ticket >= ? AND date_ticket < ?";
      params.push(`${y}-01-01`, `${y + 1}-01-01`);
    } else if (m !== null) {
      query += " AND MONTH(date_ticket) = ?";
      params.push(m);
    }

    query += " ORDER BY date_ticket DESC";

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