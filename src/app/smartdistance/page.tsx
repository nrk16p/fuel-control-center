"use client"

import { useEffect, useMemo, useState } from "react"
import { errorText, fetchList } from "@/lib/fetch-list"
import {
  SmartDistanceTable,
  SmartDistanceRow,
  deriveCompany,
} from "@/components/smartdistance/SmartDistanceTable"
import {
  SmartDistanceFilters,
  AllOrNumber,
  Company,
} from "@/components/smartdistance/SmartDistanceFilters"

/* -------------------------------------------------
   Current month / year
------------------------------------------------- */
const now = new Date()
const CURRENT_MONTH = now.getMonth() + 1
const CURRENT_YEAR = now.getFullYear()

/* -------------------------------------------------
   Company matcher (FE-only)
------------------------------------------------- */
function matchCompany(
  plantCode: string | undefined,
  company: Company
) {
  if (company === "all") return true
  if (!plantCode) return false

  const v = plantCode.toUpperCase()
  if (company === "Asia")
    return v.startsWith("SU") || v.startsWith("SX")
  if (company === "SCCO")
    return v.startsWith("C")

  return true
}

export default function SmartDistancePage() {
  /* ---------------- Data ---------------- */
  const [data, setData] = useState<SmartDistanceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  /* ---------------- Filters ---------------- */
  const [search, setSearch] = useState("")
  const [plantCode, setPlantCode] = useState("")
  const [siteCode, setSiteCode] = useState("")
  const [company, setCompany] = useState<Company>("all")

  const [month, setMonth] =
    useState<AllOrNumber>(CURRENT_MONTH)
  const [year, setYear] =
    useState<AllOrNumber>(CURRENT_YEAR)

  /* -------------------------------------------------
     Fetch data (SYNC WITH DATE FILTER)
     → ดึงตาม year / month เท่านั้น
  ------------------------------------------------- */
  useEffect(() => {
    setLoading(true)

    const params = new URLSearchParams()
    if (year !== "all") params.append("year", String(year))
    if (month !== "all") params.append("month", String(month))

    const controller = new AbortController()
    fetchList<SmartDistanceRow>(`/api/smartdistance?${params.toString()}`, { signal: controller.signal })
      .then((d) => { setData(d); setLoadError(null); setLoading(false) })
      .catch((err) => { const msg = errorText(err); if (msg === null) return; setData([]); setLoadError(msg); setLoading(false) })
    return () => controller.abort()
  }, [year, month])

  /* -------------------------------------------------
     Client-side filter (FE-only)
  ------------------------------------------------- */
  const filtered = useMemo(() => {
    return data.filter((d) => {
      /* 🔍 Search */
      if (search) {
        const q = search.toLowerCase()
        const ok =
          d.TicketNo?.toLowerCase().includes(q) ||
          d.TruckPlateNo?.toLowerCase().includes(q)

        if (!ok) return false
      }

      /* 🏢 Company */
      if (!matchCompany(d.PlantCode, company)) {
        return false
      }

      /* 🏭 Plant prefix */
      if (
        plantCode &&
        !d.PlantCode
          ?.toUpperCase()
          .startsWith(plantCode.toUpperCase())
      ) {
        return false
      }

      /* 📍 Site prefix */
      if (
        siteCode &&
        !d.SiteCode?.toUpperCase().startsWith(siteCode.toUpperCase())
      ) {
        return false
      }

      return true
    })
  }, [
    data,
    search,
    plantCode,
    siteCode,
    company,
  ])

  /* -------------------------------------------------
     Reset
  ------------------------------------------------- */
  const resetFilters = () => {
    setSearch("")
    setPlantCode("")
    setSiteCode("")
    setCompany("all")
    setMonth(CURRENT_MONTH)
    setYear(CURRENT_YEAR)
  }

  /* -------------------------------------------------
     Export
  ------------------------------------------------- */
  const handleExport = async () => {
    // โหลด xlsx ตอนกดเท่านั้น หน้าเปิดเร็วขึ้น
    const { exportToExcel } = await import("@/lib/exportToExcel")
    const rows = filtered.map((r) => ({
      "เลขตั๋ว": r.TicketNo,
      "วันที่ออกตั๋ว": r.TicketCreateAt ?? "",
      "ทะเบียนรถ": r.TruckPlateNo ?? "",
      "เบอร์รถ": r.TruckNo ?? "",
      "แพลนท์": r.PlantCode,
      "ไซต์": r.SiteCode,
      "บริษัท": deriveCompany(r.PlantCode) === "—" ? "" : deriveCompany(r.PlantCode),
      "RMC ขาไป (กม.)": r.rmc_distance_km_p2s ?? "",
      "RMC ขากลับ (กม.)": r.rmc_distance_km_s2p ?? "",
      "GPS ขาไป (กม.)": r.gps_distance_km_p2s ?? "",
      "GPS ขากลับ (กม.)": r.gps_distance_km_s2p ?? "",
      "OSRM ขาไป (กม.)": r.osrm_distance_km_p2s ?? "",
      "OSRM ขากลับ (กม.)": r.osrm_distance_km_s2p ?? "",
      "แยกหลายเที่ยว": r.is_split_trip ? "ใช่" : "",
    }))
    exportToExcel(
      rows,
      `smartdistance_${year !== "all" ? year : "all"}_${
        month !== "all" ? month : "all"
      }.xlsx`
    )
  }

  /* -------------------------------------------------
     Render
  ------------------------------------------------- */
  return (
    <div className="p-4 sm:p-8 space-y-6">
      {/* ================= Header ================= */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">
          🗺️ Smart Distance Summary
        </h1>

        <button
          onClick={handleExport}
          disabled={loading || filtered.length === 0}
          className="px-4 py-2 rounded-md bg-green-600 text-white hover:bg-green-700 disabled:opacity-50 text-sm"
        >
          📥 Export Excel ({filtered.length})
        </button>
      </div>

      {/* ================= Filters ================= */}
      <SmartDistanceFilters
        search={search}
        setSearch={setSearch}
        plantCode={plantCode}
        setPlantCode={setPlantCode}
        siteCode={siteCode}
        setSiteCode={setSiteCode}
        company={company}
        setCompany={setCompany}
        month={month}
        setMonth={setMonth}
        year={year}
        setYear={setYear}
        yearOptions={Array.from({ length: 5 }).map(
          (_, i) => CURRENT_YEAR - i
        )}
        onReset={resetFilters}
      />

      {/* ================= Table ================= */}
{loadError && (
        <div role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>
      )}
      {loading ? (
        <div className="text-gray-500">
          กำลังโหลด…
        </div>
      ) : loadError ? null : filtered.length === 0 ? (
        <div className="text-gray-500 text-sm">
          ไม่พบรายการตามตัวกรองนี้
        </div>
      ) : (
        <SmartDistanceTable data={filtered} />
      )}
    </div>
  )
}
