import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import EngineonDetailClient from "@/components/engineon/EngineonDetailClient";
import BesttechLiveDetail from "@/components/engineon/BesttechLiveDetail";
import clientPromise from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Fallback only when the request carries no host header
const PROD_DOMAIN = "https://fuel-control-center.vercel.app";

interface RawEngineonData {
  _id: string;
  date: string;
  count_records: number;
  total_engine_on_hr: number;
  total_engine_on_min: number;
  version_type: string;
  ทะเบียนพาหนะ: string;
  สถานที่?: string;
  start_time?: string;
  end_time?: string;
  lat?: number;
  lng?: number;
  event_id?: number;
  nearest_plant?: string | null;
}

export default async function EngineonDetailPage(props: {
  params: Promise<{ detail: string }> | { detail: string };
}) {
  const { params } = props;
  const resolved = await Promise.resolve(params);
  const id = resolved.detail;

  console.log("🟢 [EngineonDetailPage] param:", id);

  if (!id) return notFound();

  // Besttech trucks keep no event rows — the page computes them live from the Besttech API
  if (await isBesttechDay(id)) return <BesttechLiveDetail id={id} />;

  // Absolute URL for SSR, on this same deployment (preview/local read their own route)
  const apiUrl = `${await baseUrl()}/api/raw-engineon?id=${encodeURIComponent(id)}`;
  console.log("🌐 Fetching:", apiUrl);

  try {
    const res = await fetch(apiUrl, {
      cache: "no-store",
      // ✅ Optional but recommended to prevent edge caching
      headers: { "Cache-Control": "no-cache" },
    });

    console.log("🔵 Fetch status:", res.status);

    // 404 = no raw rows for this truck/day (e.g. a ticket-only row) — not an error
    if (res.status === 404) return <DetailMessage text="ไม่มีข้อมูลติดเครื่องของรถคันนี้วันนั้น" />;

    if (!res.ok) {
      console.error("❌ API returned non-OK response:", res.status);
      return <DetailMessage text="โหลดข้อมูลไม่สำเร็จ ลองรีเฟรชอีกครั้ง" error />;
    }

    const payload = await res.json();
    const events: RawEngineonData[] = Array.isArray(payload)
      ? payload
      : payload
      ? [payload]
      : [];

    console.log("✅ Events count:", events.length);

    if (!events.length) {
      console.warn("⚠️ No events found for", id);
      return <DetailMessage text="ไม่มีข้อมูลติดเครื่องของรถคันนี้วันนั้น" />;
    }

    const sorted = [...events].sort((a, b) => {
      const getSuffix = (s: string) =>
        parseInt(s.split("_").pop() || "0", 10);
      return getSuffix(b._id) - getSuffix(a._id);
    });

    return <EngineonDetailClient events={sorted} sourceLabel={sorted[0].version_type || "v2"} />;
  } catch (err) {
    console.error("❌ Fetch failed:", err);
    return <DetailMessage text="โหลดข้อมูลไม่สำเร็จ ลองรีเฟรชอีกครั้ง" error />;
  }
}

function DetailMessage({ text, error = false }: { text: string; error?: boolean }) {
  return (
    <div className="p-8 text-center space-y-3">
      <p className={error ? "text-red-600" : "text-muted-foreground"}>{text}</p>
      <Link href="/engineon" className="text-sm text-primary underline">
        กลับไปหน้ารายการติดเครื่อง
      </Link>
    </div>
  );
}

async function baseUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return PROD_DOMAIN;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const proto = h.get("x-forwarded-proto") ?? (local ? "http" : "https");
  return `${proto}://${host}`;
}

async function isBesttechDay(id: string): Promise<boolean> {
  try {
    const doc = await (await clientPromise)
      .db("analytics")
      .collection<{ _id: string; version_type?: string }>("summary_engineon")
      .findOne({ _id: id.replace(/_d\d+$/, "") }, { projection: { version_type: 1 } });
    return doc?.version_type === "besttech";
  } catch (err) {
    console.error("summary lookup failed:", err);
    return false;
  }
}
