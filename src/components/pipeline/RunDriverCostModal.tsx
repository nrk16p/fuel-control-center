"use client"

import { useState } from "react"
import BaseRunModal from "./BaseRunModal"
import { runDriverCost } from "@/lib/etlApi"
import { thaiDateKey } from "@/lib/thai-time"

interface Props {
  open: boolean
  onClose: () => void
  onQueue: (run: () => Promise<{ job_id?: string }>) => void
}

export default function RunDriverCostModal({ open, onClose, onQueue }: Props) {
  // ค่าเริ่มต้น = เดือนปัจจุบันตามเวลาไทย (เดิมตายตัว 12/2025 กด Run เร็ว ๆ แล้วไปรันของปีที่แล้ว)
  const [year, setYear] = useState(() => thaiDateKey(Date.now()).slice(0, 4))
  const [month, setMonth] = useState(() => String(Number(thaiDateKey(Date.now()).slice(5, 7))))

  const handleQueue = () => {
    if (!/^20\d{2}$/.test(year) || !/^(1[0-2]|[1-9])$/.test(month)) {
      alert("❗ ปีต้องเป็น ค.ศ. 4 หลัก (เช่น 2026) และเดือน 1–12")
      return
    }

    onQueue(() => runDriverCost({ year, month }))
    onClose()
  }

  return (
    <BaseRunModal
      open={open}
      title="💰 Run Driver Cost ETL"
      onClose={onClose}
      onRun={handleQueue}
      loading={false}
    >
      <div className="space-y-3">
        <div>
          <label className="text-sm font-medium">Year</label>
          <input
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="mt-1 w-full border rounded px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="text-sm font-medium">Month</label>
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="mt-1 w-full border rounded px-3 py-2 text-sm"
          >
            {Array.from({ length: 12 }).map((_, i) => {
              const mm = String(i + 1).padStart(2, "0")
              return (
                <option key={mm} value={mm}>
                  {mm}
                </option>
              )
            })}
          </select>
        </div>
      </div>
    </BaseRunModal>
  )
}
