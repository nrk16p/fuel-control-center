import assert from "node:assert/strict"
import { test } from "node:test"

import { parseDDMMYYYY, toDateFromThai } from "./dt-th.ts"

test("parseDDMMYYYY accepts real dates", () => {
  assert.deepEqual(parseDDMMYYYY("01/12/2025"), { dd: 1, mm: 12, yyyy: 2025 })
  assert.deepEqual(parseDDMMYYYY("29/02/2024"), { dd: 29, mm: 2, yyyy: 2024 })
})

test("parseDDMMYYYY rejects rollovers and wild years", () => {
  assert.equal(parseDDMMYYYY("32/13/2025"), null)
  assert.equal(parseDDMMYYYY("31/02/2025"), null)
  assert.equal(parseDDMMYYYY("29/02/2025"), null)
  assert.equal(parseDDMMYYYY("01/01/1000"), null)
  assert.equal(parseDDMMYYYY("31/12/9999"), null)
  assert.equal(parseDDMMYYYY("1.5/01/2025"), null)
})

test("toDateFromThai is Bangkok time and rejects bad times", () => {
  assert.equal(toDateFromThai("01/12/2025", "00:21:49").toISOString(), "2025-11-30T17:21:49.000Z")
  assert.equal(toDateFromThai("01/12/2025", "-"), null)
  assert.equal(toDateFromThai("01/12/2025", "3x:00"), null)
  assert.equal(toDateFromThai("01/12/2025", "").toISOString(), "2025-11-30T17:00:00.000Z")
})
