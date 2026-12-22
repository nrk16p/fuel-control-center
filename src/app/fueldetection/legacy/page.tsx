"use client"

import { Suspense, useCallback, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { FuelDetectionFilter } from "@/components/fueldetection/filter"
import type { FuelDetectionData } from "@/lib/types"
import type { ViewFilter } from "@/components/fueldetection/graph/FuelDetectionGraph"

/* ---------------------------------------
   Types
--------------------------------------- */
export type ReviewRow = {
  _id: string // ObjectId มาเป็นสตริงผ่าน JSON — ชนิดเดียวกับ ReviewRow ของ FuelDetectionGraph
  plate: string
  start_ts: number
  end_ts: number
  decision: string
  note?: string
  reviewer?: string
  created_at?: string
  fuel_start?: number
  fuel_end?: number
  fuel_diff?: number
}

/* ---------------------------------------
   Client-only Graph (Chart.js)
   👉 updated path after refactor
--------------------------------------- */
const FuelDetectionGraph = dynamic(
  () =>
    import(
      "@/components/fueldetection/graph/FuelDetectionGraph"
    ),
  {
    ssr: false, // ✅ กัน window is not defined
    loading: () => (
      <div className="rounded-xl border bg-white p-6 shadow-sm animate-pulse">
        <div className="h-5 w-48 rounded bg-gray-200 mb-4" />
        <div className="flex items-end gap-3 h-64">
          {[...Array(12)].map((_, i) => (
            <div
              key={i}
              className="w-full rounded bg-gray-200"
              style={{ height: `${30 + (i % 5) * 15}%` }}
            />
          ))}
        </div>
      </div>
    ),
  }
)

/* ---------------------------------------
   Page
--------------------------------------- */
export default function FuelDetectionPage() {
  const [data, setData] = useState<FuelDetectionData[]>([])
  const [reviews, setReviews] = useState<ReviewRow[]>([])
  const [loading, setLoading] = useState(false)
  const [view, setView] = useState<ViewFilter | undefined>(undefined)
  // URL รีวิวของการค้นหาล่าสุด — ใช้โหลดรีวิวใหม่หลังบันทึก
  const lastReviewsUrl = useRef<string | null>(null)

  const reloadReviews = useCallback(async () => {
    if (!lastReviewsUrl.current) return
    try {
      const res = await fetch(lastReviewsUrl.current, { cache: "no-store" })
      if (res.ok) setReviews(await res.json())
    } catch (err) {
      console.error("Reload reviews error:", err)
    }
  }, [])

  /* ---------------------------------------
     🔍 Apply Filter
  --------------------------------------- */
  const handleQueryApply = async (filters: {
    plateDriver: string
    startDate: string
    endDate: string
    statuses: string[]
    movingOnly: boolean
    showReviewed: boolean
    showUnreviewed: boolean
  }) => {
    setLoading(true)

    try {
      const {
        plateDriver,
        startDate,
        endDate,
        statuses,
        movingOnly,
        showReviewed,
        showUnreviewed,
      } = filters

      if (!plateDriver || !startDate || !endDate) {
        setData([])
        setReviews([])
        return
      }

      /* ----------------------------
         1) Driving data
      ---------------------------- */
      const p1 = new URLSearchParams({
        plateDriver,
        startDate,
        endDate,
      })

      // ดึงข้อมูลเต็มเสมอ — ถ้าตัดจุดที่ API ก่อน การตรวจจับจะเห็นช่วงที่ถูกตัดเป็น "GPS หาย"
      // สถานะรถ / เฉพาะรถวิ่ง / Reviewed-Unreviewed กรองตอนแสดงผลใน FuelDetectionGraph

      const fetchDriving = fetch(
        `/api/fuel-detection?${p1.toString()}`,
        {
          cache: "no-store",
          headers: { "Cache-Control": "no-cache" },
        }
      ).then(res => {
        if (!res.ok) throw new Error("Fetch driving data failed")
        return res.json()
      })

      /* ----------------------------
         2) Review windows
         API กรองด้วย epoch (startTs/endTs) — แปลงขอบวันจากเวลาไทย (UTC+7)
      ---------------------------- */
      const thaiDayStartTs = (dmy: string) => {
        const [d, m, y] = dmy.split("/").map(Number) // DD/MM/YYYY
        return Date.UTC(y, m - 1, d, -7, 0, 0, 0) // 00:00:00 เวลาไทย
      }
      const thaiDayEndTs = (dmy: string) => {
        const [d, m, y] = dmy.split("/").map(Number)
        return Date.UTC(y, m - 1, d, 16, 59, 59, 999) // 23:59:59.999 เวลาไทย
      }

      const p2 = new URLSearchParams({
        plate: plateDriver,
        startTs: String(thaiDayStartTs(startDate)),
        endTs: String(thaiDayEndTs(endDate)),
      })

      lastReviewsUrl.current = `/api/fuel-reviews?${p2.toString()}`
      const fetchReviews = fetch(
        lastReviewsUrl.current,
        {
          cache: "no-store",
          headers: { "Cache-Control": "no-cache" },
        }
      ).then(res => {
        if (!res.ok) throw new Error("Fetch reviews failed")
        return res.json()
      })

      /* ----------------------------
         Fetch both in parallel
      ---------------------------- */
      const [drivingJson, reviewsJson] = await Promise.all([
        fetchDriving,
        fetchReviews,
      ])

      setData(drivingJson)
      setReviews(reviewsJson)
      setView({ statuses, movingOnly, showReviewed, showUnreviewed })
    } catch (err) {
      console.error("Fuel detection fetch error:", err)
      alert("Error fetching data")
    } finally {
      setLoading(false)
    }
  }

  /* ---------------------------------------
     Render
  --------------------------------------- */
  return (
    <div className="p-6 space-y-4 mx-auto max-w-7xl">
      <h1 className="text-2xl font-bold">
        ⛽ Fuel Detection{" "}
        <span className="text-gray-500">(รายคันรายวัน)</span>
      </h1>

      {/* 🔍 Filter */}
      {/* Suspense: filter อ่าน ?plate= ด้วย useSearchParams */}
      <Suspense>
        <FuelDetectionFilter
          query={handleQueryApply}
          isLoading={loading}
        />
      </Suspense>

      {/* 📊 Graph */}
      {loading ? (
        <div className="rounded-xl border bg-white p-6 shadow-sm animate-pulse">
          <div className="h-5 w-48 rounded bg-gray-200 mb-4" />
          <div className="flex items-end gap-3 h-64">
            {[...Array(12)].map((_, i) => (
              <div
                key={i}
                className="w-full rounded bg-gray-200"
                style={{ height: `${30 + (i % 5) * 15}%` }}
              />
            ))}
          </div>
        </div>
      ) : (
        <FuelDetectionGraph
          data={data}
          reviews={reviews}
          view={view}
          onReviewSaved={reloadReviews}
        />
      )}
    </div>
  )
}
