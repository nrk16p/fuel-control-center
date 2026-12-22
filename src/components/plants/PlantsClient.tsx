"use client"

import { useEffect, useMemo, useState } from "react"
import { errorText, fetchList } from "@/lib/fetch-list"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

/* ================= Types ================= */
export interface Plant {
  _id: string
  client: string
  plant_code: string
  Latitude: number
  Longitude: number
}

/* ================= Config ================= */
const PAGE_SIZE = 20        // 🔒 FIXED 20 ROWS
const ROW_HEIGHT = "h-10"   // row height
const emptyForm = { client: "", plant_code: "", Latitude: "", Longitude: "" }

export default function PlantsClient() {
  const [plants, setPlants] = useState<Plant[]>([])
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Plant | null>(null)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  // 🔍 filters
  const [search, setSearch] = useState("")
  const [clientFilter, setClientFilter] = useState("all")

  // 📄 pagination
  const [page, setPage] = useState(1)
  const [loadError, setLoadError] = useState<string | null>(null)

  // 📝 form
  const [form, setForm] = useState(emptyForm)

  /* ================= Fetch ================= */
  const loadPlants = async () => {
    try {
      setPlants(await fetchList<Plant>("/api/plants"))
      setLoadError(null)
    } catch (err) {
      setLoadError(errorText(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPlants()
  }, [])

  /* ================= Client list ================= */
  const clients = useMemo(
    () => Array.from(new Set(plants.map((p) => p.client))).sort(),
    [plants]
  )

  /* ================= Summary ================= */
  const summaryByClient = useMemo(() => {
    const map: Record<string, number> = {}
    plants.forEach((p) => {
      map[p.client] = (map[p.client] || 0) + 1
    })
    return map
  }, [plants])

  /* ================= Filter ================= */
  // กลับหน้า 1 เมื่อเปลี่ยนคำค้นหรือลูกค้า (เดิมเรียก setPage ระหว่าง render)
  useEffect(() => {
    setPage(1)
  }, [search, clientFilter])

  const filteredPlants = useMemo(() => {
    return plants.filter((p) => {
      const matchClient =
        clientFilter === "all" || p.client === clientFilter

      const matchSearch =
        (p.client ?? "").toLowerCase().includes(search.toLowerCase()) ||
        (p.plant_code ?? "").toLowerCase().includes(search.toLowerCase())

      return matchClient && matchSearch
    })
  }, [plants, search, clientFilter])

  /* ================= Pagination ================= */
  const totalPages = Math.max(
    1,
    Math.ceil(filteredPlants.length / PAGE_SIZE)
  )

  // ลบแถวสุดท้ายของหน้าท้าย ๆ แล้วหน้าหายไป — ถอยกลับมาหน้าที่ยังมีข้อมูล
  useEffect(() => {
    setPage((p) => Math.min(p, totalPages))
  }, [totalPages])

  const paginatedPlants = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredPlants.slice(start, start + PAGE_SIZE)
  }, [filteredPlants, page])

  const emptyRowCount = PAGE_SIZE - paginatedPlants.length

  /* ================= Save ================= */
  const handleSave = async () => {
    if (saving) return
    const lat = Number(form.Latitude)
    const lng = Number(form.Longitude)
    // ช่องว่างกลายเป็น 0 แล้วแพลนท์ไปโผล่กลางทะเล — ไม่ให้บันทึก
    if (!form.client.trim() || !form.plant_code.trim()) {
      alert("กรอกลูกค้าและรหัสแพลนท์ก่อนบันทึก")
      return
    }
    if (form.Latitude.trim() === "" || form.Longitude.trim() === "" || !Number.isFinite(lat) || !Number.isFinite(lng)
      || lat < 5 || lat > 21 || lng < 97 || lng > 106) {
      alert("พิกัดไม่ถูกต้อง: Latitude ต้องอยู่ราว 5–21 และ Longitude ราว 97–106 (ในประเทศไทย)")
      return
    }
    const payload = {
      client: form.client.trim(),
      plant_code: form.plant_code.trim(),
      Latitude: lat,
      Longitude: lng,
    }

    setSaving(true)
    try {
      const res = await fetch("/api/plants", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editing ? { _id: editing._id, ...payload } : payload
        ),
      })
      if (res.status === 401) {
        alert("หมดเวลาเข้าระบบ เข้าสู่ระบบใหม่แล้วลองอีกครั้ง")
        return
      }
      if (res.status === 409) {
        alert(`มีแพลนท์ ${payload.plant_code} ของ ${payload.client} อยู่แล้ว`)
        return
      }
      if (res.status === 404) {
        alert("ไม่เจอแพลนท์นี้แล้ว อาจมีคนลบไปก่อน ลองโหลดหน้าใหม่")
        return
      }
      if (!res.ok) {
        alert(`บันทึกไม่สำเร็จ (${res.status}) ข้อมูลยังไม่ถูกเปลี่ยน`)
        return
      }
    } catch {
      alert("บันทึกไม่สำเร็จ เชื่อมต่อเซิร์ฟเวอร์ไม่ได้")
      return
    } finally {
      setSaving(false)
    }

    closeDialog()
    loadPlants()
  }

  /* ================= Dialog ================= */
  // ล้างค่าทุกครั้งที่ปิด ไม่งั้นกด Add ต่อจาก Edit แล้วจะไปทับแพลนท์เดิม
  const closeDialog = () => {
    setOpen(false)
    setEditing(null)
    setForm(emptyForm)
  }

  const openAdd = () => {
    setEditing(null)
    setForm(emptyForm)
    setOpen(true)
  }

  /* ================= Delete ================= */
  const handleDelete = async (p: Plant) => {
    if (!confirm(`ลบแพลนท์ ${p.plant_code} (${p.client}) ใช่ไหม ลบแล้วกู้คืนไม่ได้`)) return
    const res = await fetch(`/api/plants?id=${encodeURIComponent(p._id)}`, { method: "DELETE" })
    if (res.status === 401) alert("หมดเวลาเข้าระบบ เข้าสู่ระบบใหม่แล้วลองอีกครั้ง")
    else if (!res.ok) alert(`ลบไม่สำเร็จ (${res.status})`)
    loadPlants()
  }

  /* ================= Edit ================= */
  const openEdit = (p: Plant) => {
    setEditing(p)
    setForm({
      client: p.client,
      plant_code: p.plant_code,
      Latitude: String(p.Latitude),
      Longitude: String(p.Longitude),
    })
    setOpen(true)
  }

  return (
    <>
      {loadError && (
        <div role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>
      )}
      {/* 📊 SUMMARY */}
      <div className="flex flex-wrap gap-3 mb-4">
        {Object.entries(summaryByClient).map(([client, count]) => (
          <div
            key={client}
            className="px-4 py-2 bg-gray-100 rounded-lg text-sm"
          >
            🏭 <b>{client}</b> : {count} plants
          </div>
        ))}
      </div>

      {/* 🔍 FILTER BAR */}
      <div className="flex flex-wrap gap-3 mb-4 items-center">
        <Input
          placeholder="🔍 Search plant / client"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-[260px]"
        />

        <Select value={clientFilter} onValueChange={setClientFilter}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="Filter by client" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All clients</SelectItem>
            {clients.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex-1" />

        <Button onClick={openAdd}>➕ Add Plant</Button>
      </div>

      {/* 📋 TABLE (fixed height) */}
      <div className="border rounded-lg overflow-hidden min-h-[820px]">
        <table className="w-full text-sm">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-2 text-left">Client</th>
              <th className="p-2 text-left">Plant</th>
              <th className="p-2">Latitude</th>
              <th className="p-2">Longitude</th>
              <th className="p-2 text-right">Action</th>
            </tr>
          </thead>

          <tbody>
            {(loading || filteredPlants.length === 0) && (
              <tr className={`border-t ${ROW_HEIGHT}`}>
                <td colSpan={5} className="p-2 text-center text-gray-500">
                  {loading
                    ? "กำลังโหลด..."
                    : plants.length === 0
                      ? "ยังไม่มีแพลนท์"
                      : "ไม่พบแพลนท์ที่ตรงกับคำค้น"}
                </td>
              </tr>
            )}
            {paginatedPlants.map((p) => (
              <tr
                key={p._id}
                className={`border-t hover:bg-gray-50 ${ROW_HEIGHT}`}
              >
                <td className="p-2">{p.client}</td>
                <td className="p-2 font-medium">{p.plant_code}</td>
                <td className="p-2 text-center">{p.Latitude}</td>
                <td className="p-2 text-center">{p.Longitude}</td>
                <td className="p-2 text-right space-x-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openEdit(p)}
                    aria-label={`แก้ไข ${p.plant_code}`}
                    title={`แก้ไข ${p.plant_code}`}
                  >
                    ✏️
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => handleDelete(p)}
                    aria-label={`ลบ ${p.plant_code}`}
                    title={`ลบ ${p.plant_code}`}
                  >
                    🗑️
                  </Button>
                </td>
              </tr>
            ))}

            {/* 🧱 EMPTY ROWS TO FIX 20 ROWS */}
            {Array.from({ length: Math.max(0, emptyRowCount - (loading || filteredPlants.length === 0 ? 1 : 0)) }).map((_, i) => (
              <tr key={`empty-${i}`} className={`border-t ${ROW_HEIGHT}`}>
                <td className="p-2">&nbsp;</td>
                <td className="p-2" />
                <td className="p-2" />
                <td className="p-2" />
                <td className="p-2" />
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 🔢 PAGINATION */}
      <div className="flex justify-between items-center mt-4 text-sm">
        <div>
          {filteredPlants.length === 0 ? (
            "Showing 0 of 0"
          ) : (
            <>
              Showing {(page - 1) * PAGE_SIZE + 1}–
              {Math.min(page * PAGE_SIZE, filteredPlants.length)} of{" "}
              {filteredPlants.length}
            </>
          )}
        </div>

        <div className="flex gap-2 items-center">
          <Button
            size="sm"
            variant="outline"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            ◀ Prev
          </Button>

          <span>
            Page {page} / {totalPages}
          </span>

          <Button
            size="sm"
            variant="outline"
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next ▶
          </Button>
        </div>
      </div>

      {/* 🧾 MODAL */}
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (o) setOpen(true)
          else closeDialog()
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? "✏️ Edit Plant" : "➕ Add Plant"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            <label className="block text-sm space-y-1">
              <span>Client</span>
              <Input
                placeholder="Client"
                value={form.client}
                onChange={(e) => setForm({ ...form, client: e.target.value })}
              />
            </label>
            <label className="block text-sm space-y-1">
              <span>Plant Code</span>
              <Input
                placeholder="Plant Code"
                value={form.plant_code}
                onChange={(e) =>
                  setForm({ ...form, plant_code: e.target.value })
                }
              />
            </label>
            <label className="block text-sm space-y-1">
              <span>Latitude</span>
              <Input
                placeholder="เช่น 13.7563"
                inputMode="decimal"
                value={form.Latitude}
                onChange={(e) =>
                  setForm({ ...form, Latitude: e.target.value })
                }
              />
            </label>
            <label className="block text-sm space-y-1">
              <span>Longitude</span>
              <Input
                placeholder="เช่น 100.5018"
                inputMode="decimal"
                value={form.Longitude}
                onChange={(e) =>
                  setForm({ ...form, Longitude: e.target.value })
                }
              />
            </label>
          </div>

          <DialogFooter>
            <Button variant="secondary" onClick={closeDialog}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "กำลังบันทึก..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
