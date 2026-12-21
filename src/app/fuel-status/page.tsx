"use client"

import { Suspense } from "react"
import { StatusCheckView } from "@/components/fuel/StatusCheckView"

export default function FuelStatusPage() {
  // useSearchParams ต้องอยู่ใต้ Suspense
  return (
    <Suspense>
      <StatusCheckView />
    </Suspense>
  )
}
