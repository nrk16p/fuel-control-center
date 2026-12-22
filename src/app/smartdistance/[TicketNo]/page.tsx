"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useParams } from "next/navigation"
import dynamic from "next/dynamic"
import type { Map as LeafletMap } from "leaflet"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { apiErrorText, errorText } from "@/lib/fetch-list"
import "leaflet/dist/leaflet.css"

/* ===============================
   Dynamic Leaflet Components
================================ */
const MapContainer = dynamic(
  () => import("react-leaflet").then(m => m.MapContainer),
  { ssr: false }
)
const TileLayer = dynamic(
  () => import("react-leaflet").then(m => m.TileLayer),
  { ssr: false }
)
const Polyline = dynamic(
  () => import("react-leaflet").then(m => m.Polyline),
  { ssr: false }
)
const Marker = dynamic(
  () => import("react-leaflet").then(m => m.Marker),
  { ssr: false }
)
const Circle = dynamic(
  () => import("react-leaflet").then(m => m.Circle),
  { ssr: false }
)
// ฟัง zoomend จากในแผนที่เอง (mapRef ยังว่างตอน mount เพราะแผนที่ขึ้นหลังโหลดข้อมูล)
const ZoomWatcher = dynamic(
  () =>
    import("react-leaflet").then(m => {
      function ZoomWatcher({ onZoom }: { onZoom: (z: number) => void }) {
        const map = m.useMapEvents({ zoomend: () => onZoom(map.getZoom()) })
        return null
      }
      return ZoomWatcher
    }),
  { ssr: false }
)

/* ===============================
   Types
================================ */
type GeoFeature = {
  geometry: {
    type: "LineString"
    coordinates: number[][]
  }
  properties: {
    plant?: [number, number] // [lng, lat]
    site?: [number, number] // [lng, lat]
    timestamps?: string[]
  }
}

type GeoJSONData = {
  type: "FeatureCollection"
  features: GeoFeature[]
}

/* ===============================
   Helpers
================================ */
function fmtTime(ts?: string) {
  if (!ts) return "-"
  const d = new Date(ts)
  return Number.isNaN(d.getTime())
    ? ts
    : d.toLocaleString("th-TH", { hour12: false })
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

/* ===============================
   Page
================================ */
export default function SmartDistanceMapPage() {
  const { TicketNo } = useParams<{ TicketNo: string }>()

  const [geojson, setGeojson] = useState<GeoJSONData | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)

  const [showP2S, setShowP2S] = useState(true)
  const [showS2P, setShowS2P] = useState(true)

  const [zoom, setZoom] = useState(13)

  const [cursor, setCursor] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speedMs, setSpeedMs] = useState(800)

  const mapRef = useRef<LeafletMap | null>(null)
  const [L, setL] = useState<any>(null)

  /* ---------- Load Leaflet + plugin ---------- */
  useEffect(() => {
    let mounted = true
    async function load() {
      if (typeof window === "undefined") return
      const Lmod = (await import("leaflet")).default
      await import("leaflet-textpath")
      if (mounted) setL(() => Lmod)
    }
    load()
    return () => {
      mounted = false
    }
  }, [])

  /* ---------- Fetch geo data ---------- */
  useEffect(() => {
    setLoading(true)
    setGeojson(null)
    setLoadError(null)
    setNotFound(false)
    setCursor(0)
    setPlaying(false)

    const controller = new AbortController()
    fetch(`/api/raw-smartdistance?TicketNo=${encodeURIComponent(TicketNo)}`, { signal: controller.signal })
      .then(async r => {
        const body: unknown = await r.json().catch(() => null)
        if (r.status === 404) {
          setNotFound(true)
          return
        }
        if (!r.ok || body === null) throw new Error(apiErrorText(body, r.status))
        setGeojson(body as GeoJSONData)
      })
      .then(() => setLoading(false))
      .catch(err => {
        const msg = errorText(err)
        if (msg === null) return
        setLoadError(msg)
        setLoading(false)
      })
    return () => controller.abort()
  }, [TicketNo])

  const feature = geojson?.features?.[0]
  const coords = useMemo(() => feature?.geometry.coordinates ?? [], [feature])
  const plant = feature?.properties.plant
  const site = feature?.properties.site
  const timestamps = feature?.properties.timestamps ?? []

  useEffect(() => {
    if (!coords.length) return
    setCursor(c => clamp(c, 0, coords.length - 1))
  }, [coords.length])

  /* ---------- Center ---------- */
  const center = useMemo<[number, number]>(() => {
    if (!coords.length) return [13.7, 100.6]
    const mid = coords[Math.floor(coords.length / 2)]
    return [mid[1], mid[0]]
  }, [coords])

  /* ---------- Split route ---------- */
  // จุดกลับรถ = จุด GPS ที่ใกล้ไซต์ที่สุด (ถ้าไม่มีพิกัดไซต์ค่อยใช้กึ่งกลาง)
  const splitIndex = useMemo(() => {
    if (!coords.length) return 0
    if (!site || !Number.isFinite(site[0]) || !Number.isFinite(site[1])) {
      return Math.floor(coords.length / 2)
    }
    let best = 0
    let bestD = Infinity
    coords.forEach((c, i) => {
      const d = (c[0] - site[0]) ** 2 + (c[1] - site[1]) ** 2
      if (d < bestD) {
        bestD = d
        best = i
      }
    })
    return best
  }, [coords, site])
  // สองเส้นใช้จุดกลับรถร่วมกัน เส้นจะได้ไม่ขาดตรงรอยต่อ
  const p2s = useMemo(() => coords.slice(0, splitIndex + 1), [coords, splitIndex])
  const s2p = useMemo(() => coords.slice(splitIndex), [coords, splitIndex])

  const activeP2S = useMemo(
    () => p2s.slice(0, clamp(cursor + 1, 0, p2s.length)),
    [p2s, cursor]
  )

  const activeS2P = useMemo(() => {
    const rel = cursor - splitIndex
    if (rel < 0) return []
    return s2p.slice(0, clamp(rel + 1, 0, s2p.length))
  }, [s2p, cursor, splitIndex])

  /* ---------- Current position ---------- */
  const currentPosition = useMemo<[number, number] | null>(() => {
    if (!coords[cursor]) return null
    const [lng, lat] = coords[cursor]
    return [lat, lng]
  }, [coords, cursor])

  /* ---------- Playback ---------- */
  useEffect(() => {
    if (!playing || coords.length < 2) return
    const id = window.setInterval(() => {
      setCursor(c => (c >= coords.length - 1 ? c : c + 1))
    }, speedMs)
    return () => clearInterval(id)
  }, [playing, coords.length, speedMs])

  /* ---------- Arrow helper ---------- */
  const applyArrow = (polyline: any, color: string) => {
    if (!L || zoom < 12 || typeof polyline.setText !== "function") return
    polyline.setText(null)
    polyline.setText(" ▶ ", {
      repeat: true,
      offset: 12,
      attributes: {
        fill: color,
        "font-size": "14px",
        "font-weight": "bold",
      },
    })
  }

  /* ---------- Icons ---------- */
  const makeIcon = (emoji: string) =>
    L?.divIcon({
      html: emoji,
      className: "",
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    })

  const plantIcon = useMemo(() => makeIcon("🏭"), [L])
  const siteIcon = useMemo(() => makeIcon("📍"), [L])
  const truckIcon = useMemo(() => makeIcon("🚚"), [L])

  // เปลี่ยน key เมื่อซูมข้ามระดับ 12 ให้เส้นถูกสร้างใหม่ ลูกศรจะได้ซ่อน/แสดงตามซูม
  const arrowKey = zoom >= 12 ? "arrow" : "plain"

  /* ===============================
     Render
================================ */
  return (
    <div className="p-6 space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <CardTitle>🗺️ Smart Distance – {TicketNo}</CardTitle>

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={showP2S ? "default" : "outline"}
              onClick={() => setShowP2S(v => !v)}
            >
              Plant → Site
            </Button>
            <Button
              size="sm"
              variant={showS2P ? "default" : "outline"}
              onClick={() => setShowS2P(v => !v)}
            >
              Site → Plant
            </Button>
            <Button
              size="sm"
              variant={playing ? "default" : "outline"}
              onClick={() => setPlaying(p => !p)}
              disabled={!coords.length}
            >
              {playing ? "⏸ Pause" : "▶️ Play"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setPlaying(false)
                setCursor(0)
              }}
              disabled={!coords.length}
            >
              ⟲ Reset
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="text-gray-500">กำลังโหลดแผนที่…</div>
          ) : loadError ? (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>
          ) : notFound || !feature ? (
            <div className="text-gray-500">ตั๋วนี้ยังไม่มีเส้นทาง GPS</div>
          ) : (
            <>
              {/* ---------- Timeline ---------- */}
              <div className="mb-4 space-y-2">
                <div className="text-xs text-gray-600">
                  <b>Start:</b> {fmtTime(timestamps[0])} •{" "}
                  <b>Now:</b> {fmtTime(timestamps[cursor])} •{" "}
                  <b>End:</b> {fmtTime(timestamps[timestamps.length - 1])}
                </div>

                <input
                  type="range"
                  min={0}
                  max={Math.max(0, coords.length - 1)}
                  value={cursor}
                  onChange={e => {
                    setPlaying(false)
                    setCursor(Number(e.target.value))
                  }}
                  className="w-full"
                />
              </div>

              {/* ---------- Map ---------- */}
              <MapContainer
                ref={mapRef}
                center={center}
                zoom={zoom}
                style={{ height: "70vh", width: "100%" }}
              >
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                <ZoomWatcher onZoom={setZoom} />

                {L && showP2S && activeP2S.length > 1 && (
                  <Polyline
                    key={`p2s-${arrowKey}`}
                    positions={activeP2S.map(([lng, lat]) => [lat, lng])}
                    pathOptions={{ color: "#2563eb", weight: 5 }}
                    eventHandlers={{ add: e => applyArrow(e.target, "#2563eb") }}
                  />
                )}

                {L && showS2P && activeS2P.length > 1 && (
                  <Polyline
                    key={`s2p-${arrowKey}`}
                    positions={activeS2P.map(([lng, lat]) => [lat, lng])}
                    pathOptions={{
                      color: "#16a34a",
                      weight: 5,
                      dashArray: "6 6",
                    }}
                    eventHandlers={{ add: e => applyArrow(e.target, "#16a34a") }}
                  />
                )}

                {currentPosition && truckIcon && (
                  <Marker position={currentPosition} icon={truckIcon} />
                )}

                {plant && plantIcon && (
                  <>
                    <Marker position={[plant[1], plant[0]]} icon={plantIcon} />
                    <Circle center={[plant[1], plant[0]]} radius={200} />
                  </>
                )}

                {site && siteIcon && (
                  <>
                    <Marker position={[site[1], site[0]]} icon={siteIcon} />
                    <Circle center={[site[1], site[0]]} radius={200} />
                  </>
                )}
              </MapContainer>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
