import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2, Users, X } from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import { formatRupiah } from "../lib/format";
import type { SwimClass } from "../types";

export function ClassesPage() {
  const [classes, setClasses] = useState<SwimClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SwimClass | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("pemula");
  const [description, setDescription] = useState("");
  const [scheduleInfo, setScheduleInfo] = useState("");
  const [sessionsPerWeek, setSessionsPerWeek] = useState("3");
  const [monthlyFee, setMonthlyFee] = useState("300000");
  const [leaveFee, setLeaveFee] = useState("50000");
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ classes: SwimClass[] }>("/api/classes");
      setClasses(res.classes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  function openCreate() {
    setEditing(null);
    setName("");
    setCategory("pemula");
    setDescription("");
    setScheduleInfo("");
    setSessionsPerWeek("3");
    setMonthlyFee("300000");
    setLeaveFee("50000");
    setActive(true);
    setModalOpen(true);
  }

  function openEdit(c: SwimClass) {
    setEditing(c);
    setName(c.name);
    setCategory(c.category || "pemula");
    setDescription(c.description || "");
    setScheduleInfo(c.schedule_info || "");
    setSessionsPerWeek(String(c.sessions_per_week || 3));
    setMonthlyFee(String(c.monthly_fee));
    setLeaveFee(String(c.leave_fee ?? 50000));
    setActive(c.active === 1);
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      const payload = {
        name,
        category,
        description,
        schedule_info: scheduleInfo,
        sessions_per_week: Number(sessionsPerWeek),
        monthly_fee: Number(monthlyFee),
        leave_fee: Number(leaveFee),
        active,
      };
      if (editing) {
        await apiFetch(`/api/classes/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setToast({ type: "ok", text: `Kelas ${name} berhasil diperbarui.` });
      } else {
        await apiFetch("/api/classes", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setToast({ type: "ok", text: `Kelas ${name} berhasil ditambahkan.` });
      }
      setModalOpen(false);
      await loadClasses();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menyimpan kelas.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(c: SwimClass) {
    if (!window.confirm(`Hapus kategori kelas ${c.name}?`)) return;
    try {
      await apiFetch(`/api/classes/${c.id}`, { method: "DELETE" });
      setToast({ type: "ok", text: `Kelas ${c.name} dihapus.` });
      await loadClasses();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menghapus kelas.",
      });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Kategori Kelas, Tarif SPP & Charge Cuti
          </h1>
          <p className="text-sm text-slate-500">
            Atur kategori program latihan, tarif SPP bulanan, dan kebijakan
            charge cuti masing-masing kelas.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-cyan-700 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Tambah Kelas
        </button>
      </div>

      {toast && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            toast.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {toast.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {loading ? (
          <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Memuat data kelas...
          </div>
        ) : (
          classes.map((c) => (
            <div
              key={c.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-extrabold text-slate-900">
                        {c.name}
                      </h3>
                      <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-[10px] font-bold uppercase text-cyan-700">
                        {c.sessions_per_week || 3}x / minggu
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-semibold text-cyan-700">
                      {c.schedule_info || "Jadwal fleksibel"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-extrabold text-emerald-700">
                      {formatRupiah(c.monthly_fee)}
                    </p>
                    <p className="text-[11px] text-amber-700 font-semibold">
                      Cuti: {formatRupiah(c.leave_fee ?? 50000)}/bln
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-sm text-slate-600">
                  {c.description || "Belum ada deskripsi kelas."}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <Users className="h-4 w-4 text-cyan-600" />
                  {c.active_students_count ?? 0} Siswa Aktif
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-rose-600 hover:border-rose-200 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? "Edit Kategori Kelas" : "Tambah Kategori Kelas"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Nama Kelas *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Kategori
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  >
                    <option value="pemula">Pemula</option>
                    <option value="reguler">Reguler</option>
                    <option value="prestasi">Prestasi</option>
                    <option value="privat">Privat</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    SPP Bulanan (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step={5000}
                    value={monthlyFee}
                    onChange={(e) => setMonthlyFee(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Charge Cuti (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step={5000}
                    value={leaveFee}
                    onChange={(e) => setLeaveFee(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Sesi / Minggu
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={7}
                    value={sessionsPerWeek}
                    onChange={(e) => setSessionsPerWeek(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Ringkasan Jadwal
                </label>
                <input
                  type="text"
                  value={scheduleInfo}
                  onChange={(e) => setScheduleInfo(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Deskripsi Program
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                />
              </div>

              {editing && (
                <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-cyan-600"
                  />
                  Kelas Aktif
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-cyan-600 px-4 py-2 text-sm font-bold text-white hover:bg-cyan-700 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? "Menyimpan..." : "Simpan Kelas"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
