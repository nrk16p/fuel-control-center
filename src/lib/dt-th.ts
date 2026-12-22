// src/lib/dt-th.ts
// Parse Thai date string: "01/12/2025" + time "00:21:49" -> Date (Asia/Bangkok → UTC timestamp)

export function parseDDMMYYYY(dateStr: string) {
  const [dd, mm, yyyy] = dateStr.split("/").map(Number)
  if (!dd || !mm || !yyyy) return null
  if (![dd, mm, yyyy].every(Number.isInteger)) return null
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31 || yyyy < 2000 || yyyy > 2100) return null
  // 31/02 etc. would roll over into the next month
  const check = new Date(Date.UTC(yyyy, mm - 1, dd))
  if (check.getUTCDate() !== dd || check.getUTCMonth() !== mm - 1) return null
  return { dd, mm, yyyy }
}

export function parseTimeHMS(timeStr: string) {
  const parts = (timeStr || "").split(":").map(Number)
  const h = parts[0] ?? 0
  const m = parts[1] ?? 0
  const s = parts[2] ?? 0
  return { h, m, s }
}

/**
 * Convert Thai date/time (Asia/Bangkok) to a Date whose timestamp is correct in UTC.
 * This prevents +7h shift when comparing with start_ts / end_ts in DB.
 */
export function toDateFromThai(dateStr: string, timeStr: string) {
  const d = parseDDMMYYYY(dateStr)
  if (!d) return null
  const t = parseTimeHMS(timeStr)
  if (![t.h, t.m, t.s].every(Number.isFinite)) return null

  // Thailand is UTC+7 → convert to UTC by subtracting 7 hours
  const TH_OFFSET_HOURS = 7

  const utcMs = Date.UTC(
    d.yyyy,
    d.mm - 1,
    d.dd,
    t.h - TH_OFFSET_HOURS,
    t.m,
    t.s,
    0
  )

  if (Number.isNaN(utcMs)) return null
  return new Date(utcMs)
}

export function overlap(aStart: number, aEnd: number, bStart: number, bEnd: number) {
  return aStart <= bEnd && bStart <= aEnd
}
