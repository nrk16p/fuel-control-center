import { test } from "node:test"
import assert from "node:assert/strict"
import { parseNames } from "./parse-names.ts"

test("parseNames: หนึ่งบรรทัดหนึ่งคน ไม่เอานามสกุลไปต่อกับชื่อคนถัดไป", () => {
  assert.deepEqual(parseNames("สมชาย ใจดี\r\nสมศรี มีสุข\n"), ["สมชาย ใจดี", "สมศรี มีสุข"])
})

test("parseNames: tab / เว้นวรรคหลายช่องรวมเป็นช่องเดียว", () => {
  assert.deepEqual(parseNames("สมชาย\tใจดี\nสมศรี   มีสุข"), ["สมชาย ใจดี", "สมศรี มีสุข"])
})

test("parseNames: ตัดบรรทัดว่างและชื่อซ้ำ, คั่นด้วย , ได้", () => {
  assert.deepEqual(parseNames("\n สมชาย ใจดี ,สมชาย ใจดี\n\n,สมศรี มีสุข"), ["สมชาย ใจดี", "สมศรี มีสุข"])
  assert.deepEqual(parseNames("   \n"), [])
})
