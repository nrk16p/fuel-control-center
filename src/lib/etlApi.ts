/**
 * ETL API client — talks to api-ncac's pipeline framework through the
 * server-side proxy at /api/pipeline/[type] (which holds the x-api-key).
 *
 * Job model: POST returns { job_id: "<type>:<triggerMs>" }. Status polling hits
 * GET /api/pipeline/{type} → { running, last_run } (last_run = analytics.etl_jobs doc)
 * and reports success/failed once a job-log created after the trigger completes.
 * `type` is any key of TYPE_MAP in lib/pipeline-jobs.
 */

import { jobLogTime } from "./pipeline-jobs"

export type PipelineStatus = {
  status: "running" | "success" | "failed"
  error?: string
  job_id?: string
  rows?: number
}

/** how long we wait for the subprocess to write its job log before failing */
const START_GRACE_MS = 60_000
/** clock-skew slack when matching last_run.created_at against trigger time */
const SKEW_MS = 60_000
/** backend idle but our job log still says "running" for this long → the run died (backend restart) */
const STALE_RUNNING_MS = 60_000
const staleSince = new Map<string, number>()

/* -----------------------------
   Health
------------------------------ */
export async function healthz() {
  const res = await fetch("/api/pipeline/health", { cache: "no-store" })
  if (!res.ok) throw new Error(`Healthz failed: ${res.status}`)
  return res.json()
}

/* -----------------------------
   Trigger + status core
------------------------------ */
async function trigger(type: string, payload?: Record<string, unknown>) {
  const res = await fetch(`/api/pipeline/${type}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload ?? {}),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data?.error ?? `Trigger failed (${res.status})`)
  if (data?.status === "already_running") {
    throw new Error("Pipeline is already running — wait for it to finish")
  }
  return data as { job_id: string }
}

async function status(type: string, jobId: string): Promise<PipelineStatus> {
  const triggeredAt = Number(jobId.split(":").pop()) || 0

  const res = await fetch(`/api/pipeline/${type}`, { cache: "no-store" })
  if (!res.ok) throw new Error(`status ${res.status}`)
  const data = await res.json()

  if (data?.running) {
    staleSince.delete(jobId)
    return { status: "running" }
  }

  const lastRun = data?.last_run
  const createdAt = jobLogTime(lastRun?.created_at) || jobLogTime(lastRun?.start_time)

  // job log written after our trigger → that's our run
  if (lastRun && createdAt >= triggeredAt - SKEW_MS) {
    if (lastRun.status === "running") {
      // the job log is finished before the subprocess exits, so idle + "running" means the run was killed
      const first = staleSince.get(jobId) ?? Date.now()
      staleSince.set(jobId, first)
      if (Date.now() - first > STALE_RUNNING_MS) {
        staleSince.delete(jobId)
        return { status: "failed", error: "งานหยุดกลางคัน (backend อาจรีสตาร์ต) ดูผลใน ETL Jobs" }
      }
      return { status: "running" }
    }
    staleSince.delete(jobId)
    return {
      status: lastRun.status, // "running" | "success" | "failed"
      error: lastRun.error ?? undefined,
      job_id: lastRun._id,
      rows: lastRun.rows,
    }
  }

  // not running, no fresh job log — either still spawning or it died before logging
  if (Date.now() - triggeredAt > START_GRACE_MS) {
    return { status: "failed", error: "งานไม่เริ่มภายใน 1 นาที — ดูที่หน้างานอัตโนมัติของ backend" }
  }
  return { status: "running" }
}

/* ---------------- Engine-On ---------------- */
export async function runEngineOn(payload: {
  start_date: string
  end_date: string
  max_distance?: number
  save_raw?: boolean
  save_summary?: boolean
}) {
  return trigger("engineon", payload)
}

export async function engineOnStatus(jobId: string) {
  return status("engineon", jobId)
}

/* ---------------- Driver Cost (ticket) ---------------- */
export async function runDriverCost(payload: { year: string; month: string }) {
  return trigger("drivercost", payload)
}

export async function driverCostStatus(jobId: string) {
  return status("drivercost", jobId)
}

/* ---------------- Vehicle Master ---------------- */
export async function runVehicleMaster(_payload?: Record<string, unknown>) {
  // auto-login on the backend — no phpsessid needed anymore
  return trigger("vehiclemaster")
}

export async function vehicleMasterStatus(jobId: string) {
  return status("vehiclemaster", jobId)
}

/* ---------------- Engine-On Trip Summary ---------------- */
export async function runEngineOnTripSummary(payload: {
  year: number
  month: number
  version_type?: string | null
}) {
  return trigger("engineon-trip-summary", payload)
}

export async function engineOnTripSummaryStatus(jobId: string) {
  return status("engineon-trip-summary", jobId)
}

/* ---------------- Any pipeline (Jobs tab, generic polling) ---------------- */
export async function triggerPipeline(type: string, payload?: Record<string, unknown>) {
  return trigger(type, payload)
}

export async function pipelineStatus(type: string, jobId: string) {
  return status(type, jobId)
}
