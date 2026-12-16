import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Calendar, Clock, MapPin, Plus, Trash2, UserCheck, X } from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import type { Coach, ScheduleItem, SwimClass, User } from "../types";

const DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];

export function SchedulesPage({ user }: { user: User }) {
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [classes, setClasses] = useState<SwimClass[]>([]);
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [catFilter, setCatFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Form
  const [classId, setClassId] = useState<number>(0);
  const [coachId, setCoachId] = useState<string>("");
  const [dayOfWeek, setDayOfWeek] = useState("Selasa");
  const [startTime, setStartTime] = useState("15:30");
  const [endTime, setEndTime] = useState("17:00");
  const [location, setLocation] = useState("Kolam Renang Tirta Sani");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const isAdmin = user.role === "admin";

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [scRes, clRes, coRes] = await Promise.all([
        apiFetch<{ schedules: ScheduleItem[] }>(
          `/api/schedules?category=${catFilter}`
        ),
        apiFetch<{ classes: SwimClass[] }>("/api/classes"),
        apiFetch<{ coaches: Coach[] }>("/api/coaches"),
      ]);
      setSchedules(scRes.schedules);
      setClasses(clRes.classes);
      setCoaches(coRes.coaches);
    } finally {
      setLoading(false);
    }
  }, [catFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function openCreate() {
    setClassId(classes[0]?.id || 0);
    setCoachId(coaches[0]?.id ? String(coaches[0].id) : "");
    setDayOfWeek("Selasa");
    setStartTime("15:30");
    setEndTime("17:00");
    setLocation("Kolam Renang Tirta Sani");
    setNotes("");
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      await apiFetch("/api/schedules", {
        method: "POST",
        body: JSON.stringify({
          class_id: Number(classId),
          coach_id: coachId ? Number(coachId) : null,
          day_of_week: dayOfWeek,
          start_time: startTime,
          end_time: endTime,
          location,
          notes,
        }),
      });
      setModalOpen(false);
      setToast({ type: "ok", text: "Jadwal pembelajaran berhasil ditambahkan." });
      await loadAll();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menyimpan jadwal.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm("Hapus jadwal latihan ini?")) return;
    await apiFetch(`/api/schedules/${id}`, { method: "DELETE" });
    setToast({ type: "ok", text: "Jadwal dihapus." });
    await loadAll();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Manajemen Jadwal Pembelajaran
          </h1>
          <p className="text-sm text-slate-500">
            Jadwal latihan terpisah untuk kelas Pemula (3x/minggu), Reguler,
            Prestasi, dan Privat.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-cyan-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Tambah Jadwal
          </button>
        )}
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

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          ["all", "Semua Kelas"],
          ["pemula", "Kelas Pemula (3x/minggu)"],
          ["reguler", "Kelas Reguler"],
          ["prestasi", "Kelas Prestasi"],
          ["privat", "Kelas Privat"],
        ].map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setCatFilter(val)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
              catFilter === val
                ? "bg-cyan-600 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Cards */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Memuat jadwal latihan...
        </div>
      ) : schedules.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Belum ada jadwal untuk kategori ini.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {schedules.map((sc) => (
            <div
              key={sc.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-50 px-2.5 py-1 text-xs font-extrabold text-cyan-800">
                    <Calendar className="h-3.5 w-3.5" />
                    {sc.day_of_week}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                    {sc.class_name}
                  </span>
                </div>

                <p className="mt-3 flex items-center gap-2 text-base font-extrabold text-slate-900">
                  <Clock className="h-4 w-4 text-cyan-600" />
                  {sc.start_time} - {sc.end_time} WIB
                </p>

                <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    {sc.location}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                    Pelatih: <strong>{sc.coach_name || "Belum ditentukan"}</strong>
                  </p>
                  {sc.notes && (
                    <p className="mt-2 rounded-lg bg-slate-50 p-2 text-slate-600">
                      {sc.notes}
                    </p>
                  )}
                </div>
              </div>

              {isAdmin && (
                <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => handleDelete(sc.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Tambah Jadwal Pembelajaran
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
                    Kategori Kelas *
                  </label>
                  <select
                    required
                    value={classId}
                    onChange={(e) => setClassId(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Hari *
                  </label>
                  <select
                    value={dayOfWeek}
                    onChange={(e) => setDayOfWeek(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  >
                    {DAYS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Jam Mulai *
                  </label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Jam Selesai *
                  </label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Pelatih Pengampu
                </label>
                <select
                  value={coachId}
                  onChange={(e) => setCoachId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                >
                  <option value="">Tim Pelatih Umum</option>
                  {coaches.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Lokasi Kolam / Jalur
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Fokus Materi
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Misal: Teknik pernapasan & tendangan kaki"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                />
              </div>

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
                  {saving ? "Menyimpan..." : "Simpan Jadwal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
