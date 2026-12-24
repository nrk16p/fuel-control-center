import assert from "node:assert/strict"
import { test } from "node:test"

import { NO_FILTERS, dayMark, matchesFilters, matchesStatus, optionsOf } from "./fuel-status.ts"

const row = (o) => ({
  plate_key: "70-1", plate: "70-1", truck_code: null, fleet: "A", plant: "P1",
  atms: { code: "W", label: null, raw: "W" }, gps: [{ source: "besttech" }], moved_km: 1, flag: null, reason: "", ...o,
})

test("empty filters keep every row", () => {
  assert.equal(matchesFilters(row({}), NO_FILTERS), true)
})

test("fleet, plant, box and ATMS filters", () => {
  const r = row({})
  assert.equal(matchesFilters(r, { ...NO_FILTERS, fleet: "B" }), false)
  assert.equal(matchesFilters(r, { ...NO_FILTERS, plant: "P1" }), true)
  assert.equal(matchesFilters(r, { ...NO_FILTERS, box: "terminus" }), false)
  assert.equal(matchesFilters(r, { ...NO_FILTERS, box: "besttech" }), true)
  assert.equal(matchesFilters(r, { ...NO_FILTERS, box: "none" }), false)
  assert.equal(matchesFilters(row({ gps: [] }), { ...NO_FILTERS, box: "none" }), true)
  assert.equal(matchesFilters(r, { ...NO_FILTERS, atms: "W" }), true)
  assert.equal(matchesFilters(r, { ...NO_FILTERS, atms: "none" }), false)
  assert.equal(matchesFilters(row({ atms: null }), { ...NO_FILTERS, atms: "none" }), true)
})

test("options are counted and sorted by count", () => {
  const rows = [row({ fleet: "A" }), row({ fleet: "B" }), row({ fleet: "B" }), row({ fleet: null })]
  assert.deepEqual(optionsOf(rows, (r) => r.fleet), [{ value: "B", count: 2 }, { value: "A", count: 1 }])
})

test("streak filter and day marks", () => {
  const row = { plate_key: "71-0001", plate: "สบ.71-0001", truck_code: null, flag: "working_no_graph", streak: true }
  assert.equal(matchesStatus(row, "streak", ""), true)
  assert.equal(matchesStatus({ ...row, streak: false }, "streak", ""), false)
  assert.equal(matchesStatus({ ...row, streak: undefined }, "streak", ""), false)
  assert.equal(dayMark({ date: "2026-12-20", flag: "idle" }).text, "–")
  assert.equal(dayMark({ date: "2026-12-20", flag: null }).text, "✓")
  assert.equal(dayMark({ date: "2026-12-20", flag: "working_bad_sensor" }).label, "ลงวิ่งงาน เซนเซอร์เสีย")
})
