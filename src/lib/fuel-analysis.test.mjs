import assert from "node:assert/strict"
import { registerHooks } from "node:module"
import { test } from "node:test"

// fuel-analysis.ts re-export จาก "./thai-time" แบบไม่มีนามสกุล → เติม .ts ให้ตอนรันเทสต์
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === "./thai-time") return next("./thai-time.ts", ctx)
    return next(spec, ctx)
  },
})
const { detectFuelEvents } = await import("./fuel-analysis.ts")

const MIN = 60_000
// สร้างจุดทุก 1 นาที จาก [fuel, status] ; speed ตามสถานะ
const series = (rows) =>
  rows.map(([fuel, status], i) => ({ ts: i * MIN, fuel, status, speed: status === "รถวิ่ง" ? 40 : 0 }))
const run = (pts) => detectFuelEvents(pts, pts.map((p) => p.fuel))
const repeat = (n, row) => Array.from({ length: n }, () => row)

test("drop while parked is still found when the truck drives off and keeps sliding", () => {
  const rows = [
    ...repeat(5, [200, "ดับเครื่อง"]),
    ...Array.from({ length: 5 }, (_, k) => [200 - (k + 1) * 4, "ดับเครื่อง"]), // ลง 20 ลิตรตอนจอด
    ...Array.from({ length: 20 }, (_, k) => [180 - (k + 1) * 0.3, "รถวิ่ง"]), // ขับออก ลดต่ออีกนิด
  ]
  const drops = run(series(rows)).filter((e) => e.kind === "drop")
  assert.equal(drops.length, 1)
  assert.ok(drops[0].amount >= 15, `amount ${drops[0].amount}`)
})

test("two drops around a refuel stay as two drops", () => {
  const rows = [
    ...repeat(3, [200, "ดับเครื่อง"]),
    [190, "ดับเครื่อง"], [180, "ดับเครื่อง"],
    [180, "ดับเครื่อง"], [255, "ดับเครื่อง"], [330, "ดับเครื่อง"],
    [330, "ดับเครื่อง"], [320, "ดับเครื่อง"], [310, "ดับเครื่อง"],
    ...repeat(3, [310, "ดับเครื่อง"]),
  ]
  const ev = run(series(rows))
  const drops = ev.filter((e) => e.kind === "drop")
  assert.equal(drops.length, 2)
  for (const d of drops) assert.equal(d.amount, 20)
  assert.equal(ev.filter((e) => e.kind === "refuel").length, 1)
})

test("reported amount does not fall under the threshold after edge trim", () => {
  const rows = [
    ...repeat(3, [200, "ดับเครื่อง"]),
    [199.6, "ดับเครื่อง"], [192, "ดับเครื่อง"], [185, "ดับเครื่อง"], [184.6, "ดับเครื่อง"],
    ...repeat(3, [184.6, "ดับเครื่อง"]),
  ]
  const drops = run(series(rows)).filter((e) => e.kind === "drop")
  assert.equal(drops.length, 1)
  assert.ok(drops[0].amount >= 15, `amount ${drops[0].amount}`)
})
