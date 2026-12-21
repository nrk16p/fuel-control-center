"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import dayjs from "dayjs"
import relativeTime from "dayjs/plugin/relativeTime"
import utc from "dayjs/plugin/utc"
import { Button } from "@/components/ui/button"

import { healthz, pipelineStatus } from "@/lib/etlApi"

import RunEngineOnModal from "@/components/pipeline/RunEngineOnModal"
import RunDriverCostModal from "@/components/pipeline/RunDriverCostModal"
import RunVehicleMasterModal from "@/components/pipeline/RunVehicleMasterModal"
import RunTripSummaryModal from "@/components/pipeline/RunTripSummaryModal"
import EtlJobsModal from "@/components/pipeline/EtlJobsModal"
import JobsTab from "@/components/pipeline/JobsTab"

dayjs.extend(utc)
dayjs.extend(relativeTime)

/* ---------------- Types ---------------- */

/** any /api/pipeline type — TYPE_MAP in lib/pipeline-jobs */
type JobType = string
type JobStatus = "queued" | "running" | "success" | "failed"

type RunFn = () => Promise<{ job_id?: string }>

interface Job {
  localId: string
  jobId?: string
  name: string
  type: JobType
  status: JobStatus
  queuedAt: string
  startedAt?: string
  finishedAt?: string
  message?: string
}

interface QueuedJob {
  localId: string
  type: JobType
  name: string
  run: RunFn
}

const TABS = [
  { key: "etl", label: "ETL" },
  { key: "jobs", label: "งานประจำ" },
] as const
type Tab = (typeof TABS)[number]["key"]

/* ---------------- Page ---------------- */

/** 12 รอบ × 5 วินาที = เช็กสถานะไม่ได้ 1 นาทีติด */
const MAX_POLL_ERRORS = 12

export default function PipelinePage() {
  const [health, setHealth] = useState<any>(null)
  const [tab, setTab] = useState<Tab>("etl")

  const [jobs, setJobs] = useState<Job[]>([])
  const [queue, setQueue] = useState<QueuedJob[]>([])

  // modals
  const [openEngineOn, setOpenEngineOn] = useState(false)
  const [openDriverCost, setOpenDriverCost] = useState(false)
  const [openVehicleMaster, setOpenVehicleMaster] = useState(false)
  const [openTripSummary, setOpenTripSummary] = useState(false)
  const [openEtlJobs, setOpenEtlJobs] = useState(false)

  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null)
  // งานที่กำลังสั่งเริ่ม (รอ run() ตอบ) — กันกดคิวงานอื่นระหว่างนั้นแล้วงานเดิมถูกยิงซ้ำ
  const startingRef = useRef<string | null>(null)
  // เช็กสถานะไม่ได้ติดกันกี่รอบ — เกิน MAX_POLL_ERRORS ให้งานนั้นล้ม คิวจะได้ไม่ค้างตลอดไป
  const pollErrorsRef = useRef(0)

  const runningJob = useMemo(() => jobs.find((j) => j.status === "running"), [jobs])
  // bumps when a queued run ends → Jobs tab cards reload their last runs
  const finishedCount = jobs.filter((j) => j.status === "success" || j.status === "failed").length

  /* -------- Health -------- */
  useEffect(() => {
    healthz()
      .then(setHealth)
      .catch(() => setHealth({ status: "error" }))
  }, [])

  /* -------- Queue helper -------- */
  const enqueue = (type: JobType, name: string, run: RunFn) => {
    const localId = `${type}-${Date.now()}-${Math.random().toString(16).slice(2)}`
    const now = new Date().toISOString()

    setJobs((prev) => [
      {
        localId,
        type,
        name,
        status: "queued",
        queuedAt: now,
      },
      ...prev,
    ])

    setQueue((q) => [...q, { localId, type, name, run }])
  }

  /* -------- Start next job (single runner) -------- */
  useEffect(() => {
    if (runningJob) return
    if (queue.length === 0) return
    if (startingRef.current) return

    const next = queue[0]
    startingRef.current = next.localId

    ;(async () => {
      try {
        const res = await next.run()
        const jobId = res?.job_id

        // ❗ backend ไม่ส่ง job_id => ป้องกัน /status/undefined
        if (!jobId) {
          setJobs((prev) =>
            prev.map((j) =>
              j.localId === next.localId
                ? {
                    ...j,
                    status: "failed",
                    message: "Backend did not return job_id",
                    finishedAt: new Date().toISOString(),
                  }
                : j
            )
          )
          setQueue((q) => q.slice(1))
          return
        }

        setJobs((prev) =>
          prev.map((j) =>
            j.localId === next.localId
              ? {
                  ...j,
                  jobId,
                  status: "running",
                  startedAt: new Date().toISOString(),
                  message: undefined,
                }
              : j
          )
        )

        setQueue((q) => q.slice(1))
      } catch (e: any) {
        setJobs((prev) =>
          prev.map((j) =>
            j.localId === next.localId
              ? {
                  ...j,
                  status: "failed",
                  message: e?.message ?? "Failed to start",
                  finishedAt: new Date().toISOString(),
                }
              : j
          )
        )
        setQueue((q) => q.slice(1))
      } finally {
        startingRef.current = null
      }
    })()
  }, [queue, runningJob])

  /* -------- Polling running job -------- */
  useEffect(() => {
    // ✅ IMPORTANT: return type ต้องเป็น void หรือ cleanup function เท่านั้น
    if (!runningJob || !runningJob.jobId) return

    if (pollingRef.current) clearInterval(pollingRef.current)
    pollErrorsRef.current = 0

    pollingRef.current = setInterval(async () => {
      try {
        const res = await pipelineStatus(runningJob.type, runningJob.jobId!)
        pollErrorsRef.current = 0

        if (res.status === "success" || res.status === "failed") {
          setJobs((prev) =>
            prev.map((j) =>
              j.localId === runningJob.localId
                ? {
                    ...j,
                    status: res.status,
                    finishedAt: new Date().toISOString(),
                    message: res.error ?? j.message,
                  }
                : j
            )
          )
        }
      } catch (e: any) {
        // status endpoint พังซักพักไม่เป็นไร รอรอบถัดไป แต่ถ้าพังติดกันนานเกินไป ให้งานนี้ล้ม
        // ไม่งั้นงานค้าง "running" ตลอด และงานที่เหลือในคิวไม่ได้เริ่มจนกว่าจะรีเฟรชหน้า
        pollErrorsRef.current += 1
        if (pollErrorsRef.current >= MAX_POLL_ERRORS) {
          setJobs((prev) =>
            prev.map((j) =>
              j.localId === runningJob.localId
                ? {
                    ...j,
                    status: "failed",
                    finishedAt: new Date().toISOString(),
                    message: `เช็กสถานะไม่ได้ติดกัน ${MAX_POLL_ERRORS} ครั้ง (${e?.message ?? "error"}) งานอาจยังวิ่งอยู่ ดูผลใน ETL Jobs`,
                  }
                : j
            )
          )
        }
      }
    }, 5000)

    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current)
      pollingRef.current = null
    }
  }, [runningJob?.jobId, runningJob?.type, runningJob?.localId])

  /* ---------------- Render ---------------- */

  return (
    <div className="p-8 space-y-8 max-w-6xl mx-auto">
      {/* Header */}
      <header>
        <h1 className="text-2xl font-bold">🧭 ETL Pipeline Control</h1>
        <p className="text-sm text-gray-600">Queue based • Single runner • Auto polling</p>
      </header>

      {/* Health + ETL Jobs button (next to health) */}
      <section className="bg-white border rounded-xl p-4 shadow-sm flex items-center justify-between">
        <div className="font-semibold">
          Health:{" "}
          <span className={health?.status === "ok" ? "text-green-600" : "text-red-600"}>
            {health?.status ?? "unknown"}
          </span>
        </div>

        <Button variant="outline" onClick={() => setOpenEtlJobs(true)}>
          📄 ETL Jobs
        </Button>
      </section>

      {/* Tabs — ETL (the original buttons) | งานประจำ (scheduled jobs); both feed the queue below */}
      <nav role="tablist" className="flex gap-1 border-b">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
              tab === t.key ? "border-blue-600 text-blue-700" : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === "etl" ? (
        <section className="grid grid-cols-2 gap-4">
          <Button onClick={() => setOpenEngineOn(true)}>🔥 Run Engine-On</Button>
          <Button onClick={() => setOpenDriverCost(true)}>💰 Driver Cost</Button>
          <Button onClick={() => setOpenVehicleMaster(true)}>🚚 Vehicle Master</Button>
          <Button onClick={() => setOpenTripSummary(true)}>📊 Trip Summary</Button>
        </section>
      ) : (
        <JobsTab onQueue={enqueue} refreshKey={finishedCount} />
      )}

      {/* Timeline */}
      <section className="bg-white border rounded-xl shadow-sm">
        <div className="p-4 border-b font-semibold">📈 ETL Timeline</div>

        <ul className="divide-y">
          {jobs.map((j) => (
            <li key={j.localId} className="p-4 flex justify-between">
              <div>
                <div className="font-medium">{j.name}</div>

                <div className="text-xs text-gray-500">
                  {j.status === "queued" && `⏳ Queued ${dayjs(j.queuedAt).fromNow()}`}
                  {j.status !== "queued" && j.startedAt && `Started ${dayjs(j.startedAt).fromNow()}`}
                  {j.finishedAt && ` • Finished ${dayjs(j.finishedAt).fromNow()}`}
                </div>

                {j.jobId && <div className="text-[11px] text-gray-400">job_id: {j.jobId}</div>}

                {j.message && <div className="text-xs text-red-600 mt-1">{j.message}</div>}
              </div>

              <StatusBadge status={j.status} />
            </li>
          ))}
        </ul>
      </section>

      {/* Modals (ส่ง run fn เข้า queue) */}
      <RunEngineOnModal
        open={openEngineOn}
        onClose={() => setOpenEngineOn(false)}
        onQueue={(run) => enqueue("engineon", "Engine-On ETL", run)}
      />

      <RunDriverCostModal
        open={openDriverCost}
        onClose={() => setOpenDriverCost(false)}
        onQueue={(run) => enqueue("drivercost", "Driver Cost ETL", run)}
      />

      <RunVehicleMasterModal
        open={openVehicleMaster}
        onClose={() => setOpenVehicleMaster(false)}
        onQueue={(run) => enqueue("vehiclemaster", "Vehicle Master ETL", run)}
      />

      <RunTripSummaryModal
        open={openTripSummary}
        onClose={() => setOpenTripSummary(false)}
        onQueue={(run) => enqueue("engineon-trip-summary", "Engine-On Trip Summary", run)}
      />

      <EtlJobsModal open={openEtlJobs} onClose={() => setOpenEtlJobs(false)} />
    </div>
  )
}

/* ---------------- Badge ---------------- */

function StatusBadge({ status }: { status: JobStatus }) {
  if (status === "queued") return <span className="text-gray-500">⏳ Queued</span>
  if (status === "running") return <span className="text-yellow-600">🟡 Running</span>
  if (status === "success") return <span className="text-green-600">🟢 Success</span>
  return <span className="text-red-600">🔴 Failed</span>
}
