"use client"

import { useEffect, useMemo, useState } from "react"
import { EngineOnTable } from "@/components/engineon/EngineOnTable"
import { EngineOnFilters } from "@/components/engineon/EngineOnFilters"
import type { EngineTripSummary, SortKey } from "@/components/engineon/types"
import { dayKey, rangeFor, rowProvider, type ProviderPayload } from "@/lib/gps-provider"
import { errorText, fetchList } from "@/lib/fetch-list"

/* -------------------------------------------------
   🔹 Default month / year = yesterday (ETL writes yesterday's data,
   so on the 1st "this month" would still be empty) — same as HeroStats
------------------------------------------------- */
const ref = new Date(Date.now() - 86400000)
const currentMonth = ref.getMonth() + 1 // 1–12
const currentYear = ref.getFullYear()
// ปีแรกที่มีข้อมูล engineon — ใช้ทำตัวเลือกปี เพราะตอนนี้ดึงทีละปี/เดือน
const FIRST_ETL_YEAR = 2024

export default function EngineOnPage() {
  const [data, setData] = useState<EngineTripSummary[]>([])
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  /* -------------------------------------------------
     🔍 Filters (DEFAULT = current month/year)
  ------------------------------------------------- */
  const [search, setSearch] = useState("")
  const [version, setVersion] = useState<string | "all">("all")
  const [month, setMonth] = useState<number | "all">(currentMonth)
  const [year, setYear] = useState<number | "all">(currentYear)
  const [gps, setGps] = useState<string>("all")

  /* -------------------------------------------------
     ↕ Sorting
  ------------------------------------------------- */
  const [sortKey, setSortKey] = useState<SortKey>("Date")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")

  /* -------------------------------------------------
     📄 Pagination
  ------------------------------------------------- */
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)

  /* -------------------------------------------------
     Fetch data
  ------------------------------------------------- */
  // ดึงเฉพาะปี/เดือนที่เลือก ไม่ดึงประวัติทั้งหมด — "ทุกปี" ค่อยไม่ส่ง year
  const summaryQuery = [
    year !== "all" ? `year=${year}` : "",
    month !== "all" ? `month=${month}` : "",
  ].filter(Boolean).join("&")
  const loading = loadedKey !== summaryQuery

  useEffect(() => {
    const controller = new AbortController()
    fetchList<EngineTripSummary>(`/api/engineon/summary${summaryQuery ? `?${summaryQuery}` : ""}`, { signal: controller.signal })
      .then((d) => { setData(d); setLoadError(null); setLoadedKey(summaryQuery) })
      .catch((err) => { const msg = errorText(err); if (msg === null) return; setData([]); setLoadError(msg); setLoadedKey(summaryQuery) })
    return () => controller.abort()
  }, [summaryQuery])

  /* -------------------------------------------------
     📡 GPS provider per truck/day (selected month, or the whole year)
  ------------------------------------------------- */
  const gpsRange = useMemo(() => rangeFor(year === "all" ? currentYear : year, month), [year, month])
  const gpsKey = `${gpsRange.from}_${gpsRange.to}`
  const [gpsState, setGpsState] = useState<{ key: string; data: ProviderPayload | null } | null>(null)
  const gpsLoading = gpsState?.key !== gpsKey
  const gpsData = gpsLoading ? null : gpsState?.data ?? null
  const gpsFailed = !gpsLoading && gpsState?.data == null

  useEffect(() => {
    let alive = true
    fetch(`/api/engineon/gps-provider?from=${gpsRange.from}&to=${gpsRange.to}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((d: ProviderPayload | null) => {
        if (alive) setGpsState({ key: gpsKey, data: d })
      })
    return () => {
      alive = false
    }
  }, [gpsRange, gpsKey])

  /* -------------------------------------------------
     Options
  ------------------------------------------------- */
  const versionOptions = useMemo(
    () =>
      Array.from(new Set(data.map((d) => d.version_type))).filter(Boolean),
    [data]
  )

  // ปีตายตัวตั้งแต่ปีแรกของ ETL ถึงปีนี้ + ปีที่เลือกอยู่ — ไม่พึ่งแถวที่ดึงมา (ดึงทีละปีแล้ว)
  const yearOptions = useMemo(() => {
    const years: number[] = []
    for (let y = FIRST_ETL_YEAR; y <= currentYear; y++) years.push(y)
    if (typeof year === "number") years.push(year)
    return Array.from(new Set(years)).sort((a, b) => b - a)
  }, [year])

  /* -------------------------------------------------
     Filtering
  ------------------------------------------------- */
  const filtered = useMemo(() => {
    let temp = [...data]
    const q = search.toLowerCase()

    if (q) {
      temp = temp.filter(
        (d) =>
          d.TruckPlateNo.toLowerCase().includes(q) ||
          d.Supervisor?.toLowerCase().includes(q)
      )
    }

    if (version !== "all") {
      temp = temp.filter((d) => d.version_type === version)
    }

    if (month !== "all") {
      temp = temp.filter((d) => d.month === month)
    }

    if (year !== "all") {
      temp = temp.filter((d) => d.year === year)
    }

    if (gps !== "all") {
      // ยังไม่มีข้อมูล GPS (กำลังโหลด/โหลดไม่ได้) — ไม่โชว์แถวที่ยังไม่ได้กรอง
      if (!gpsData) return []
      temp = temp.filter((d) => {
        const one = rowProvider(gpsData, d.TruckPlateNo, dayKey(d.Date), d.version_type)
        return gps === "none" ? one === null : one?.key === gps
      })
    }

    return temp
  }, [data, search, version, month, year, gps, gpsData])

  // กลับหน้า 1 ทุกครั้งที่เปลี่ยน filter — กันค้างอยู่หน้าที่ไม่มีข้อมูล
  useEffect(() => {
    setPage(1)
  }, [search, version, month, year, gps])

  /* -------------------------------------------------
     Sorting
  ------------------------------------------------- */
  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const av = a[sortKey]
      const bv = b[sortKey]

      if (av == null) return 1
      if (bv == null) return -1

      if (typeof av === "number" && typeof bv === "number") {
        return sortDir === "asc" ? av - bv : bv - av
      }

      return sortDir === "asc"
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av))
    })
  }, [filtered, sortKey, sortDir])

  /* -------------------------------------------------
     Pagination
  ------------------------------------------------- */
  const total = sorted.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  // ข้อมูลหดลง (เช่น GPS โหลดเสร็จแล้วกรองออก) — อย่าค้างหน้าที่เกินจำนวนหน้า
  const safePage = Math.min(page, totalPages)

  const paginated = useMemo(
    () => sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sorted, safePage, pageSize]
  )

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"))
    } else {
      setSortKey(key)
      setSortDir("asc")
    }
  }

  /* -------------------------------------------------
     🔄 Reset filters (BACK TO CURRENT MONTH)
  ------------------------------------------------- */
  const resetFilters = () => {
    setSearch("")
    setVersion("all")
    setMonth(currentMonth)
    setYear(currentYear)
    setGps("all")
    setPage(1)
  }

  /* -------------------------------------------------
     Export
  ------------------------------------------------- */
  const [exporting, setExporting] = useState(false)
  const handleExport = async () => {
    setExporting(true)
    try {
      // xlsx ก้อนใหญ่ — โหลดตอนกดเท่านั้น
      const { exportEngineOnExcel } = await import("@/lib/exportEngineOnExcel")
      exportEngineOnExcel(
        sorted,
        `engineon_${year !== "all" ? year : "all"}_${
          month !== "all" ? month : "all"
        }.xlsx`,
        (r) => {
          // นอกช่วงที่ดึง GPS มา (เช่น "ทุกปี") หรือโหลด GPS ไม่ได้ = ไม่รู้ ไม่ใช่ "ไม่มี GPS"
          const day = dayKey(r.Date)
          const known = gpsData != null && day >= gpsRange.from && day <= gpsRange.to
          const one = rowProvider(known ? gpsData : null, r.TruckPlateNo, day, r.version_type)
          return one?.label ?? (known ? "ไม่มี GPS" : "ไม่ทราบ")
        }
      )
    } catch {
      alert("ส่งออก Excel ไม่สำเร็จ ลองใหม่อีกครั้ง")
    } finally {
      setExporting(false)
    }
  }

  /* -------------------------------------------------
     Render
  ------------------------------------------------- */
  return (
    <div className="p-4 md:p-8 space-y-6 mx-auto max-w-7xl">
      {/* Header + Export */}
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <h1 className="text-2xl font-bold">
          🛠️ Engine-On Trip Summary
        </h1>

        <button
          onClick={handleExport}
          disabled={sorted.length === 0 || gpsLoading || exporting}
          className="px-4 py-2 rounded-md bg-green-600 text-white hover:bg-green-700 disabled:opacity-50 text-sm"
        >
          📥 Export Excel ({sorted.length})
        </button>
      </div>

      {/* Filters */}
      <EngineOnFilters
        search={search}
        setSearch={setSearch}
        version={version}
        setVersion={setVersion}
        month={month}
        setMonth={setMonth}
        year={year}
        setYear={setYear}
        gps={gps}
        setGps={setGps}
        versionOptions={versionOptions}
        yearOptions={yearOptions}
        onReset={resetFilters}
      />

      {/* Table */}
      {loadError && (
        <div role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>
      )}
      {loadError ? null : loading ? (
        <div className="text-gray-500">Loading...</div>
      ) : gps !== "all" && gpsLoading ? (
        <div className="text-gray-500">กำลังโหลดข้อมูล GPS…</div>
      ) : gps !== "all" && gpsFailed ? (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          โหลดข้อมูล GPS ไม่สำเร็จ ตัวกรอง GPS ใช้ไม่ได้ตอนนี้
        </div>
      ) : (
        <EngineOnTable
          data={paginated}
          gps={gpsData}
          gpsLoading={gpsLoading}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={toggleSort}
          page={safePage}
          pageSize={pageSize}
          total={total}
          totalPages={totalPages}
          onPageChange={setPage}
          onPageSizeChange={(n) => { setPageSize(n); setPage(1) }}
        />
      )}
    </div>
  )
}
