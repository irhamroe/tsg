import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  Coins,
  Pencil,
  RefreshCw,
  Wallet,
  X,
} from "lucide-react";
import { InlineAlert, useAppAlert } from "../components/ModernAlertProvider";
import { apiFetch, ApiError } from "../lib/api";
import { currentYm, formatMonthIndo, formatRupiah } from "../lib/format";
import type { CoachHonorariumRow } from "../types";

export function CoachHonorPage() {
  const { setToast } = useAppAlert();
  const [month, setMonth] = useState(currentYm());
  const [items, setItems] = useState<CoachHonorariumRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");

  // Edit Modal
  const [editing, setEditing] = useState<CoachHonorariumRow | null>(null);
  const [sessionsCount, setSessionsCount] = useState("0");
  const [ratePerSession, setRatePerSession] = useState("100000");
  const [bonus, setBonus] = useState("0");
  const [kordPemula, setKordPemula] = useState("0");
  const [kordPrestasi, setKordPrestasi] = useState("0");
  const [pendampingFisikPrestasi, setPendampingFisikPrestasi] = useState("0");
  const [konsumsiSabtuMinggu, setKonsumsiSabtuMinggu] = useState("0");
  const [deduction, setDeduction] = useState("0");
  const [status, setStatus] = useState<"draft" | "dibayar">("draft");
  const [notes, setNotes] = useState("");
  const [updateDefaultRate, setUpdateDefaultRate] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadHonor = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ month: string; items: CoachHonorariumRow[] }>(
        `/api/honor?month=${encodeURIComponent(month)}`
      );
      setItems(res.items);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Gagal memuat data honor pelatih."
      );
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    loadHonor();
  }, [loadHonor]);

  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEditing(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editing]);

  async function handleSyncFromAttendance() {
    setSyncing(true);
    setToast(null);
    try {
      const res = await apiFetch<{ month: string; items: CoachHonorariumRow[] }>(
        "/api/honor/generate",
        {
          method: "POST",
          body: JSON.stringify({ month }),
        }
      );
      setItems(res.items);
      setToast({
        type: "ok",
        text: `Rekap honor periode ${formatMonthIndo(month)} berhasil disinkronkan dari absensi pelatih.`,
      });
    } catch (err) {
      setToast({
        type: "err",
        text:
          err instanceof ApiError ? err.message : "Gagal menyinkronkan honor.",
      });
    } finally {
      setSyncing(false);
    }
  }

  function openEdit(row: CoachHonorariumRow) {
    setEditing(row);
    setSessionsCount(String(row.sessions_count));
    setRatePerSession(String(row.rate_per_session));
    setBonus(String(row.bonus));
    setKordPemula(String(row.kord_pemula ?? 0));
    setKordPrestasi(String(row.kord_prestasi ?? 0));
    setPendampingFisikPrestasi(String(row.pendamping_fisik_prestasi ?? 0));
    setKonsumsiSabtuMinggu(String(row.konsumsi_sabtu_minggu ?? 0));
    setDeduction(String(row.deduction));
    setStatus(row.status);
    setNotes(row.notes || "");
    setUpdateDefaultRate(false);
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setToast(null);
    try {
      const res = await apiFetch<{ items: CoachHonorariumRow[] }>(
        `/api/honor/${editing.coach_id}`,
        {
          method: "PUT",
          body: JSON.stringify({
            period_month: month,
            sessions_count: Number(sessionsCount || 0),
            rate_per_session: Number(ratePerSession || 0),
            bonus: Number(bonus || 0),
            kord_pemula: Number(kordPemula || 0),
            kord_prestasi: Number(kordPrestasi || 0),
            pendamping_fisik_prestasi: Number(pendampingFisikPrestasi || 0),
            konsumsi_sabtu_minggu: Number(konsumsiSabtuMinggu || 0),
            deduction: Number(deduction || 0),
            status,
            notes,
            update_default_rate: updateDefaultRate,
          }),
        }
      );
      setItems(res.items);
      setEditing(null);
      setToast({
        type: "ok",
        text: `Honor ${editing.coach_name} berhasil disimpan.`,
      });
    } catch (err) {
      setToast({
        type: "err",
        text:
          err instanceof ApiError ? err.message : "Gagal menyimpan honor pelatih.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkPaid(row: CoachHonorariumRow) {
    setToast(null);
    try {
      const nextStatus = row.status === "dibayar" ? "draft" : "dibayar";
      const res = await apiFetch<{ items: CoachHonorariumRow[] }>(
        `/api/honor/${row.coach_id}`,
        {
          method: "PUT",
          body: JSON.stringify({
            period_month: month,
            sessions_count: row.sessions_count,
            rate_per_session: row.rate_per_session,
            bonus: row.bonus,
            kord_pemula: row.kord_pemula ?? 0,
            kord_prestasi: row.kord_prestasi ?? 0,
            pendamping_fisik_prestasi: row.pendamping_fisik_prestasi ?? 0,
            konsumsi_sabtu_minggu: row.konsumsi_sabtu_minggu ?? 0,
            deduction: row.deduction,
            status: nextStatus,
            notes: row.notes,
          }),
        }
      );
      setItems(res.items);
      setToast({
        type: "ok",
        text:
          nextStatus === "dibayar"
            ? `Honor ${row.coach_name} ditandai sudah dibayar.`
            : `Status honor ${row.coach_name} dikembalikan ke Draft.`,
      });
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal memperbarui status.",
      });
    }
  }

  const totalHonor = items.reduce((sum, item) => sum + item.total_amount, 0);
  const totalPaid = items
    .filter((i) => i.status === "dibayar")
    .reduce((sum, item) => sum + item.total_amount, 0);
  const totalPending = totalHonor - totalPaid;
  const totalSessions = items.reduce((sum, item) => sum + item.sessions_count, 0);

  const previewTotal = Math.max(
    0,
    Number(sessionsCount || 0) * Number(ratePerSession || 0) +
      Number(bonus || 0) +
      Number(kordPemula || 0) +
      Number(kordPrestasi || 0) +
      Number(pendampingFisikPrestasi || 0) +
      Number(konsumsiSabtuMinggu || 0) -
      Number(deduction || 0)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Honor Pelatih
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Perhitungan honor bulanan berdasarkan kehadiran pelatih dan tarif per
            sesi latihan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            aria-label="Pilih bulan periode honor"
            className="min-h-11 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
          />
          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncFromAttendance}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Sinkronkan dari Absensi
          </button>
        </div>
      </div>

      {error && <InlineAlert variant="error" message={error} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 p-5 text-white shadow-xs">
          <Wallet
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
              Total Honor ({formatMonthIndo(month)})
            </span>
            <div className="rounded-xl border border-white/20 bg-white/15 p-2">
              <Wallet className="h-4.5 w-4.5 text-white" aria-hidden="true" />
            </div>
          </div>
          <p className="relative mt-3 text-2xl font-extrabold">
            {formatRupiah(totalHonor)}
          </p>
          <p className="relative mt-1 text-xs font-medium text-blue-100">
            Akumulasi seluruh pelatih aktif
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-700 to-emerald-800 p-5 text-white shadow-xs">
          <CheckCircle2
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
              Sudah Dibayar
            </span>
            <div className="rounded-xl border border-white/20 bg-white/15 p-2">
              <CheckCircle2 className="h-4.5 w-4.5 text-white" aria-hidden="true" />
            </div>
          </div>
          <p className="relative mt-3 text-2xl font-extrabold">
            {formatRupiah(totalPaid)}
          </p>
          <p className="relative mt-1 text-xs font-medium text-emerald-100">
            Honor yang telah disalurkan
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-orange-700 to-amber-700 p-5 text-white shadow-xs">
          <Clock
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-100">
              Belum Dibayar
            </span>
            <div className="rounded-xl border border-white/20 bg-white/15 p-2">
              <Clock className="h-4.5 w-4.5 text-white" aria-hidden="true" />
            </div>
          </div>
          <p className="relative mt-3 text-2xl font-extrabold">
            {formatRupiah(totalPending)}
          </p>
          <p className="relative mt-1 text-xs font-medium text-amber-100">
            Menunggu proses pencairan
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600 to-purple-700 p-5 text-white shadow-xs">
          <CalendarCheck
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-violet-100">
              Total Sesi Terhitung
            </span>
            <div className="rounded-xl border border-white/20 bg-white/15 p-2">
              <CalendarCheck className="h-4.5 w-4.5 text-white" aria-hidden="true" />
            </div>
          </div>
          <p className="relative mt-3 text-2xl font-extrabold">
            {totalSessions} Sesi
          </p>
          <p className="relative mt-1 text-xs font-medium text-violet-100">
            Berdasarkan kehadiran tercatat
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-8 text-center text-sm font-medium text-slate-600">
            Memuat data honor pelatih...
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center">
            <Wallet className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
            <p className="mt-2 text-sm font-bold text-slate-800">
              Belum ada data pelatih aktif
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Tambahkan pelatih terlebih dahulu di Master Data untuk menghitung
              honor bulanan.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3.5">Pelatih</th>
                  <th className="px-4 py-3.5">Hadir Absensi</th>
                  <th className="px-4 py-3.5">Sesi Dihitung</th>
                  <th className="px-4 py-3.5">Tarif / Sesi</th>
                  <th className="px-4 py-3.5">Kord Pemula</th>
                  <th className="px-4 py-3.5">Kord Prestasi</th>
                  <th className="px-4 py-3.5">Pendamping Fisik</th>
                  <th className="px-4 py-3.5">Konsumsi Pagi</th>
                  <th className="px-4 py-3.5">Bonus / Potongan</th>
                  <th className="px-4 py-3.5">Total Honor</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row) => (
                  <tr key={row.coach_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-slate-900">{row.coach_name}</p>
                      <p className="font-mono text-xs text-slate-500">
                        {row.coach_code}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-700">
                      {row.attended_sessions} kali
                    </td>
                    <td className="px-4 py-3.5 font-bold text-slate-900">
                      {row.sessions_count} sesi
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {formatRupiah(row.rate_per_session)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {formatRupiah(row.kord_pemula ?? 0)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {formatRupiah(row.kord_prestasi ?? 0)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {formatRupiah(row.pendamping_fisik_prestasi ?? 0)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {formatRupiah(row.konsumsi_sabtu_minggu ?? 0)}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span className="text-emerald-800 font-semibold">
                        +{formatRupiah(row.bonus)}
                      </span>
                      <span className="mx-1 text-slate-400">/</span>
                      <span className="text-rose-800 font-semibold">
                        -{formatRupiah(row.deduction)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-extrabold text-[#153c78]">
                      {formatRupiah(row.total_amount)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold ${
                          row.status === "dibayar"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-amber-200 bg-amber-50 text-amber-800"
                        }`}
                      >
                        {row.status === "dibayar" ? "Dibayar" : "Draft"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(row)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Atur
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMarkPaid(row)}
                          className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                            row.status === "dibayar"
                              ? "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                              : "bg-emerald-700 text-white hover:bg-emerald-800"
                          }`}
                        >
                          {row.status === "dibayar" ? (
                            "Batal Lunas"
                          ) : (
                            <>
                              <CheckCircle2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              Bayar
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditing(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="honor-modal-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2
                  id="honor-modal-title"
                  className="text-lg font-extrabold text-slate-900"
                >
                  Atur Honor: {editing.coach_name}
                </h2>
                <p className="text-xs text-slate-600">
                  Periode {formatMonthIndo(month)} (Hadir di absensi:{" "}
                  {editing.attended_sessions} kali)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Tutup dialog honor"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="hn-sessions"
                    className="mb-1 block text-xs font-bold text-slate-700"
                  >
                    Jumlah Sesi Dihitung
                  </label>
                  <input
                    id="hn-sessions"
                    type="number"
                    min={0}
                    required
                    value={sessionsCount}
                    onChange={(e) => setSessionsCount(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="hn-rate"
                    className="mb-1 block text-xs font-bold text-slate-700"
                  >
                    Tarif per Sesi (Rp)
                  </label>
                  <input
                    id="hn-rate"
                    type="number"
                    min={0}
                    step={5000}
                    required
                    value={ratePerSession}
                    onChange={(e) => setRatePerSession(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={updateDefaultRate}
                  onChange={(e) => setUpdateDefaultRate(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Simpan tarif/sesi ini sebagai tarif default pelatih
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="hn-bonus"
                    className="mb-1 block text-xs font-bold text-slate-700"
                  >
                    Bonus / Tunjangan (Rp)
                  </label>
                  <input
                    id="hn-bonus"
                    type="number"
                    min={0}
                    step={5000}
                    value={bonus}
                    onChange={(e) => setBonus(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="hn-deduction"
                    className="mb-1 block text-xs font-bold text-slate-700"
                  >
                    Potongan (Rp)
                  </label>
                  <input
                    id="hn-deduction"
                    type="number"
                    min={0}
                    step={5000}
                    value={deduction}
                    onChange={(e) => setDeduction(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="hn-kord-pemula"
                    className="mb-1 block text-xs font-bold text-slate-700"
                  >
                    Kord Pemula (Rp)
                  </label>
                  <input
                    id="hn-kord-pemula"
                    type="number"
                    min={0}
                    step={5000}
                    value={kordPemula}
                    onChange={(e) => setKordPemula(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="hn-kord-prestasi"
                    className="mb-1 block text-xs font-bold text-slate-700"
                  >
                    Kord Prestasi (Rp)
                  </label>
                  <input
                    id="hn-kord-prestasi"
                    type="number"
                    min={0}
                    step={5000}
                    value={kordPrestasi}
                    onChange={(e) => setKordPrestasi(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="hn-pendamping-fisik"
                    className="mb-1 block text-xs font-bold text-slate-700"
                  >
                    Pendamping Fisik Prestasi (Rp)
                  </label>
                  <input
                    id="hn-pendamping-fisik"
                    type="number"
                    min={0}
                    step={5000}
                    value={pendampingFisikPrestasi}
                    onChange={(e) => setPendampingFisikPrestasi(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="hn-konsumsi-weekend"
                    className="mb-1 block text-xs font-bold text-slate-700"
                  >
                    Konsumsi Sabtu/Minggu Pagi (Rp)
                  </label>
                  <input
                    id="hn-konsumsi-weekend"
                    type="number"
                    min={0}
                    step={5000}
                    value={konsumsiSabtuMinggu}
                    onChange={(e) => setKonsumsiSabtuMinggu(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="hn-status"
                    className="mb-1 block text-xs font-bold text-slate-700"
                  >
                    Status Pembayaran
                  </label>
                  <select
                    id="hn-status"
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as "draft" | "dibayar")
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:outline-none"
                  >
                    <option value="draft">Draft (Belum Dibayar)</option>
                    <option value="dibayar">Sudah Dibayar</option>
                  </select>
                </div>
                <div className="flex flex-col justify-center rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    Total Diterima
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-lg font-extrabold text-[#153c78]">
                    <Coins className="h-4 w-4" aria-hidden="true" />
                    {formatRupiah(previewTotal)}
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="hn-notes"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  Catatan
                </label>
                <input
                  id="hn-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Tambahan transport kejuaraan"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="min-h-10 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-10 rounded-xl bg-[#153c78] px-5 py-2 text-sm font-bold text-white hover:bg-[#0f2d5c] disabled:opacity-60"
                >
                  {saving ? "Menyimpan..." : "Simpan Honor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
