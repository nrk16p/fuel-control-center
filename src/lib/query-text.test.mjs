import { test } from "node:test"
import assert from "node:assert/strict"
import { bkkMonthRange, bkkYearRange, escapeRegex } from "./query-text.ts"

test("escapeRegex: ทะเบียนที่มีอักขระพิเศษค้นได้ตรงตัว", () => {
  const plate = "71-8623 (ใหม่)+"
  const re = new RegExp(escapeRegex(plate), "i")
  assert.ok(re.test(`หัว ${plate} ท้าย`))
  assert.ok(!re.test("71-8623 ใหม่"))
  assert.equal(escapeRegex("a.b*c"), "a\\.b\\*c")
})

test("bkkMonthRange: เริ่ม 00:00 ไทยวันที่ 1 (= 17:00 UTC วันก่อน)", () => {
  const r = bkkMonthRange(2026, 12)
  assert.equal(r.$gte.toISOString(), "2026-11-30T17:00:00.000Z")
  assert.equal(r.$lt.toISOString(), "2026-12-31T17:00:00.000Z")
  // เหตุการณ์ 06:30 น. เวลาไทยวันที่ 1 ต้องอยู่ในเดือนนั้น
  const early = new Date("2026-11-30T23:30:00Z")
  assert.ok(early >= r.$gte && early < r.$lt)
})

test("bkkMonthRange: ธันวาคม → ข้ามปีได้, bkkYearRange ครอบทั้งปีไทย", () => {
  assert.equal(bkkMonthRange(2026, 1).$gte.toISOString(), "2025-12-31T17:00:00.000Z")
  const y = bkkYearRange(2026)
  assert.equal(y.$gte.toISOString(), "2025-12-31T17:00:00.000Z")
  assert.equal(y.$lt.toISOString(), "2026-12-31T17:00:00.000Z")
})
