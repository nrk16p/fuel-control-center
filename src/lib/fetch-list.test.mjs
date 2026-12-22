import assert from "node:assert/strict"
import { afterEach, test } from "node:test"

import { apiErrorText, errorText, fetchJson, fetchList } from "./fetch-list.ts"

const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })
const respond = (status, body) => {
  globalThis.fetch = async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status })
}

test("a list comes back as is", async () => {
  respond(200, [{ a: 1 }])
  assert.deepEqual(await fetchList("/api/x"), [{ a: 1 }])
})

test("a 500 with a Thai {error} throws the server's words instead of reaching .map", async () => {
  respond(500, { error: "ช่วงวันที่ไม่ถูกต้อง" })
  await assert.rejects(fetchList("/api/x"), /ช่วงวันที่ไม่ถูกต้อง/)
})

test("a 500 with an English {error} shows the Thai refresh hint instead", async () => {
  respond(500, { error: "Failed to fetch overspeed" })
  await assert.rejects(fetchList("/api/x"), (e) => /\(500\) ลองรีเฟรชอีกครั้ง/.test(e.message) && !/Failed/.test(e.message))
})

test("a 504 HTML page throws a readable message", async () => {
  respond(504, "<html>Gateway Timeout</html>")
  await assert.rejects(fetchList("/api/x"), /\(504\)/)
})

test("200 with an object where a list was expected throws", async () => {
  respond(200, { rows: [] })
  await assert.rejects(fetchList("/api/x"), /ไม่ใช่รายการ/)
})

test("fetchJson accepts objects but not unreadable bodies", async () => {
  respond(200, { ok: 1 })
  assert.deepEqual(await fetchJson("/api/x"), { ok: 1 })
  respond(200, "not json")
  await assert.rejects(fetchJson("/api/x"), /อ่านไม่ออก/)
})

test("error text: aborts are ignored, others are shown", () => {
  assert.equal(errorText(new DOMException("x", "AbortError")), null)
  assert.equal(errorText(new Error("boom")), "boom")
  assert.match(apiErrorText(null, 502), /502/)
})
