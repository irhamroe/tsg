import { useCallback, useEffect, useState, type FormEvent } from "react";
import { FileText, Plus, Printer, Trash2, X } from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { apiFetch, ApiError } from "../lib/api";
import { formatDateIndo, todayYmd } from "../lib/format";
import type { Student, StudentReport, User } from "../types";

export function ReportsPage({ user }: { user: User }) {
  const [reports, setReports] = useState<StudentReport[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [typeFilter, setTypeFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [viewReport, setViewReport] = useState<StudentReport | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Form
  const [studentId, setStudentId] = useState<number>(0);
  const [reportType, setReportType] = useState<
    "kenaikan_level" | "perpindahan_prestasi"
  >("kenaikan_level");
  const [period, setPeriod] = useState("Periode 2 / 2026");
  const [testDate, setTestDate] = useState(todayYmd());
  const [currentLevel, setCurrentLevel] = useState("Pemula 1");
  const [targetLevel, setTargetLevel] = useState("Pemula 2");
  const [scoreBreathing, setScoreBreathing] = useState("85");
  const [scoreKick, setScoreKick] = useState("85");
  const [scoreStroke, setScoreStroke] = useState("82");
  const [scoreEndurance, setScoreEndurance] = useState("80");
  const [scoreDiscipline, setScoreDiscipline] = useState("90");
  const [result, setResult] = useState<
    "lulus" | "belum_lulus" | "rekomendasi_prestasi"
  >("lulus");
  const [coachNotes, setCoachNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const canWrite = user.role === "admin" || user.role === "coach";

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, sRes] = await Promise.all([
        apiFetch<{ reports: StudentReport[] }>(
          `/api/reports?report_type=${typeFilter}`
        ),
        apiFetch<{ students: Student[] }>("/api/students"),
      ]);
      setReports(rRes.reports);
      setStudents(sRes.students);
    } finally {
      setLoading(false);
    }
  }, [typeFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function openCreate() {
    const first = students[0];
    setStudentId(first?.id || 0);
    setCurrentLevel(first?.level_name || "Pemula 1");
    setTargetLevel("Pemula 2");
    setReportType("kenaikan_level");
    setPeriod("Periode 2 / 2026");
    setTestDate(todayYmd());
    setCoachNotes("");
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      await apiFetch("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          student_id: Number(studentId),
          report_type: reportType,
          period,
          test_date: testDate,
          current_level: currentLevel,
          target_level: targetLevel,
          score_breathing: Number(scoreBreathing),
          score_kick: Number(scoreKick),
          score_stroke: Number(scoreStroke),
          score_endurance: Number(scoreEndurance),
          score_discipline: Number(scoreDiscipline),
          result,
          coach_notes: coachNotes,
        }),
      });
      setModalOpen(false);
      setToast({ type: "ok", text: "Rapor digital berhasil disimpan." });
      await loadAll();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menyimpan rapor.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm("Hapus rapor digital ini?")) return;
    await apiFetch(`/api/reports/${id}`, { method: "DELETE" });
    setToast({ type: "ok", text: "Rapor dihapus." });
    await loadAll();
  }

  const avgScore = (r: StudentReport) =>
    Math.round(
      (r.score_breathing +
        r.score_kick +
        r.score_stroke +
        r.score_endurance +
        r.score_discipline) /
        5
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Laporan Pembelajaran & Rapor Digital
          </h1>
          <p className="text-sm text-slate-500">
            Hasil tes kenaikan level pemula & rapor perpindahan dari kelas pemula
            ke prestasi.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-cyan-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Input Rapor Evaluasi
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

      {/* Filter */}
      <div className="flex flex-wrap gap-2">
        {[
          ["all", "Semua Rapor"],
          ["kenaikan_level", "Rapor Kenaikan Level Pemula"],
          ["perpindahan_prestasi", "Rapor Perpindahan ke Prestasi"],
        ].map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setTypeFilter(val)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
              typeFilter === val
                ? "bg-cyan-600 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {loading ? (
          <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Memuat data rapor...
          </div>
        ) : reports.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Belum ada rapor digital yang tercatat.
          </div>
        ) : (
          reports.map((r) => (
            <div
              key={r.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        r.report_type === "perpindahan_prestasi"
                          ? "bg-indigo-50 text-indigo-700"
                          : "bg-cyan-50 text-cyan-700"
                      }`}
                    >
                      {r.report_type === "perpindahan_prestasi"
                        ? "Rapor Perpindahan ke Prestasi"
                        : "Rapor Kenaikan Level Pemula"}
                    </span>
                    <h3 className="mt-2 text-base font-extrabold text-slate-900">
                      {r.student_name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {r.nis} • {r.period} • Tes {formatDateIndo(r.test_date)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-extrabold text-cyan-700">
                      {avgScore(r)}
                    </p>
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      Rata-rata
                    </p>
                  </div>
                </div>

                <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs">
                  <p className="font-semibold text-slate-700">
                    Level: <strong>{r.current_level}</strong> →{" "}
                    <strong className="text-cyan-700">{r.target_level}</strong>
                  </p>
                  <p className="mt-1 text-slate-600">{r.coach_notes}</p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    r.result === "belum_lulus"
                      ? "bg-amber-50 text-amber-700"
                      : "bg-emerald-50 text-emerald-700"
                  }`}
                >
                  {r.result === "rekomendasi_prestasi"
                    ? "Rekomendasi Prestasi"
                    : r.result === "lulus"
                    ? "Lulus Naik Level"
                    : "Perlu Pengulangan"}
                </span>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setViewReport(r)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Lihat / Cetak
                  </button>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => handleDelete(r.id)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal Input Rapor */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Input Rapor Digital & Evaluasi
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
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Pilih Siswa *
                  </label>
                  <select
                    required
                    value={studentId}
                    onChange={(e) => {
                      const sid = Number(e.target.value);
                      setStudentId(sid);
                      const st = students.find((s) => s.id === sid);
                      if (st) setCurrentLevel(st.level_name || "Pemula 1");
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.class_name})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Jenis Rapor *
                  </label>
                  <select
                    value={reportType}
                    onChange={(e) =>
                      setReportType(
                        e.target.value as
                          | "kenaikan_level"
                          | "perpindahan_prestasi"
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  >
                    <option value="kenaikan_level">
                      Rapor Kenaikan Level Pemula
                    </option>
                    <option value="perpindahan_prestasi">
                      Rapor Perpindahan ke Prestasi
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Periode *
                  </label>
                  <input
                    type="text"
                    required
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Tanggal Tes *
                  </label>
                  <input
                    type="date"
                    required
                    value={testDate}
                    onChange={(e) => setTestDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Level Saat Ini
                  </label>
                  <input
                    type="text"
                    value={currentLevel}
                    onChange={(e) => setCurrentLevel(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Target Level / Kelas Tujuan
                  </label>
                  <input
                    type="text"
                    value={targetLevel}
                    onChange={(e) => setTargetLevel(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="mb-2 text-xs font-bold uppercase text-slate-600">
                  Penilaian Kemampuan (0 - 100)
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {[
                    ["Pernapasan", scoreBreathing, setScoreBreathing],
                    ["Kaki / Kick", scoreKick, setScoreKick],
                    ["Gaya / Stroke", scoreStroke, setScoreStroke],
                    ["Daya Tahan", scoreEndurance, setScoreEndurance],
                    ["Disiplin", scoreDiscipline, setScoreDiscipline],
                  ].map(([label, val, setter]) => (
                    <div key={label as string}>
                      <label className="block text-[11px] font-semibold text-slate-600">
                        {label as string}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={val as string}
                        onChange={(e) =>
                          (setter as (v: string) => void)(e.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center text-sm font-bold"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Hasil Keputusan Tes
                </label>
                <select
                  value={result}
                  onChange={(e) =>
                    setResult(
                      e.target.value as
                        | "lulus"
                        | "belum_lulus"
                        | "rekomendasi_prestasi"
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                >
                  <option value="lulus">Lulus Kenaikan Level</option>
                  <option value="rekomendasi_prestasi">
                    Rekomendasi Pindah ke Kelas Prestasi
                  </option>
                  <option value="belum_lulus">
                    Belum Lulus (Perlu Pengulangan)
                  </option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Catatan Pelatih
                </label>
                <textarea
                  rows={3}
                  value={coachNotes}
                  onChange={(e) => setCoachNotes(e.target.value)}
                  placeholder="Evaluasi teknik, sikap di kolam, dan saran latihan..."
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
                  {saving ? "Menyimpan..." : "Simpan Rapor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Lihat / Cetak Rapor Digital */}
      {viewReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="no-print flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-bold text-slate-900">
                Rapor Digital Tirta Sani Gemilang
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-cyan-700 cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  Cetak Rapor
                </button>
                <button
                  type="button"
                  onClick={() => setViewReport(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div id="printable-receipt" className="p-6 sm:p-8 text-slate-800">
              <div className="flex items-center justify-between border-b-2 border-cyan-600 pb-4">
                <div className="flex items-center gap-3">
                  <BrandLogo size="lg" />
                  <div>
                    <h2 className="font-brand text-base font-extrabold uppercase text-[#153c78]">
                      TIRTA SANI GEMILANG
                    </h2>
                    <p className="font-brand-sub text-[9px] font-bold uppercase text-slate-500">
                      SWIMMING CLUB
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {viewReport.report_type === "perpindahan_prestasi"
                        ? "RAPOR PERPINDAHAN KELAS PEMULA KE PRESTASI"
                        : "RAPOR KENAIKAN LEVEL KELAS PEMULA"}
                    </p>
                  </div>
                </div>
                <span className="rounded-lg bg-cyan-50 px-2.5 py-1 text-xs font-bold text-cyan-800">
                  {viewReport.period}
                </span>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Nama Siswa</p>
                  <p className="font-bold text-slate-900">
                    {viewReport.student_name}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">NIS / Kelas</p>
                  <p className="font-semibold text-slate-900">
                    {viewReport.nis} • {viewReport.class_name}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Evaluasi Level</p>
                  <p className="font-semibold text-cyan-700">
                    {viewReport.current_level} → {viewReport.target_level}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Tanggal Tes</p>
                  <p className="font-semibold text-slate-900">
                    {formatDateIndo(viewReport.test_date)}
                  </p>
                </div>
              </div>

              <table className="mt-5 w-full border border-slate-200 text-sm">
                <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-600">
                  <tr>
                    <th className="border-b border-slate-200 px-3 py-2 text-left">
                      Aspek Penilaian
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2 text-right">
                      Nilai
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[
                    ["Teknik Pernapasan", viewReport.score_breathing],
                    ["Tendangan Kaki (Kick)", viewReport.score_kick],
                    ["Koordinasi Gaya (Stroke)", viewReport.score_stroke],
                    ["Daya Tahan (Endurance)", viewReport.score_endurance],
                    ["Kedisiplinan & Sikap", viewReport.score_discipline],
                  ].map(([k, v]) => (
                    <tr key={k as string}>
                      <td className="px-3 py-2">{k as string}</td>
                      <td className="px-3 py-2 text-right font-bold">
                        {v as number}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-cyan-50/70 font-extrabold">
                    <td className="px-3 py-2 text-cyan-900">Nilai Rata-Rata</td>
                    <td className="px-3 py-2 text-right text-cyan-900">
                      {avgScore(viewReport)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm">
                <p className="text-xs font-bold uppercase text-slate-500">
                  Keputusan & Catatan Pelatih
                </p>
                <p className="mt-1 font-bold text-emerald-700">
                  {viewReport.result === "rekomendasi_prestasi"
                    ? "DIREKOMENDASIKAN PINDAH KE KELAS PRESTASI"
                    : viewReport.result === "lulus"
                    ? "LULUS NAIK LEVEL"
                    : "PERLU PENGULANGAN PADA LEVEL SAAT INI"}
                </p>
                <p className="mt-1 text-xs text-slate-700">
                  {viewReport.coach_notes || "-"}
                </p>
              </div>

              <div className="mt-8 flex justify-end text-xs text-slate-500">
                <div className="text-center">
                  <p>Pelatih Penguji</p>
                  <div className="mt-10 border-t border-slate-300 pt-1 font-bold text-slate-800">
                    {viewReport.coach_name || "Pelatih Tirta Sani Gemilang"}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
