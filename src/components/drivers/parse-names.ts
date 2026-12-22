/**
 * แยกรายชื่อที่วางมาจาก Excel / LINE: หนึ่งบรรทัด (หรือคั่นด้วย ,) = หนึ่งคน
 * ช่องว่างหรือ tab ระหว่างชื่อ-นามสกุลรวมเป็นเว้นวรรคเดียว ตัดบรรทัดว่างและชื่อซ้ำทิ้ง
 */
export function parseNames(value: string): string[] {
  const names = value
    .split(/[\r\n,]+/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean)
  return [...new Set(names)]
}
