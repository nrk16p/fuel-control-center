"use client"

import React, { useEffect } from "react"
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Overspeed, SortKey } from "./types"
import { providerByKey } from "@/lib/gps-provider"

/* ================= Types ================= */

interface ThProps {
  children: React.ReactNode
  onClick?: () => void
  center?: boolean
  active?: boolean
  dir?: "asc" | "desc"
}

interface TdProps {
  children: React.ReactNode
  center?: boolean
  nowrap?: boolean
}

interface Props {
  data: Overspeed[]
  sortKey: SortKey
  sortDir: "asc" | "desc"
  onSort: (k: SortKey) => void
  page: number
  pageSize: number
  total: number
  totalPages: number
  onPageChange: (p: number) => void
  onPageSizeChange: (n: number) => void
}

/* ================= Component ================= */

export function OverspeedTable({
  data,
  sortKey,
  sortDir,
  onSort,
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
  onPageSizeChange,
}: Props) {

  const formatDate = (d: string | null | undefined) => {
    if (!d) return "-"
    const dt = new Date(d)
    if (isNaN(dt.getTime())) return "-"
    // ค่าที่เก็บเป็นเวลาไทยในช่อง UTC — อ่านด้วย getUTC* ไม่ขึ้นกับ TZ ของเครื่อง
    const day = dt.getUTCDate().toString().padStart(2, "0")
    const month = (dt.getUTCMonth() + 1).toString()
    const year = dt.getUTCFullYear() + 543
    const hours = dt.getUTCHours().toString().padStart(2, "0")
    const minutes = dt.getUTCMinutes().toString().padStart(2, "0")

    return `${day}/${month}/${year}, ${hours}:${minutes}`
  }

  const formatNumber = (n: number | null | undefined, decimals = 2) => {
    if (n == null || isNaN(n)) return "-"
    return n.toFixed(decimals)
  }

  const formatString = (s: string | null | undefined) => {
    if (!s) return "-"
    return s
  }

  return (
    <div className="bg-white rounded-xl border overflow-hidden">
      <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead className="bg-gray-100">
          <tr>
            <Th onClick={() => onSort("vehicle")} active={sortKey === "vehicle"} dir={sortDir}>ทะเบียน</Th>
            <Th>GPS</Th>
            <Th onClick={() => onSort("start_datetime")} active={sortKey === "start_datetime"} dir={sortDir}>วันที่เริ่ม</Th>
            <Th onClick={() => onSort("end_datetime")} active={sortKey === "end_datetime"} dir={sortDir}>วันที่สิ้นสุด</Th>

            <Th onClick={() => onSort("duration_minutes")} active={sortKey === "duration_minutes"} dir={sortDir}>ระยะเวลา (นาที)</Th>
            <Th onClick={() => onSort("sum_distance_km")} active={sortKey === "sum_distance_km"} dir={sortDir}>ระยะทางรวม (กม.)</Th>

            <Th onClick={() => onSort("avg_speed")} active={sortKey === "avg_speed"} dir={sortDir}>ความเร็วเฉลี่ย</Th>
            <Th onClick={() => onSort("max_speed")} active={sortKey === "max_speed"} dir={sortDir}>ความเร็วสูงสุด</Th>

            <Th onClick={() => onSort("w_speed")} active={sortKey === "w_speed"} dir={sortDir}>ความเร็วที่ตรวจจับ</Th>

            <Th onClick={() => onSort("speed_group")} active={sortKey === "speed_group"} dir={sortDir}>กลุ่มความเร็ว</Th>
          </tr>
        </thead>

        <tbody>
          {data.length === 0 && (
            <tr>
              <td colSpan={10} className="p-6 text-center text-gray-500">
                ไม่พบช่วงขับเร็วในช่วงที่เลือก
              </td>
            </tr>
          )}
          {data.map((r) => {

            return (
              <tr key={r._id} className="border-t hover:bg-gray-50">

                {/* Plate */}
                <Td>{formatString(r.vehicle)}</Td>
                <Td><GpsChip source={r.source} /></Td>

                {/* Date */}
                <Td nowrap>{formatDate(r.start_datetime)}</Td>
                <Td nowrap>{formatDate(r.end_datetime)}</Td>

                {/* Duration */}
                <Td>{formatNumber(r.duration_minutes)}</Td>

                {/* sum_distance */}
                <Td>{formatNumber(r.sum_distance_km)}</Td>

                {/* Speed All */}
                <Td>{formatNumber(r.avg_speed)}</Td>
                <Td>{formatNumber(r.max_speed)}</Td>
                <Td>{formatNumber(r.w_speed)}</Td>
                <Td>{formatString(r.speed_group)}</Td>   

              </tr>
            )
          })}
        </tbody>
      </table>
      </div>

      {/* Pagination */}
      <div className="flex justify-between items-center p-4 border-t bg-gray-50 text-sm">
        <span>
          {total === 0
            ? "แสดง 0 จาก 0"
            : `แสดง ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} จาก ${total}`}
        </span>

        <div className="flex items-center gap-2">
          <select
            value={pageSize}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
              onPageSizeChange(Number(e.target.value))
            }
            className="border rounded px-2 py-1"
          >
            {[10, 25, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>

          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => onPageChange(1)}>⏮</Button>
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => onPageChange(page - 1)}>◀</Button>
          <span>{page} / {totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>▶</Button>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => onPageChange(totalPages)}>⏭</Button>
        </div>
      </div>
    </div>
  )
}

/* ================= Helpers ================= */

function GpsChip({ source }: { source?: string }) {
  const p = providerByKey(source === "besttech" ? "besttech" : "terminus")
  if (!p) return <span className="text-gray-300">-</span>
  return (
    <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${p.solid}`}>
      {p.label}
    </span>
  )
}

function Th({ children, onClick, center, active, dir }: ThProps) {
  const align = center ? "text-center" : "text-left"
  if (!onClick) {
    return <th className={`p-3 select-none ${align}`}>{children}</th>
  }
  const Icon = active ? (dir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown
  return (
    <th
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
      className={`p-3 select-none ${align}`}
    >
      <button
        type="button"
        onClick={onClick}
        className="flex items-center gap-1 cursor-pointer whitespace-nowrap"
      >
        {children}
        <Icon size={14} className={active ? "text-gray-700" : "text-gray-400"} />
      </button>
    </th>
  )
}

function Td({ children, center, nowrap }: TdProps) {
  return (
    <td className={`p-3 ${center ? "text-center" : ""} ${nowrap ? "whitespace-nowrap" : ""}`}>
      {children}
    </td>
  )
}
