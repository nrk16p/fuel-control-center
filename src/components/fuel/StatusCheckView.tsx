"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type {
  CoverageVerdict,
  LastSeen,
  SourceSeries,
} from "@/lib/fuel-series";
import {
  FLAGGED,
  FLAG_LABEL,
  FLAG_TONE,
  NO_FILTERS,
  dayMark,
  matchesFilters,
  matchesStatus,
  optionsOf,
  type GpsBox,
  type RowFilters,
  type StatusCheck,
  type StatusFilter,
  type StatusRow,
} from "@/lib/fuel-status";
import type { FuelEvent } from "@/lib/fuel-types";
import { fmtDateKey, isDateKey, yesterdayKey } from "@/lib/thai-time";
import { COVERAGE_LABEL, SOURCE_LABEL } from "./labels";
import { NoDataBanner } from "./NoDataBanner";
import { SeriesChart } from "./SeriesChart";
import { useJson } from "./useJson";

type SeriesResponse = {
  plate: string;
  series: SourceSeries[];
  verdict: CoverageVerdict;
  lastSeen: LastSeen | null;
  events: FuelEvent[];
};

const FILTERS: StatusFilter[] = [
  "flagged",
  "streak",
  ...FLAGGED,
  "no_fuel_box",
  "ok",
  "all",
];
const field =
  "mt-1 block h-9 rounded-[12px] border border-line-input bg-surface px-2 text-[13px] text-ink";

const boxTone = (b: GpsBox) =>
  b.status === "ok"
    ? "text-forest-dark"
    : b.status === "stuck" || b.status === "no_sensor"
      ? "text-ink"
      : "text-clay";

/** เช็กกราฟน้ำมันของรถที่วิ่ง: รายการคันที่ติดป้าย + กดแถวดูกราฟที่กล่องส่งมาวันนั้น (docs/projects/fuel-status-check ใน mena-backend-services) */
export function StatusCheckView() {
  const params = useSearchParams();
  const router = useRouter();
  const asked = params.get("date") ?? "";
  const [yesterday] = useState(() => yesterdayKey(Date.now()));
  const date = isDateKey(asked) ? asked : yesterday;
  const [filter, setFilter] = useState<StatusFilter>(() =>
    FILTERS.includes(params.get("show") as StatusFilter)
      ? (params.get("show") as StatusFilter)
      : "flagged",
  );
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  const [extra, setExtra] = useState<RowFilters>(() => ({
    fleet: params.get("fleet") ?? "",
    plant: params.get("plant") ?? "",
    box: (["besttech", "terminus", "none"] as const).find((b) => b === params.get("box")) ?? "",
    atms: params.get("atms") ?? "",
  }));
  const [open, setOpen] = useState<string | null>(null);

  // ตัวกรองติดไปกับลิงก์ ส่งต่อให้คนอื่นแล้วเห็นแบบเดียวกัน
  const syncUrl = (next: { date?: string; show?: StatusFilter; q?: string; extra?: RowFilters }) => {
    const e = next.extra ?? extra;
    const p = new URLSearchParams();
    p.set("date", next.date ?? date);
    const show = next.show ?? filter;
    if (show !== "flagged") p.set("show", show);
    const q = (next.q ?? query).trim();
    if (q) p.set("q", q);
    for (const k of ["fleet", "plant", "box", "atms"] as const) if (e[k]) p.set(k, e[k]);
    router.replace(`/fuel-status?${p.toString()}`, { scroll: false });
  };
  const setShow = (f: StatusFilter) => {
    setFilter(f);
    syncUrl({ show: f });
  };
  const setOne = (k: keyof RowFilters, v: string) => {
    const e = { ...extra, [k]: v } as RowFilters;
    setExtra(e);
    syncUrl({ extra: e });
  };
  const clearAll = () => {
    setExtra(NO_FILTERS);
    setQuery("");
    setFilter("flagged");
    syncUrl({ extra: NO_FILTERS, q: "", show: "flagged" });
  };

  const data = useJson<StatusCheck>(`/api/fuel/status-check?date=${date}`);
  // ข้อมูลของวันที่เลือกเท่านั้น: โหลดพังจะไม่เอาเลขของวันก่อนมาโชว์ใต้หัววันที่ใหม่
  const current =
    !data.error && data.data?.date === date ? data.data : null;
  const rows = current?.rows ?? [];
  // ตัวเลขบนปุ่มผลนับตามฟลีท/แพลนท์/กล่อง/ATMS/คำค้นที่เลือกอยู่
  const base = rows.filter((r) => matchesFilters(r, extra) && matchesStatus(r, "all", query));
  const shown = base.filter((r) => matchesStatus(r, filter, ""));
  const countOf = (f: StatusFilter) => base.filter((r) => matchesStatus(r, f, "")).length;
  const narrowed = Object.values(extra).some(Boolean) || query.trim() !== "" || filter !== "flagged";
  const fleets = optionsOf(rows, (r) => r.fleet);
  const plants = optionsOf(rows, (r) => r.plant);
  const atmsCodes = optionsOf(rows, (r) => (r.atms ? `${r.atms.code}${r.atms.label ? ` ${r.atms.label}` : ""}` : null));
  const codeOf = (label: string) => rows.find((r) => r.atms && `${r.atms.code}${r.atms.label ? ` ${r.atms.label}` : ""}` === label)?.atms?.code ?? label;
  const boxCount = (b: RowFilters["box"]) => rows.filter((r) => matchesFilters(r, { ...NO_FILTERS, box: b })).length;

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 lg:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">
            เช็กกราฟน้ำมันรถที่วิ่ง
          </h1>
          <p className="mt-1 text-[13px] text-muted-ink">
            เทียบสถานะรถใน ATMS กับกราฟน้ำมันที่กล่อง Besttech / Terminus ส่งมา วันที่{" "}
            {fmtDateKey(date)}
          </p>
        </div>
        <div className="flex items-end gap-3">
          <Link
            href="/fueldetection"
            className="pb-2 text-[13px] text-muted-ink underline underline-offset-2"
          >
            ไปคิวตรวจน้ำมัน
          </Link>
          <label className="text-[12px] text-muted-ink">
            วันที่
            <input
              type="date"
              value={date}
              onChange={(e) =>
                e.target.value && syncUrl({ date: e.target.value })
              }
              className={field}
            />
          </label>
        </div>
      </header>

      {!data.loading && current?.atms.partial && (
        <p
          role="status"
          className="rounded-[14px] bg-butter/40 px-4 py-2 text-[13px] text-ink"
        >
          ATMS วันนั้นมี {current.atms.rows} แถว ปกติราว {current.atms.usual} แถว
          อาจยังกรอกสถานะไม่ครบ ป้าย &ldquo;ไม่มีสถานะใน ATMS&rdquo; จะเยอะเกินจริง
        </p>
      )}
      {!data.loading && current && current.gps.docs === 0 && (
        <p role="status" className="rounded-[14px] bg-butter/40 px-4 py-2 text-[13px] text-ink">
          วันนั้นยังไม่มีกราฟน้ำมันเข้ามา (งานดึงกราฟรันตอนตีสี่ครึ่งของวันถัดไป) ทุกคันที่ลงวิ่งงานจะขึ้นว่าไม่มีกราฟ
        </p>
      )}
      {!data.loading && current && current.gps.docs > 0 && (["besttech", "terminus"] as const).some((s) => current.gps[s] === 0) && (
        <p role="status" className="rounded-[14px] bg-clay/10 px-4 py-2 text-[13px] text-clay">
          วันนั้นไม่มีกราฟจาก {(["besttech", "terminus"] as const).filter((s) => current.gps[s] === 0).map((s) => SOURCE_LABEL[s]).join(" และ ")} เลยทั้งวัน
          รถที่ใช้กล่องนี้จะไปอยู่ในกลุ่ม &ldquo;ไม่เคยมีค่าน้ำมัน&rdquo; เพราะระบบไม่ได้รับกราฟ ไม่ใช่เพราะรถไม่มีเซนเซอร์
        </p>
      )}
      {data.error && (
        <p role="alert" className="flex flex-wrap items-center gap-3 text-[14px] text-clay">
          {data.error}
          <button
            type="button"
            onClick={data.reload}
            className="h-8 rounded-full border border-line-input px-3 text-[12px] text-ink hover:bg-cream"
          >
            ลองใหม่
          </button>
        </p>
      )}

      <section className="space-y-3 rounded-[22px] border border-line bg-surface p-4">
        <div className="flex flex-wrap items-end gap-3" role="group" aria-label="ตัวกรอง">
          <label className="text-[12px] text-muted-ink">
            ผล
            <select value={filter} onChange={(e) => setShow(e.target.value as StatusFilter)} className={`${field} w-44`}>
              {FILTERS.map((f) => (
                <option key={f} value={f}>
                  {f === "flagged" ? "ต้องตรวจ (ทุกแบบ)" : f === "streak" ? "ต้องตรวจ ติดกัน 3 วัน" : f === "all" ? "ทั้งหมด" : FLAG_LABEL[f]}
                  {current ? ` (${countOf(f)})` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[12px] text-muted-ink">
            ฟลีท
            <select value={extra.fleet} onChange={(e) => setOne("fleet", e.target.value)} className={`${field} w-32`}>
              <option value="">ทุกฟลีท</option>
              {extra.fleet && !fleets.some((o) => o.value === extra.fleet) && <option value={extra.fleet}>{extra.fleet}</option>}
              {fleets.map((o) => (
                <option key={o.value} value={o.value}>{o.value} ({o.count})</option>
              ))}
            </select>
          </label>
          <label className="text-[12px] text-muted-ink">
            แพลนท์
            <select value={extra.plant} onChange={(e) => setOne("plant", e.target.value)} className={`${field} w-36`}>
              <option value="">ทุกแพลนท์</option>
              {extra.plant && !plants.some((o) => o.value === extra.plant) && <option value={extra.plant}>{extra.plant}</option>}
              {plants.map((o) => (
                <option key={o.value} value={o.value}>{o.value} ({o.count})</option>
              ))}
            </select>
          </label>
          <label className="text-[12px] text-muted-ink">
            กล่อง GPS
            <select value={extra.box} onChange={(e) => setOne("box", e.target.value)} className={`${field} w-32`}>
              <option value="">ทุกกล่อง</option>
              <option value="besttech">{SOURCE_LABEL.besttech} ({boxCount("besttech")})</option>
              <option value="terminus">{SOURCE_LABEL.terminus} ({boxCount("terminus")})</option>
              <option value="none">ไม่มีกล่อง ({boxCount("none")})</option>
            </select>
          </label>
          <label className="text-[12px] text-muted-ink">
            สถานะ ATMS
            <select value={extra.atms} onChange={(e) => setOne("atms", e.target.value)} className={`${field} w-40`}>
              <option value="">ทุกสถานะ</option>
              <option value="none">ไม่มีแถวใน ATMS ({rows.filter((r) => !r.atms).length})</option>
              {atmsCodes.map((o) => (
                <option key={o.value} value={codeOf(o.value)}>{o.value} ({o.count})</option>
              ))}
            </select>
          </label>
          <label className="text-[12px] text-muted-ink">
            ค้นทะเบียน / เบอร์รถ
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onBlur={() => syncUrl({})}
              placeholder="เช่น 71-8635, ME152"
              className={`${field} w-40`}
            />
          </label>
          {narrowed && (
            <button
              type="button"
              onClick={clearAll}
              className="h-9 rounded-full border border-line-input px-3 text-[12px] text-ink hover:bg-cream"
            >
              ล้างตัวกรอง
            </button>
          )}
          {current && (
            <p className="pb-2 text-[12px] text-muted-ink" aria-live="polite">
              แสดง {shown.length} จาก {rows.length} คัน
            </p>
          )}
        </div>

        {data.loading ? (
          <div className="h-60 animate-pulse rounded-[14px] bg-line" />
        ) : !current ? null : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="text-muted-ink">
                <tr>
                  <th className="py-2 pr-3 font-medium">ทะเบียน</th>
                  <th className="py-2 pr-3 font-medium">ผล</th>
                  <th className="py-2 pr-3 font-medium" title="ผลของ 3 วันล่าสุด เก่าไปใหม่">3 วัน <span className="font-normal">(เก่า → ใหม่)</span></th>
                  <th className="py-2 pr-3 font-medium">สถานะ ATMS</th>
                  <th className="py-2 pr-3 font-medium">กล่อง GPS</th>
                  <th className="py-2 pr-3 font-medium">ฟลีท / แพลนท์</th>
                  <th className="py-2 font-medium text-right">วิ่ง</th>
                </tr>
              </thead>
              <tbody className="text-ink">
                {shown.map((r) => (
                  <Fragment key={r.plate_key}>
                    <tr
                      className={`cursor-pointer border-t border-line hover:bg-cream ${open === r.plate_key ? "bg-cream" : ""}`}
                      onClick={() =>
                        setOpen(open === r.plate_key ? null : r.plate_key)
                      }
                    >
                      <td className="py-2 pr-3">
                        <button
                          type="button"
                          aria-expanded={open === r.plate_key}
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpen(open === r.plate_key ? null : r.plate_key);
                          }}
                          className="whitespace-nowrap text-left font-medium underline-offset-2 hover:underline"
                        >
                          {r.plate}
                        </button>
                        <div className="text-[12px] text-muted-ink">
                          {r.truck_code ?? "–"}
                        </div>
                      </td>
                      <td className="py-2 pr-3">
                        <span
                          className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] ${FLAG_TONE[r.flag ?? "ok"]}`}
                        >
                          {FLAG_LABEL[r.flag ?? "ok"]}
                        </span>
                        {r.streak && (
                          <span className="ml-1 inline-block whitespace-nowrap rounded-full bg-clay px-2 py-0.5 text-[12px] text-cream">
                            ติดกัน 3 วัน
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        {r.history?.length ? (
                          <span className="inline-flex gap-1" aria-label={r.history.map((m) => `${fmtDateKey(m.date)} ${dayMark(m).label}`).join(", ")}>
                            {r.history.map((m) => {
                              const k = dayMark(m);
                              return (
                                <span
                                  key={m.date}
                                  title={`${fmtDateKey(m.date)} ${k.label}`}
                                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[12px] ${k.tone}`}
                                >
                                  {k.text}
                                </span>
                              );
                            })}
                          </span>
                        ) : (
                          <span className="text-muted-ink">–</span>
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        {r.atms ? (
                          `${r.atms.code}${r.atms.label ? ` ${r.atms.label}` : ""}`
                        ) : (
                          <span className="text-muted-ink">ไม่มีแถว</span>
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        {r.gps.length === 0 ? (
                          <span className="text-muted-ink">ไม่มีกล่อง</span>
                        ) : (
                          r.gps.map((b) => (
                            <div key={b.source} className={boxTone(b)}>
                              {SOURCE_LABEL[b.source]} ·{" "}
                              {COVERAGE_LABEL[b.status]}
                            </div>
                          ))
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        {[r.fleet, r.plant].filter(Boolean).join(" / ") || "–"}
                      </td>
                      <td className="py-2 text-right tabular-nums whitespace-nowrap">
                        {r.moved_km.toFixed(1)} กม.
                      </td>
                    </tr>
                    {open === r.plate_key && (
                      <tr>
                        <td
                          colSpan={7}
                          className="border-t border-line bg-cream/50 p-3"
                        >
                          <RowDetail row={r} date={date} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
            {shown.length === 0 && (
              <p className="py-4 text-[13px] text-muted-ink">
                {narrowed ? "ไม่มีคันที่ตรงกับตัวกรอง" : "ไม่มีคันในกลุ่มนี้"}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

/** กางแถว: เหตุผล + ตัวเลขแต่ละกล่อง + กราฟที่กล่องส่งมาวันนั้น */
function RowDetail({ row, date }: { row: StatusRow; date: string }) {
  const series = useJson<SeriesResponse>(
    `/api/fuel/series?${new URLSearchParams({ plate: row.plate, from: date, to: date })}`,
  );
  const truckLink = `/fueldetection?${new URLSearchParams({ tab: "truck", plate: row.plate, from: date, to: date })}`;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-[14px] text-ink">{row.reason}</p>
        <Link
          href={truckLink}
          className="text-[13px] text-forest underline underline-offset-2"
        >
          เปิดในหน้ารายคัน
        </Link>
      </div>
      {row.gps.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full max-w-3xl text-left text-[12px]">
            <thead className="text-muted-ink">
              <tr>
                <th className="py-1 pr-3 font-medium">กล่อง</th>
                <th className="py-1 pr-3 font-medium">สภาพ</th>
                <th className="py-1 pr-3 font-medium text-right">นาทีที่มีข้อมูล</th>
                <th className="py-1 pr-3 font-medium text-right">ค่าน้ำมันใช้ได้</th>
                <th className="py-1 pr-3 font-medium text-right">ขาดนานสุด</th>
                <th className="py-1 pr-3 font-medium">ข้อมูลแรก – สุดท้าย</th>
                <th className="py-1 font-medium text-right">วิ่ง</th>
              </tr>
            </thead>
            <tbody className="tabular-nums text-ink">
              {row.gps.map((b) => (
                <tr key={b.source} className="border-t border-line">
                  <td className="py-1 pr-3">{SOURCE_LABEL[b.source]}</td>
                  <td className={`py-1 pr-3 ${boxTone(b)}`}>
                    {COVERAGE_LABEL[b.status]}
                  </td>
                  <td className="py-1 pr-3 text-right">{b.minutes}</td>
                  <td className="py-1 pr-3 text-right">
                    {Math.round(b.fuel_valid_share * 100)}%
                  </td>
                  <td className="py-1 pr-3 text-right">
                    {b.max_gap_min == null ? "–" : `${b.max_gap_min} นาที`}
                  </td>
                  <td className="py-1 pr-3">
                    {b.first && b.last ? `${b.first} – ${b.last}` : "–"}
                  </td>
                  <td className="py-1 text-right">
                    {b.moved_km.toFixed(1)} กม.
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {series.error && <p className="text-[13px] text-clay">{series.error}</p>}
      {series.loading && (
        <div className="h-[320px] animate-pulse rounded-[22px] bg-line" />
      )}
      {series.data && !series.loading && (
        <>
          <NoDataBanner
            verdict={series.data.verdict}
            lastSeen={series.data.lastSeen}
          />
          {series.data.series.map((s) => (
            <SeriesChart
              key={s.source}
              series={s}
              events={series.data?.events ?? []}
              height={320}
              title={`${series.data?.plate} · ${SOURCE_LABEL[s.source]}`}
            />
          ))}
        </>
      )}
    </div>
  );
}
