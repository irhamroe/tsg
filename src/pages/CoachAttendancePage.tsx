import { useCallback, useEffect, useState } from "react";
import { Calendar, Camera, Clock, MapPin, Save } from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import { compressImageFile } from "../lib/image";
import { currentYm, formatMonthIndo, todayYmd } from "../lib/format";
import type {
  AttendanceStatus,
  CoachAttendanceRecap,
  CoachAttendanceRow,
  SwimClass,
  User,
} from "../types";
import { AttendanceBadge } from "../components/StatusBadge";

interface CoachDraft {
  status: AttendanceStatus | null;
  class_id: number | null;
  location: string;
  check_in_time: string;
  session_topic: string;
  photo_data: string;
  notes: string;
}

export function CoachAttendancePage({ user }: { user: User }) {
  const [tab, setTab] = useState<"harian" | "rekap">("harian");
  const [date, setDate] = useState(todayYmd());
  const [month, setMonth] = useState(currentYm());
  const [classes, setClasses] = useState<SwimClass[]>([]);
  const [rows, setRows] = useState<CoachAttendanceRow[]>([]);
  const [recap, setRecap] = useState<CoachAttendanceRecap[]>([]);
  const [drafts, setDrafts] = useState<Record<number, CoachDraft>>({});
  const [serverWibTime, setServerWibTime] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | "all" | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  useEffect(() => {
    apiFetch<{ classes: SwimClass[] }>("/api/classes")
      .then((res) => setClasses(res.classes))
      .catch(() => {});
  }, []);

  const loadDaily = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        records: CoachAttendanceRow[];
        server_wib_time?: string;
      }>(`/api/attendance/coaches?date=${date}`);
      setRows(res.records);
      setServerWibTime(res.server_wib_time || "");
      const nowTime = new Date().toTimeString().slice(0, 5);
      const init: Record<number, CoachDraft> = {};
      for (const r of res.records) {
        init[r.coach_id] = {
          status: r.status,
          class_id: r.taught_class_id ?? r.assigned_class_id ?? null,
          location: r.location || "Kolam Renang Tirta Sani",
          check_in_time: r.check_in_time || nowTime,
          session_topic: r.session_topic || "",
          photo_data: r.photo_data || "",
          notes: r.notes || "",
        };
      }
      setDrafts(init);
    } finally {
      setLoading(false);
    }
  }, [date]);

  const loadRecap = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ recap: CoachAttendanceRecap[] }>(
        `/api/attendance/coaches/recap?month=${month}`
      );
      setRecap(res.recap);
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    if (tab === "harian") loadDaily();
    else loadRecap();
  }, [tab, loadDaily, loadRecap]);

  function updateDraft(coachId: number, patch: Partial<CoachDraft>) {
    setDrafts((prev) => ({
      ...prev,
      [coachId]: {
        status: prev[coachId]?.status || "hadir",
        class_id: prev[coachId]?.class_id ?? null,
        location: prev[coachId]?.location || "Kolam Renang Tirta Sani",
        check_in_time:
          prev[coachId]?.check_in_time || new Date().toTimeString().slice(0, 5),
        session_topic: prev[coachId]?.session_topic || "",
        photo_data: prev[coachId]?.photo_data || "",
        notes: prev[coachId]?.notes || "",
        ...patch,
      },
    }));
  }

  function handlePhotoUpload(coachId: number, file: File | undefined) {
    if (!file) return;
    compressImageFile(file, 1024, 0.75)
      .then((compressed) => updateDraft(coachId, { photo_data: compressed }))
      .catch(() =>
        setToast({ type: "err", text: "Gagal memproses foto dokumentasi." })
      );
  }

  async function saveSingleCoach(coachId: number) {
    const entry = drafts[coachId];
    if (!entry || !entry.status) {
      setToast({
        type: "err",
        text: "Pilih status kehadiran terlebih dahulu.",
      });
      return;
    }
    setSavingId(coachId);
    setToast(null);
    try {
      await apiFetch("/api/attendance/coaches", {
        method: "POST",
        body: JSON.stringify({
          date,
          records: [{ coach_id: coachId, ...entry }],
        }),
      });
      setToast({ type: "ok", text: "Absensi pelatih berhasil disimpan." });
      await loadDaily();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menyimpan.",
      });
    } finally {
      setSavingId(null);
    }
  }

  async function saveAllAdmin() {
    const records = Object.entries(drafts)
      .filter(([, d]) => d.status !== null)
      .map(([cid, d]) => ({
        coach_id: Number(cid),
        ...d,
        status: d.status as AttendanceStatus,
      }));
    if (records.length === 0) {
      setToast({ type: "err", text: "Belum ada absensi yang dipilih." });
      return;
    }
    setSavingId("all");
    setToast(null);
    try {
      await apiFetch("/api/attendance/coaches", {
        method: "POST",
        body: JSON.stringify({ date, records }),
      });
      setToast({
        type: "ok",
        text: `Berhasil menyimpan absensi ${records.length} pelatih.`,
      });
      await loadDaily();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menyimpan.",
      });
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Absensi Pelatih
          </h1>
          <p className="text-sm text-slate-500">
            Pencatatan kelas diampu, lokasi latihan, jam mengajar, dan foto
            dokumentasi wajib. Tersedia termasuk Sabtu–Minggu hingga pukul 21.00
            WIB pada hari yang sama.
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setTab("harian")}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
              tab === "harian"
                ? "bg-cyan-600 text-white"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            Absensi Harian
          </button>
          <button
            type="button"
            onClick={() => setTab("rekap")}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
              tab === "rekap"
                ? "bg-cyan-600 text-white"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            Rekap Bulanan
          </button>
        </div>
      </div>

      {user.role === "coach" && tab === "harian" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
          Info Pelatih: Pengisian absensi tersedia setiap hari (termasuk
          Sabtu–Minggu) dan dibatasi hingga pukul <strong>21.00 WIB</strong> pada
          hari yang sama. Foto dokumentasi latihan wajib diunggah saat Hadir.{" "}
          {serverWibTime ? `(Waktu server: ${serverWibTime} WIB)` : ""}
        </div>
      )}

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

      {/* Filter Bar */}
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="w-full sm:w-64">
          <label className="mb-1 block text-xs font-bold text-slate-500">
            {tab === "harian" ? "Tanggal" : "Bulan Rekap"}
          </label>
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            {tab === "harian" ? (
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-cyan-500"
              />
            ) : (
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-cyan-500"
              />
            )}
          </div>
        </div>

        {tab === "harian" && user.role === "admin" && (
          <button
            type="button"
            onClick={saveAllAdmin}
            disabled={savingId === "all"}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-cyan-700 disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {savingId === "all" ? "Menyimpan..." : "Simpan Semua Pelatih"}
          </button>
        )}
      </div>

      {tab === "harian" ? (
        <div className="grid grid-cols-1 gap-4">
          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Memuat daftar pelatih...
            </div>
          ) : (
            rows.map((row) => {
              const isSelf = user.coach_id === row.coach_id;
              const canEdit = user.role === "admin" || isSelf;
              const draft = drafts[row.coach_id] || {
                status: row.status,
                class_id: row.taught_class_id ?? row.assigned_class_id ?? null,
                location: row.location || "Kolam Renang Tirta Sani",
                check_in_time: row.check_in_time || "",
                session_topic: row.session_topic || "",
                photo_data: row.photo_data || "",
                notes: row.notes || "",
              };

              const statuses: Array<{
                val: AttendanceStatus;
                label: string;
                activeCls: string;
              }> = [
                {
                  val: "hadir",
                  label: "Hadir",
                  activeCls: "bg-emerald-600 text-white border-emerald-600",
                },
                {
                  val: "izin",
                  label: "Izin",
                  activeCls: "bg-sky-600 text-white border-sky-600",
                },
                {
                  val: "sakit",
                  label: "Sakit",
                  activeCls: "bg-amber-500 text-white border-amber-500",
                },
                {
                  val: "alpha",
                  label: "Alpha",
                  activeCls: "bg-rose-600 text-white border-rose-600",
                },
              ];

              return (
                <div
                  key={row.coach_id}
                  className={`rounded-2xl border bg-white p-5 shadow-xs ${
                    isSelf
                      ? "border-cyan-300 ring-2 ring-cyan-500/15"
                      : "border-slate-200"
                  }`}
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900">
                          {row.coach_name}
                        </h3>
                        {isSelf && (
                          <span className="rounded-full bg-cyan-100 px-2.5 py-0.5 text-[11px] font-bold text-cyan-800">
                            Akun Anda
                          </span>
                        )}
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          {row.code}
                        </span>
                        <AttendanceBadge status={draft.status} />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Spesialisasi: {row.specialty || "-"}
                      </p>
                    </div>

                    {canEdit && (
                      <div className="grid grid-cols-4 gap-1.5 sm:w-auto">
                        {statuses.map((s) => (
                          <button
                            key={s.val}
                            type="button"
                            onClick={() =>
                              updateDraft(row.coach_id, { status: s.val })
                            }
                            className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                              draft.status === s.val
                                ? s.activeCls
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                        Kelas Diampu
                      </label>
                      <select
                        disabled={!canEdit}
                        value={draft.class_id ?? ""}
                        onChange={(e) =>
                          updateDraft(row.coach_id, {
                            class_id: e.target.value
                              ? Number(e.target.value)
                              : null,
                          })
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-cyan-500 disabled:bg-slate-50"
                      >
                        <option value="">Umum</option>
                        {classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                        Lokasi Latihan
                      </label>
                      <div className="relative">
                        <MapPin className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={draft.location}
                          onChange={(e) =>
                            updateDraft(row.coach_id, {
                              location: e.target.value,
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs outline-none focus:border-cyan-500 disabled:bg-slate-50"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                        Jam Mengajar
                      </label>
                      <div className="relative">
                        <Clock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="time"
                          disabled={!canEdit}
                          value={draft.check_in_time}
                          onChange={(e) =>
                            updateDraft(row.coach_id, {
                              check_in_time: e.target.value,
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs outline-none focus:border-cyan-500 disabled:bg-slate-50"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                        Materi Latihan
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={draft.session_topic}
                        onChange={(e) =>
                          updateDraft(row.coach_id, {
                            session_topic: e.target.value,
                          })
                        }
                        placeholder="Misal: Teknik start & gaya bebas"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-cyan-500 disabled:bg-slate-50"
                      />
                    </div>
                  </div>

                  {/* Foto Dokumentasi Wajib + Simpan */}
                  <div className="mt-3 flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                      {canEdit && (
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-cyan-400 bg-cyan-50/50 px-3 py-2 text-xs font-bold text-cyan-800 hover:bg-cyan-50">
                          <Camera className="h-4 w-4" />
                          {draft.photo_data
                            ? "Ganti Foto Dokumentasi"
                            : "Upload Foto Dokumentasi (Wajib)"}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) =>
                              handlePhotoUpload(row.coach_id, e.target.files?.[0])
                            }
                            className="hidden"
                          />
                        </label>
                      )}
                      {draft.photo_data && (
                        <img
                          src={draft.photo_data}
                          alt="Dokumentasi latihan"
                          className="h-11 w-16 rounded-lg border border-slate-200 object-cover"
                        />
                      )}
                    </div>

                    <div className="flex flex-1 items-center justify-end gap-2">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={draft.notes}
                        onChange={(e) =>
                          updateDraft(row.coach_id, { notes: e.target.value })
                        }
                        placeholder="Catatan tambahan..."
                        className="w-full max-w-xs rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-cyan-500 disabled:bg-slate-50"
                      />
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => saveSingleCoach(row.coach_id)}
                          disabled={savingId === row.coach_id}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-cyan-600 px-4 py-2 text-xs font-bold text-white hover:bg-cyan-700 disabled:opacity-60 cursor-pointer"
                        >
                          <Save className="h-3.5 w-3.5" />
                          {savingId === row.coach_id ? "..." : "Simpan"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-5 py-3">
            <h2 className="text-sm font-bold text-slate-800">
              Rekap Kehadiran Pelatih — {formatMonthIndo(month)}
            </h2>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama Pelatih</th>
                <th className="px-4 py-3">Kelas Binaan</th>
                <th className="px-4 py-3 text-center text-emerald-700">Hadir</th>
                <th className="px-4 py-3 text-center text-sky-700">Izin</th>
                <th className="px-4 py-3 text-center text-amber-700">Sakit</th>
                <th className="px-4 py-3 text-center text-rose-700">Alpha</th>
                <th className="px-4 py-3 text-center">Total Hari</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recap.map((r) => (
                <tr key={r.coach_id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">
                    {r.code}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {r.coach_name}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {r.assigned_class_name || "Umum"}
                  </td>
                  <td className="px-4 py-3 text-center font-bold text-emerald-700">
                    {r.hadir}
                  </td>
                  <td className="px-4 py-3 text-center font-semibold text-sky-700">
                    {r.izin}
                  </td>
                  <td className="px-4 py-3 text-center font-semibold text-amber-700">
                    {r.sakit}
                  </td>
                  <td className="px-4 py-3 text-center font-semibold text-rose-700">
                    {r.alpha}
                  </td>
                  <td className="px-4 py-3 text-center font-bold text-slate-800">
                    {r.total_recorded}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
