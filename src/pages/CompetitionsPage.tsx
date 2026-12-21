import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Trash2, Trophy, X } from "lucide-react";
import { useAppAlert } from "../components/ModernAlertProvider";
import { apiFetch, ApiError } from "../lib/api";
import { formatDateIndo, formatSwimTime, todayYmd } from "../lib/format";
import type { CompetitionRecord, Student, User } from "../types";
import { PerformanceChart } from "../components/PerformanceChart";

const STROKES = [
  "Gaya Bebas",
  "Gaya Dada",
  "Gaya Punggung",
  "Gaya Kupu-Kupu",
  "Gaya Ganti",
];
const DISTANCES = [50, 100, 200, 400, 800, 1500];

export function CompetitionsPage({ user }: { user: User }) {
  const { setToast, confirmDialog } = useAppAlert();
  const [records, setRecords] = useState<CompetitionRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [studentFilter, setStudentFilter] = useState("all");
  const [genderFilter, setGenderFilter] = useState("all");
  const [strokeFilter, setStrokeFilter] = useState("Gaya Bebas");
  const [distFilter, setDistFilter] = useState("50");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  // Form
  const [studentId, setStudentId] = useState<number>(0);
  const [compName, setCompName] = useState("");
  const [compDate, setCompDate] = useState(todayYmd());
  const [stroke, setStroke] = useState("Gaya Bebas");
  const [distanceM, setDistanceM] = useState("50");
  const [poolLengthM, setPoolLengthM] = useState("25");
  const [timeSeconds, setTimeSeconds] = useState("");
  const [limitSeconds, setLimitSeconds] = useState("");
  const [placement, setPlacement] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const canWrite = user.role === "admin" || user.role === "coach";

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, sRes] = await Promise.all([
        apiFetch<{ competitions: CompetitionRecord[] }>("/api/competitions"),
        apiFetch<{ students: Student[] }>("/api/students"),
      ]);
      setRecords(cRes.competitions);
      setStudents(sRes.students);
      if (studentFilter === "all" && sRes.students.length > 0) {
        setStudentFilter(String(sRes.students[0].id));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function openCreate() {
    setStudentId(
      studentFilter !== "all" ? Number(studentFilter) : students[0]?.id || 0
    );
    setCompName("");
    setCompDate(todayYmd());
    setStroke("Gaya Bebas");
    setDistanceM("50");
    setPoolLengthM("25");
    setTimeSeconds("");
    setLimitSeconds("");
    setPlacement("");
    setNotes("");
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      await apiFetch("/api/competitions", {
        method: "POST",
        body: JSON.stringify({
          student_id: Number(studentId),
          competition_name: compName,
          competition_date: compDate,
          stroke,
          distance_m: Number(distanceM),
          pool_length_m: Number(poolLengthM),
          time_seconds: Number(timeSeconds),
          limit_seconds: limitSeconds ? Number(limitSeconds) : null,
          placement,
          notes,
        }),
      });
      setModalOpen(false);
      setToast({ type: "ok", text: "Hasil kejuaraan berhasil dicatat." });
      await loadAll();
    } catch (err) {
      setToast({
        type: "err",
        text:
          err instanceof ApiError
            ? err.message
            : "Gagal mencatat hasil kejuaraan.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    const confirmed = await confirmDialog({
      title: "Hapus Catatan Kejuaraan",
      message: "Hapus catatan kejuaraan ini? Tindakan ini tidak dapat dibatalkan.",
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!confirmed) return;
    await apiFetch(`/api/competitions/${id}`, { method: "DELETE" });
    setToast({ type: "ok", text: "Catatan kejuaraan dihapus." });
    await loadAll();
  }

  const filteredStudents =
    genderFilter === "all"
      ? students
      : students.filter((s) => s.gender === genderFilter);

  const getRecordGender = (r: CompetitionRecord): string =>
    r.student_gender ||
    students.find((s) => s.id === r.student_id)?.gender ||
    "";

  const chartRecords = records.filter((r) => {
    if (genderFilter !== "all" && getRecordGender(r) !== genderFilter)
      return false;
    if (studentFilter !== "all" && r.student_id !== Number(studentFilter))
      return false;
    if (strokeFilter !== "all" && r.stroke !== strokeFilter) return false;
    if (distFilter !== "all" && r.distance_m !== Number(distFilter)) return false;
    return true;
  });

  const tableRecords =
    genderFilter === "all"
      ? records
      : records.filter((r) => getRecordGender(r) === genderFilter);

  const selectedStudentName =
    students.find((s) => s.id === Number(studentFilter))?.name ||
    (genderFilter === "L"
      ? "Semua Atlet Putra"
      : genderFilter === "P"
      ? "Semua Atlet Putri"
      : "Semua Atlet");

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Kejuaraan
          </h1>
          <p className="text-sm text-slate-500">
            Catat hasil lomba, pantau Personal Best (PB), dan bandingkan dengan
            standar limit waktu.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-cyan-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Input Hasil Lomba
          </button>
        )}
      </div>

      {/* Filter Grafik */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-500">
            Pilih Atlet / Siswa
          </label>
          <select
            value={studentFilter}
            onChange={(e) => setStudentFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
          >
            <option value="all">Semua Atlet</option>
            {filteredStudents.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.class_name})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-500">
            Jenis Kelamin
          </label>
          <select
            value={genderFilter}
            onChange={(e) => {
              const nextGender = e.target.value;
              setGenderFilter(nextGender);
              if (nextGender !== "all" && studentFilter !== "all") {
                const currentStu = students.find(
                  (s) => s.id === Number(studentFilter)
                );
                if (currentStu && currentStu.gender !== nextGender) {
                  setStudentFilter("all");
                }
              }
            }}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
          >
            <option value="all">Semua Jenis Kelamin</option>
            <option value="L">Laki-laki (Putra)</option>
            <option value="P">Perempuan (Putri)</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-500">
            Gaya Renang
          </label>
          <select
            value={strokeFilter}
            onChange={(e) => setStrokeFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
          >
            <option value="all">Semua Gaya</option>
            {STROKES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-500">
            Nomor Jarak
          </label>
          <select
            value={distFilter}
            onChange={(e) => setDistFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
          >
            <option value="all">Semua Jarak</option>
            {DISTANCES.map((d) => (
              <option key={d} value={d}>
                {d} meter
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Performance Chart */}
      <PerformanceChart
        records={chartRecords}
        title={`Perkembangan ${selectedStudentName} — ${
          distFilter === "all" ? "Semua Jarak" : `${distFilter}m`
        } ${strokeFilter === "all" ? "" : strokeFilter}`}
      />

      {/* Table Riwayat Kejuaraan */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-bold text-slate-800">
            Riwayat Hasil Kejuaraan ({tableRecords.length} catatan)
          </h2>
        </div>
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Tanggal</th>
              <th className="px-4 py-3">Atlet</th>
              <th className="px-4 py-3">Kejuaraan</th>
              <th className="px-4 py-3">Nomor & Kolam</th>
              <th className="px-4 py-3 text-right">Waktu</th>
              <th className="px-4 py-3 text-right">Limit</th>
              <th className="px-4 py-3">Hasil</th>
              {canWrite && <th className="px-4 py-3 text-right">Aksi</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={8} className="p-6 text-center text-slate-500">
                  Memuat data kejuaraan...
                </td>
              </tr>
            ) : tableRecords.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-6 text-center text-slate-500">
                  Belum ada data kejuaraan.
                </td>
              </tr>
            ) : (
              [...tableRecords].reverse().map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {formatDateIndo(r.competition_date)}
                  </td>
                  <td className="px-4 py-3 font-bold text-slate-900">
                    {r.student_name}
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {r.competition_name}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {r.distance_m}m {r.stroke} ({r.pool_length_m}m)
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-cyan-700">
                    {formatSwimTime(r.time_seconds)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-500">
                    {r.limit_seconds ? formatSwimTime(r.limit_seconds) : "-"}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700">
                      <Trophy className="h-3 w-3" />
                      {r.placement || "Finisher"}
                    </span>
                  </td>
                  {canWrite && (
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(r.id)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Input Lomba */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Catat Hasil Kejuaraan Atlet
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
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Atlet / Siswa *
                </label>
                <select
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.class_name})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Nama Kejuaraan *
                  </label>
                  <input
                    type="text"
                    required
                    value={compName}
                    onChange={(e) => setCompName(e.target.value)}
                    placeholder="Misal: Kejurprov Jatim 2026"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Tanggal Lomba *
                  </label>
                  <input
                    type="date"
                    required
                    value={compDate}
                    onChange={(e) => setCompDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Gaya Renang
                  </label>
                  <select
                    value={stroke}
                    onChange={(e) => setStroke(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  >
                    {STROKES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Jarak (m)
                  </label>
                  <select
                    value={distanceM}
                    onChange={(e) => setDistanceM(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  >
                    {DISTANCES.map((d) => (
                      <option key={d} value={d}>
                        {d} m
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Panjang Kolam
                  </label>
                  <select
                    value={poolLengthM}
                    onChange={(e) => setPoolLengthM(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  >
                    <option value="25">25m (SCM)</option>
                    <option value="50">50m (LCM)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Waktu (detik) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={timeSeconds}
                    onChange={(e) => setTimeSeconds(e.target.value)}
                    placeholder="33.45"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Limit (detik)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    value={limitSeconds}
                    onChange={(e) => setLimitSeconds(e.target.value)}
                    placeholder="34.00"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Hasil / Juara
                  </label>
                  <input
                    type="text"
                    value={placement}
                    onChange={(e) => setPlacement(e.target.value)}
                    placeholder="Juara 1"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Catatan Evaluasi
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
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
                  {saving ? "Menyimpan..." : "Simpan Hasil"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
