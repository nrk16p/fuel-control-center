"use client"

import React from "react"
import { ArrowUpDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { EngineTripSummary, SortKey } from "./types"
import {
  dayKey, engineSource, lastSeenBefore, rowProvider, thaiDate, type ProviderPayload,
} from "@/lib/gps-provider"

/* ================= Types ================= */

interface ThProps {
  children: React.ReactNode
  onClick?: () => void
  center?: boolean
}

interface TdProps {
  children: React.ReactNode
  center?: boolean
}

interface Props {
  data: EngineTripSummary[]
  gps: ProviderPayload | null
  gpsLoading: boolean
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

export function EngineOnTable({
  data,
  gps,
  gpsLoading,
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
  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString("th-TH")

  return (
    <div className="bg-white rounded-xl border overflow-hidden">
      <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead className="bg-gray-100">
          <tr>
            <Th onClick={() => onSort("Supervisor")}>Driver</Th>
            <Th onClick={() => onSort("TruckPlateNo")}>ทะเบียน</Th>
            <Th>GPS</Th>
            <Th onClick={() => onSort("Date")}>วันที่</Th>

            <Th>Engine-On (Not Plant)</Th>
            <Th>Lite (Not Plant)</Th>

            <Th onClick={() => onSort("TotalMinutes")}>Engine-On</Th>

            <Th>สำรองเวลาโหลด</Th>
            <Th>ส่วนต่าง</Th>

            <Th onClick={() => onSort("#trip")}>Trip</Th>

            <Th onClick={() => onSort("จำนวนลิตร")}>Lite</Th>

            <Th>Version</Th>
            <Th center>Map</Th>
          </tr>
        </thead>

        <tbody>
          {data.length === 0 && (
            <tr>
              <td colSpan={13} className="p-8 text-center text-gray-500">
                ไม่มีข้อมูลตามตัวกรองนี้ ลองเปลี่ยนเดือนหรือกดล้างตัวกรอง
              </td>
            </tr>
          )}
          {data.map((r) => {
            const diffMin = r["ส่วนต่าง"] ?? 0
            const diffStr = r["ส่วนต่าง_hhmm"]
            const reserve = r["สำรองเวลาโหลด"]

            const plantLiter = r["จำนวนลิตร"]
            const notPlantStr = r.not_plant_hhmm
            const notPlantLiter = r.not_plant_liter

            return (
              <tr key={r._id} className="border-t hover:bg-gray-50">
                {/* Driver — ถ้าไม่มีชื่อ hover เพื่อดูสาเหตุ (driver_source) */}
                <Td>
                  {r.Supervisor || (
                    <span
                      className="text-gray-400 cursor-help"
                      title={r.driver_source || "ไม่มีตั๋วงานของคัน/วันนี้"}
                    >
                      -
                    </span>
                  )}
                </Td>

                {/* Plate */}
                <Td>{r.TruckPlateNo}</Td>

                {/* GPS provider(s) that sent data this day; solid = source of the engine-on minutes */}
                <Td>
                  <GpsCell row={r} gps={gps} loading={gpsLoading} />
                </Td>

                {/* Date */}
                <Td>{formatDate(r.Date)}</Td>

                {/* Engine-On (Not Plant) */}
                <Td>
                  {notPlantStr ? (
                    <span className="text-purple-600 font-medium">
                      {notPlantStr}
                    </span>
                  ) : (
                    <span className="text-gray-400">-</span>
                  )}
                </Td>

                {/* Lite (Not Plant) */}
                <Td>
                  {notPlantLiter != null ? (
                    <span
                      className={`font-semibold ${
                        notPlantLiter > 2
                          ? "text-red-600"
                          : "text-purple-600"
                      }`}
                    >
                      {notPlantLiter.toFixed(2)} L
                      {notPlantLiter > 2 && " ⚠️"}
                    </span>
                  ) : (
                    <span className="text-gray-400">N/A</span>
                  )}
                </Td>

                {/* Engine-On (Plant) */}
                <Td>{r.Duration_str ?? "-"}</Td>

                {/* สำรองเวลาโหลด */}
                <Td>
                  {reserve != null ? (
                    <span className="text-blue-600 font-medium">
                      {reserve.toFixed(0)} นาที
                    </span>
                  ) : (
                    <span className="text-gray-400">-</span>
                  )}
                </Td>

                {/* ส่วนต่าง */}
                <Td>
                  {diffStr ? (
                    <span
                      className={`font-semibold ${
                        diffMin > 0
                          ? "text-red-600"
                          : "text-gray-500"
                      }`}
                    >
                      {diffStr}
                      {diffMin > 0 && " ⚠️"}
                    </span>
                  ) : (
                    <span className="text-gray-400">-</span>
                  )}
                </Td>

                {/* Trip */}
                <Td>{r["#trip"] ?? "-"}</Td>

                {/* Lite (Plant) */}
                <Td>
                  {plantLiter != null ? (
                    <span
                      className={`font-semibold ${
                        plantLiter > 2
                          ? "text-red-600"
                          : "text-yellow-600"
                      }`}
                    >
                      {plantLiter.toFixed(2)} L
                      {plantLiter > 2 && " 🔥"}
                    </span>
                  ) : (
                    <span className="text-gray-400">N/A</span>
                  )}
                </Td>

                {/* Version */}
                <Td>{r.version_type}</Td>

                {/* Map */}
                <Td center>
                  <a
                    href={`/engineon/${r._id}`}
                    className="inline-flex w-9 h-9 items-center justify-center rounded-full bg-blue-50 hover:bg-blue-100"
                    title="View map"
                  >
                    🗺️
                  </a>
                </Td>
              </tr>
            )
          })}
        </tbody>
      </table>
      </div>

      {/* Pagination */}
      <div className="flex justify-between items-center p-4 border-t bg-gray-50 text-sm">
        <span>
          {total === 0 ? (
            "ไม่มีรายการ"
          ) : (
            <>
              แสดง {(page - 1) * pageSize + 1}–
              {Math.min(page * pageSize, total)} จาก {total}
            </>
          )}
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

function GpsCell({ row, gps, loading }: { row: EngineTripSummary; gps: ProviderPayload | null; loading: boolean }) {
  if (!gps) return <span className="text-gray-300">{loading ? "…" : "-"}</span>
  const day = dayKey(row.Date)
  const provider = rowProvider(gps, row.TruckPlateNo, day, row.version_type)

  if (!provider) {
    const last = lastSeenBefore(gps, row.TruckPlateNo, day)
    const title = last?.provider
      ? `ไม่มีข้อมูล GPS วันนี้ · ล่าสุด ${last.provider.label} ${thaiDate(last.day)}`
      : "ไม่พบข้อมูล GPS ของรถคันนี้"
    return (
      <span title={title} className="inline-block cursor-help rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-xs text-gray-400 whitespace-nowrap">
        ไม่มี GPS
      </span>
    )
  }

  const used = provider.key === engineSource(row.version_type)
  return (
    <span
      title={used ? `ชั่วโมงติดเครื่องคิดจาก ${provider.label}` : `${provider.label} มีข้อมูลวันนี้`}
      className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${used ? provider.solid : provider.chip}`}
    >
      {provider.label}
    </span>
  )
}

function Th({ children, onClick, center }: ThProps) {
  return (
    <th
      onClick={onClick}
      className={`p-3 select-none whitespace-nowrap ${
        onClick ? "cursor-pointer" : ""
      } ${center ? "text-center" : "text-left"}`}
    >
      <div className="flex items-center gap-1">
        {children}
        {onClick && <ArrowUpDown size={14} className="text-gray-400" />}
      </div>
    </th>
  )
}

function Td({ children, center }: TdProps) {
  return (
    <td className={`p-3 whitespace-nowrap ${center ? "text-center" : ""}`}>
      {children}
    </td>
  )
}
