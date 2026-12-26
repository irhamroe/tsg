import { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Save,
  Search,
} from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import { currentYm, formatMonthIndo, todayYmd } from "../lib/format";
import type {
  AttendanceStatus,
  StudentAttendanceRecap,
  StudentAttendanceRow,
  SwimClass,
  User,
} from "../types";
import { AttendanceBadge } from "../components/StatusBadge";
import { useAppAlert } from "../components/ModernAlertProvider";

interface LocalEntry {
  status: AttendanceStatus | null;
  notes: string;
}

export function StudentAttendancePage(_props: { user: User }) {
  const { setToast } = useAppAlert();
  const [tab, setTab] = useState<"harian" | "rekap">("harian");
  const [date, setDate] = useState(todayYmd());
  const [month, setMonth] = useState(currentYm());
  const [classFilter, setClassFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [classes, setClasses] = useState<SwimClass[]>([]);
  const [rows, setRows] = useState<StudentAttendanceRow[]>([]);
  const [recap, setRecap] = useState<StudentAttendanceRecap[]>([]);
  const [drafts, setDrafts] = useState<Record<number, LocalEntry>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(20);

  useEffect(() => {
    apiFetch<{ classes: SwimClass[] }>("/api/classes")
      .then((res) => setClasses(res.classes))
      .catch(() => {});
  }, []);

  const loadDaily = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ records: StudentAttendanceRow[] }>(
        `/api/attendance/students?date=${date}&class_id=${classFilter}`
      );
      setRows(res.records);
      const init: Record<number, LocalEntry> = {};
      for (const r of res.records) {
        init[r.student_id] = {
          status: r.status,
          notes: r.notes || "",
        };
      }
      setDrafts(init);
    } finally {
      setLoading(false);
    }
  }, [date, classFilter]);

  const loadRecap = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ recap: StudentAttendanceRecap[] }>(
        `/api/attendance/students/recap?month=${month}&class_id=${classFilter}`
      );
      setRecap(res.recap);
    } finally {
      setLoading(false);
    }
  }, [month, classFilter]);

  useEffect(() => {
    if (tab === "harian") loadDaily();
    else loadRecap();
  }, [tab, loadDaily, loadRecap]);

  function setStatus(studentId: number, status: AttendanceStatus) {
    setDrafts((prev) => ({
      ...prev,
      [studentId]: {
        status: prev[studentId]?.status === status ? null : status,
        notes: prev[studentId]?.notes || "",
      },
    }));
  }

  function markAllPresent() {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const r of filteredRows) {
        next[r.student_id] = {
          status: next[r.student_id]?.status || "hadir",
          notes: next[r.student_id]?.notes || "",
        };
        if (!prev[r.student_id]?.status) {
          next[r.student_id].status = "hadir";
        }
      }
      return next;
    });
  }

  async function saveAttendance() {
    const savedMap = new Map(rows.map((r) => [r.student_id, r.status]));
    const records = Object.entries(drafts)
      .filter(
        ([sid, entry]) =>
          entry.status !== null || savedMap.get(Number(sid)) !== null
      )
      .map(([sid, entry]) => ({
        student_id: Number(sid),
        status: entry.status,
        notes: entry.notes,
      }));

    if (records.length === 0) {
      setToast({
        type: "err",
        text: "Pilih status kehadiran minimal satu atlet sebelum menyimpan.",
      });
      return;
    }

    setSaving(true);
    setToast(null);
    try {
      await apiFetch("/api/attendance/students", {
        method: "POST",
        body: JSON.stringify({ date, records }),
      });
      const clearedCount = records.filter((r) => r.status === null).length;
      const savedCount = records.length - clearedCount;
      setToast({
        type: "ok",
        text:
          clearedCount > 0
            ? `Absensi diperbarui (${savedCount} tersimpan, ${clearedCount} dihapus).`
            : `Berhasil menyimpan absensi ${savedCount} atlet.`,
      });
      await loadDaily();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menyimpan absensi.",
      });
    } finally {
      setSaving(false);
    }
  }

  const filteredRows = rows.filter(
    (r) =>
      !search.trim() ||
      r.student_name.toLowerCase().includes(search.toLowerCase()) ||
      r.nis.toLowerCase().includes(search.toLowerCase())
  );

  const filteredRecap = recap.filter(
    (r) =>
      !search.trim() ||
      r.student_name.toLowerCase().includes(search.toLowerCase()) ||
      r.nis.toLowerCase().includes(search.toLowerCase())
  );

  useEffect(() => {
    setPage(1);
  }, [tab, date, month, classFilter, search, pageSize]);

  const activeTotal = tab === "harian" ? filteredRows.length : filteredRecap.length;
  const effectivePageSize = pageSize === 0 ? Math.max(1, activeTotal) : pageSize;
  const totalPages = Math.max(1, Math.ceil(activeTotal / effectivePageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * effectivePageSize;
  const endIndex = Math.min(startIndex + effectivePageSize, activeTotal);

  const pagedRows =
    pageSize === 0 ? filteredRows : filteredRows.slice(startIndex, endIndex);
  const pagedRecap =
    pageSize === 0 ? filteredRecap : filteredRecap.slice(startIndex, endIndex);

  const renderPagination = () => {
    if (activeTotal === 0) return null;
    const pages: Array<number | "ellipsis"> = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (safePage > 3) pages.push("ellipsis");
      const lo = Math.max(2, safePage - 1);
      const hi = Math.min(totalPages - 1, safePage + 1);
      for (let i = lo; i <= hi; i++) pages.push(i);
      if (safePage < totalPages - 2) pages.push("ellipsis");
      pages.push(totalPages);
    }

    return (
      <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3 text-slate-600 tabular-nums">
          <span>
            Menampilkan{" "}
            <strong className="text-slate-900">
              {startIndex + 1}–{endIndex}
            </strong>{" "}
            dari <strong className="text-slate-900">{activeTotal}</strong> atlet
          </span>
          <label className="inline-flex items-center gap-1.5">
            <span className="text-slate-500">Per halaman:</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              aria-label="Jumlah atlet per halaman"
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-blue-600"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
              <option value={0}>Semua</option>
            </select>
          </label>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Halaman sebelumnya"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            {pages.map((item, i) =>
              item === "ellipsis" ? (
                <span key={`el-${i}`} className="px-1.5 text-slate-400">
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => setPage(item)}
                  aria-current={item === safePage ? "page" : undefined}
                  className={`inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-bold tabular-nums transition cursor-pointer ${
                    item === safePage
                      ? "bg-blue-600 text-white shadow-xs"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {item}
                </button>
              )
            )}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Halaman berikutnya"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    );
  };

  const counts = filteredRows.reduce(
    (acc, r) => {
      const st = drafts[r.student_id]?.status ?? r.status;
      if (st === "hadir") acc.hadir++;
      else if (st === "izin") acc.izin++;
      else if (st === "sakit") acc.sakit++;
      else if (st === "alpha") acc.alpha++;
      else acc.belum++;
      return acc;
    },
    { hadir: 0, izin: 0, sakit: 0, alpha: 0, belum: 0 }
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Absensi Atlet Renang
          </h1>
          <p className="text-sm text-slate-500">
            Absensi saat pemanasan berdasarkan daftar atlet per jadwal kelas &
            rekap kehadiran bulanan.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setTab("harian")}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
              tab === "harian"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            Input Harian
          </button>
          <button
            type="button"
            onClick={() => setTab("rekap")}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
              tab === "rekap"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            Rekap Bulanan
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-500">
            {tab === "harian" ? "Tanggal Latihan" : "Bulan Rekap"}
          </label>
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            {tab === "harian" ? (
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-600"
              />
            ) : (
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-600"
              />
            )}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-500">
            Kategori Kelas
          </label>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
          >
            <option value="all">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-500">
            Cari Atlet
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nama atau NIA..."
              className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-600"
            />
          </div>
        </div>

        {tab === "harian" && (
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={markAllPresent}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            >
              <CheckCheck className="h-4 w-4" />
              Semua Hadir
            </button>
            <button
              type="button"
              onClick={saveAttendance}
              disabled={saving}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {saving ? "Menyimpan..." : "Simpan Absen"}
            </button>
          </div>
        )}
      </div>

      {tab === "harian" ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2 text-xs font-bold tabular-nums">
              <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-800">
                Hadir: {counts.hadir}
              </span>
              <span className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-sky-800">
                Izin: {counts.izin}
              </span>
              <span className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-amber-800">
                Sakit: {counts.sakit}
              </span>
              <span className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-rose-800">
                Alpha: {counts.alpha}
              </span>
              <span className="rounded-lg border border-slate-200 bg-slate-100 px-3 py-1.5 text-slate-700">
                Belum Absen: {counts.belum}
              </span>
            </div>
            <p className="text-xs font-semibold text-slate-500 tabular-nums">
              Total ditampilkan: <span className="text-slate-800">{filteredRows.length}</span> atlet
            </p>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Memuat daftar atlet...
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Tidak ada atlet aktif yang cocok dengan filter.
              </div>
            ) : (
              (() => {
                const statuses: Array<{
                  val: AttendanceStatus;
                  label: string;
                  activeCls: string;
                }> = [
                  {
                    val: "hadir",
                    label: "Hadir",
                    activeCls: "bg-emerald-600 text-white shadow-xs",
                  },
                  {
                    val: "izin",
                    label: "Izin",
                    activeCls: "bg-sky-600 text-white shadow-xs",
                  },
                  {
                    val: "sakit",
                    label: "Sakit",
                    activeCls: "bg-amber-500 text-white shadow-xs",
                  },
                  {
                    val: "alpha",
                    label: "Alpha",
                    activeCls: "bg-rose-600 text-white shadow-xs",
                  },
                ];

                return (
                  <>
                    {/* Desktop: Clean Aligned Table */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="w-12 px-4 py-3 text-center">No</th>
                            <th className="w-32 px-4 py-3">NIA</th>
                            <th className="px-4 py-3">Nama Atlet</th>
                            <th className="w-16 px-4 py-3 text-center">JK</th>
                            <th className="w-28 px-4 py-3">Kelas</th>
                            <th className="w-80 px-4 py-3 text-center">
                              Kehadiran
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {pagedRows.map((row, idx) => {
                            const current = drafts[row.student_id]?.status ?? null;
                            const rowTint =
                              current === "hadir"
                                ? "bg-emerald-50/25"
                                : current === "izin"
                                ? "bg-sky-50/25"
                                : current === "sakit"
                                ? "bg-amber-50/25"
                                : current === "alpha"
                                ? "bg-rose-50/25"
                                : "";
                            return (
                              <tr
                                key={row.student_id}
                                className={`transition-colors hover:bg-slate-50/80 ${rowTint}`}
                              >
                                <td className="px-4 py-3 text-center text-xs font-semibold text-slate-400 tabular-nums">
                                  {startIndex + idx + 1}
                                </td>
                                <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600 whitespace-nowrap">
                                  {row.nis}
                                </td>
                                <td className="px-4 py-3">
                                  <p className="font-bold text-slate-900 leading-snug">
                                    {row.student_name}
                                  </p>
                                </td>
                                <td className="px-4 py-3 text-center">
                                  <span
                                    title={
                                      row.gender === "P"
                                        ? "Perempuan"
                                        : "Laki-laki"
                                    }
                                    className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-extrabold ${
                                      row.gender === "P"
                                        ? "bg-pink-50 text-pink-700"
                                        : "bg-sky-50 text-sky-700"
                                    }`}
                                  >
                                    {row.gender === "P" ? "P" : "L"}
                                  </span>
                                </td>
                                <td className="px-4 py-3">
                                  <span
                                    className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold ${
                                      row.class_name
                                        .toLowerCase()
                                        .includes("prestasi")
                                        ? "bg-indigo-50 text-indigo-700"
                                        : "bg-blue-50 text-blue-700"
                                    }`}
                                  >
                                    {row.class_name}
                                  </span>
                                </td>
                                <td className="px-4 py-3">
                                  <div className="inline-grid w-full grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1">
                                    {statuses.map((s) => (
                                      <button
                                        key={s.val}
                                        type="button"
                                        title={
                                          current === s.val
                                            ? `Klik lagi untuk menghapus status ${s.label}`
                                            : `Tandai ${s.label}`
                                        }
                                        onClick={() =>
                                          setStatus(row.student_id, s.val)
                                        }
                                        className={`rounded-lg px-2 py-1.5 text-xs font-bold transition cursor-pointer ${
                                          current === s.val
                                            ? s.activeCls
                                            : "text-slate-600 hover:bg-white hover:text-slate-900"
                                        }`}
                                      >
                                        {s.label}
                                      </button>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile: Compact Card List */}
                    <div className="divide-y divide-slate-100 md:hidden">
                      {pagedRows.map((row, idx) => {
                        const current = drafts[row.student_id]?.status ?? null;
                        return (
                          <div key={row.student_id} className="space-y-3 p-4">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-semibold text-slate-400 tabular-nums">
                                    {startIndex + idx + 1}.
                                  </span>
                                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                                    {row.nis}
                                  </span>
                                  <span
                                    className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                                      row.class_name
                                        .toLowerCase()
                                        .includes("prestasi")
                                        ? "bg-indigo-50 text-indigo-700"
                                        : "bg-blue-50 text-blue-700"
                                    }`}
                                  >
                                    {row.class_name}
                                  </span>
                                </div>
                                <p className="mt-1 flex items-center gap-1.5 font-bold text-slate-900">
                                  <span>{row.student_name}</span>
                                  <span
                                    title={
                                      row.gender === "P"
                                        ? "Perempuan"
                                        : "Laki-laki"
                                    }
                                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-extrabold ${
                                      row.gender === "P"
                                        ? "bg-pink-50 text-pink-700"
                                        : "bg-sky-50 text-sky-700"
                                    }`}
                                  >
                                    {row.gender === "P" ? "P" : "L"}
                                  </span>
                                </p>
                              </div>
                              <div className="shrink-0">
                                <AttendanceBadge status={current} />
                              </div>
                            </div>

                            <div className="grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1">
                              {statuses.map((s) => (
                                <button
                                  key={s.val}
                                  type="button"
                                  title={
                                    current === s.val
                                      ? `Klik lagi untuk menghapus status ${s.label}`
                                      : `Tandai ${s.label}`
                                  }
                                  onClick={() => setStatus(row.student_id, s.val)}
                                  className={`rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
                                    current === s.val
                                      ? s.activeCls
                                      : "text-slate-600 hover:bg-white"
                                  }`}
                                >
                                  {s.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {renderPagination()}
                  </>
                );
              })()
            )}
          </div>
        </>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-5 py-3">
            <h2 className="text-sm font-bold text-slate-800">
              Rekap Kehadiran Siswa — {formatMonthIndo(month)}
            </h2>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">NIA</th>
                <th className="px-4 py-3">Nama Siswa</th>
                <th className="px-4 py-3">Kelas</th>
                <th className="px-4 py-3 text-center text-emerald-700">Hadir</th>
                <th className="px-4 py-3 text-center text-sky-700">Izin</th>
                <th className="px-4 py-3 text-center text-amber-700">Sakit</th>
                <th className="px-4 py-3 text-center text-rose-700">Alpha</th>
                <th className="px-4 py-3 text-center">Total Pertemuan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-slate-500">
                    Memuat rekap...
                  </td>
                </tr>
              ) : filteredRecap.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-slate-500">
                    Tidak ada data rekap.
                  </td>
                </tr>
              ) : (
                pagedRecap.map((r) => (
                  <tr key={r.student_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {r.nis}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {r.student_name}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{r.class_name}</td>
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
                ))
              )}
            </tbody>
          </table>
          {!loading && renderPagination()}
        </div>
      )}
    </div>
  );
}
