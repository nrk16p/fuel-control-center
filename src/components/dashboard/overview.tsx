import { useEffect, useState } from 'react'
import { DashboardFilters } from './filter'
import { FuelDetectionDashboard } from './function/fueldetection'
import { errorText, fetchList } from '@/lib/fetch-list'


export const OverviewDashboard = () => {

  const [filters, setFilters] = useState<{ years?: number[]; months?: number[]; search?: string }>({})
  const [data, setData] = useState<{ fuelDetection?: any }>({})

  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    // ตัวกรองยังไม่ถูกตั้ง (render แรก) — รอ DashboardFilters ส่งค่าเริ่มต้นมาก่อน
    if (!filters.years) return
    const controller = new AbortController()
    const params = new URLSearchParams({
      years: (filters.years ?? []).join(','),
      months: (filters.months ?? []).join(','),
      plate: filters.search ?? '',
    })
    fetchList<unknown>(`/api/dashboard/fuelDetection?${params.toString()}`, { signal: controller.signal })
      .then((rows) => { setData({ fuelDetection: rows }); setLoadError(null) })
      .catch((err) => {
        const msg = errorText(err)
        if (msg === null) return
        setData({})
        setLoadError(msg)
      })
    return () => controller.abort()
  }, [filters])

  return (
    <div className="space-y-6">

      <DashboardFilters
        type="overview"
        filters={setFilters}
      /> 

      {loadError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>
      )}

      <FuelDetectionDashboard 
      data={{ fuelDetection: data.fuelDetection }}
      filters={filters}
       />
       {/* <div className="h-2 bg-gray-100 my-10 rounded-full"></div> */}


      {/* <EngineOnDashboard />
      
      <div className="h-2 bg-gray-100 my-10 rounded-full"></div>


  
      <SmartDistanceDashboard /> */}

    </div>
  )
}