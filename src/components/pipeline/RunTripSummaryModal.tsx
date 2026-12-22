"use client"

import { useState } from "react"
import BaseRunModal from "./BaseRunModal"
import { runEngineOnTripSummary } from "@/lib/etlApi"
import { thaiDateKey } from "@/lib/thai-time"

interface Props {
  open: boolean
  onClose: () => void
  onQueue: (run: () => Promise<{ job_id?: string }>) => void
}

export default function RunTripSummaryModal({ open, onClose, onQueue }: Props) {
  // ค่าเริ่มต้น = เดือนปัจจุบันตามเวลาไทย (เดิมตายตัว 12/2025)
  const [year, setYear] = useState(() => Number(thaiDateKey(Date.now()).slice(0, 4)))
  const [month, setMonth] = useState(() => Number(thaiDateKey(Date.now()).slice(5, 7)))

  const handleQueue = () => {
    if (!Number.isInteger(year) || year < 2020 || year > 2100 || month < 1 || month > 12) {
      alert("❗ ปีต้องเป็น ค.ศ. 4 หลัก (เช่น 2026) และเดือน 1–12")
      return
    }

    onQueue(() => runEngineOnTripSummary({ year, month }))
    onClose()
  }

  return (
    <BaseRunModal
      open={open}
      title="📊 Run Engine-On Trip Summary"
      onClose={onClose}
      onRun={handleQueue}
      loading={false}
    >
      <div className="space-y-3">
        <div>
          <label className="text-sm font-medium">Year</label>
          <input
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="mt-1 w-full border rounded px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="text-sm font-medium">Month</label>
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="mt-1 w-full border rounded px-3 py-2 text-sm"
          >
            {Array.from({ length: 12 }).map((_, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </div>
      </div>
    </BaseRunModal>
  )
}
