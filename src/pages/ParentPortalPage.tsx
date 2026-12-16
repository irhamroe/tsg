import { useEffect, useState } from "react";
import {
  Calendar,
  CalendarCheck,
  Clock,
  CreditCard,
  FileText,
  Printer,
  Trophy,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import {
  formatDateIndo,
  formatMonthIndo,
  formatRupiah,
  formatSwimTime,
} from "../lib/format";
import type {
  AttendanceStatus,
  CompetitionRecord,
  ScheduleItem,
  SppPayment,
  Student,
  StudentReport,
} from "../types";
import { AttendanceBadge, SppBadge } from "../components/StatusBadge";
import { ReceiptModal } from "../components/ReceiptModal";
import { PerformanceChart } from "../components/PerformanceChart";

interface ParentOverview {
  student: Student;
  schedules: ScheduleItem[];
  attendance: Array<{
    id: number;
    date: string;
    status: AttendanceStatus;
    notes: string;
    class_name: string;
  }>;
  attendance_stats: {
    hadir: number;
    izin: number;
    sakit: number;
    alpha: number;
  };
  payments: SppPayment[];
  reports: StudentReport[];
  competitions: CompetitionRecord[];
}

export function ParentPortalPage() {
  const [data, setData] = useState<ParentOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<
    "jadwal" | "kehadiran" | "spp" | "rapor" | "grafik"
  >("jadwal");
  const [receiptItem, setReceiptItem] = useState<SppPayment | null>(null);
  const [strokeFilter, setStrokeFilter] = useState("Gaya Bebas");

  useEffect(() => {
    apiFetch<ParentOverview>("/api/parent/overview")
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Memuat Portal Orang Tua...
      </div>
    );
  }

  const { student } = data;
  const chartRecs = data.competitions.filter(
    (c) => strokeFilter === "all" || c.stroke === strokeFilter
  );

  return (
    <div className="space-y-6">
      {/* Header Profil Anak */}
      <div className="rounded-2xl bg-gradient-to-r from-cyan-700 via-cyan-600 to-blue-600 p-6 text-white shadow-lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="font-brand text-xs font-bold uppercase tracking-wider text-cyan-100">
              Portal Orang Tua — TIRTA SANI GEMILANG
            </p>
            <h1 className="mt-1 text-2xl font-extrabold">{student.name}</h1>
            <p className="mt-1 text-sm text-cyan-50/90">
              NIS: {student.nis} • Kelas {student.class_name} ({student.level_name})
              • Status:{" "}
              <strong className="uppercase">{student.membership_status}</strong>
            </p>
          </div>
          <div className="flex gap-3 text-center">
            <div className="rounded-xl bg-white/15 px-4 py-2 backdrop-blur-xs">
              <p className="text-xl font-extrabold">
                {data.attendance_stats.hadir}
              </p>
              <p className="text-[11px] text-cyan-100">Total Hadir</p>
            </div>
            <div className="rounded-xl bg-white/15 px-4 py-2 backdrop-blur-xs">
              <p className="text-xl font-extrabold">{data.competitions.length}</p>
              <p className="text-[11px] text-cyan-100">Catatan Lomba</p>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "jadwal", label: "Jadwal Latihan", icon: Calendar },
          { id: "kehadiran", label: "Kehadiran Anak", icon: CalendarCheck },
          { id: "spp", label: "Tagihan & Kuitansi", icon: CreditCard },
          { id: "rapor", label: "Rapor Digital", icon: FileText },
          { id: "grafik", label: "Grafik & Kejuaraan", icon: Trophy },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() =>
                setTab(
                  t.id as "jadwal" | "kehadiran" | "spp" | "rapor" | "grafik"
                )
              }
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition cursor-pointer ${
                tab === t.id
                  ? "bg-cyan-600 text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === "jadwal" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.schedules.map((sc) => (
            <div
              key={sc.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <span className="inline-block rounded-lg bg-cyan-50 px-2.5 py-1 text-xs font-extrabold text-cyan-800">
                {sc.day_of_week}
              </span>
              <p className="mt-2 flex items-center gap-1.5 text-base font-extrabold text-slate-900">
                <Clock className="h-4 w-4 text-cyan-600" />
                {sc.start_time} - {sc.end_time} WIB
              </p>
              <p className="mt-1 text-xs text-slate-600">{sc.location}</p>
              <p className="mt-1 text-xs text-slate-500">
                Pelatih: <strong>{sc.coach_name || "Tim Pelatih TSG"}</strong>
              </p>
            </div>
          ))}
        </div>
      )}

      {tab === "kehadiran" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Hadir", data.attendance_stats.hadir, "text-emerald-700 bg-emerald-50"],
              ["Izin", data.attendance_stats.izin, "text-sky-700 bg-sky-50"],
              ["Sakit", data.attendance_stats.sakit, "text-amber-700 bg-amber-50"],
              ["Alpha", data.attendance_stats.alpha, "text-rose-700 bg-rose-50"],
            ].map(([label, val, cls]) => (
              <div key={label as string} className={`rounded-2xl p-4 ${cls}`}>
                <p className="text-xs font-bold uppercase">{label as string}</p>
                <p className="mt-1 text-2xl font-extrabold">{val as number}</p>
              </div>
            ))}
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Kelas</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Catatan Pelatih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.attendance.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-medium">
                      {formatDateIndo(a.date)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{a.class_name}</td>
                    <td className="px-4 py-3">
                      <AttendanceBadge status={a.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {a.notes || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "spp" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Periode</th>
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3 text-right">Tagihan</th>
                <th className="px-4 py-3 text-right">Terbayar</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Kuitansi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-bold">
                    {formatMonthIndo(p.billing_month)}
                    {p.bill_type === "cuti" && (
                      <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                        Charge Cuti
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{p.invoice_no}</td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {formatRupiah(p.amount)}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-emerald-700">
                    {formatRupiah(p.paid_amount)}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <SppBadge status={p.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    {p.paid_amount > 0 ? (
                      <button
                        type="button"
                        onClick={() => setReceiptItem(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Kuitansi
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">Menunggu</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "rapor" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.reports.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Belum ada rapor digital untuk anak Anda.
            </div>
          ) : (
            data.reports.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <span className="rounded-full bg-cyan-50 px-2.5 py-0.5 text-[11px] font-bold text-cyan-700">
                  {r.report_type === "perpindahan_prestasi"
                    ? "Rapor Perpindahan ke Prestasi"
                    : "Rapor Kenaikan Level Pemula"}
                </span>
                <h3 className="mt-2 text-base font-extrabold text-slate-900">
                  {r.period} ({formatDateIndo(r.test_date)})
                </h3>
                <p className="text-xs font-semibold text-cyan-700">
                  {r.current_level} → {r.target_level}
                </p>
                <div className="mt-3 grid grid-cols-5 gap-2 text-center text-xs">
                  {[
                    ["Napas", r.score_breathing],
                    ["Kaki", r.score_kick],
                    ["Gaya", r.score_stroke],
                    ["Tahan", r.score_endurance],
                    ["Sikap", r.score_discipline],
                  ].map(([k, v]) => (
                    <div key={k as string} className="rounded-lg bg-slate-50 p-2">
                      <p className="text-[10px] text-slate-500">{k as string}</p>
                      <p className="font-extrabold text-slate-900">
                        {v as number}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                  <strong>Catatan Pelatih:</strong> {r.coach_notes || "-"}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "grafik" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4">
            <span className="text-xs font-bold text-slate-600">
              Filter Gaya Renang:
            </span>
            <select
              value={strokeFilter}
              onChange={(e) => setStrokeFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold"
            >
              <option value="all">Semua Gaya</option>
              <option value="Gaya Bebas">Gaya Bebas</option>
              <option value="Gaya Dada">Gaya Dada</option>
              <option value="Gaya Punggung">Gaya Punggung</option>
              <option value="Gaya Kupu-Kupu">Gaya Kupu-Kupu</option>
              <option value="Gaya Ganti">Gaya Ganti</option>
            </select>
          </div>

          <PerformanceChart
            records={chartRecs}
            title={`Grafik Performa ${student.name} (${strokeFilter === "all" ? "Semua Gaya" : strokeFilter})`}
          />

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Kejuaraan</th>
                  <th className="px-4 py-3">Nomor</th>
                  <th className="px-4 py-3 text-right">Catatan Waktu</th>
                  <th className="px-4 py-3">Hasil</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...data.competitions].reverse().map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 text-xs">
                      {formatDateIndo(c.competition_date)}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">
                      {c.competition_name}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {c.distance_m}m {c.stroke} ({c.pool_length_m}m)
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-cyan-700">
                      {formatSwimTime(c.time_seconds)}
                    </td>
                    <td className="px-4 py-3 text-xs font-bold text-amber-700">
                      {c.placement || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ReceiptModal payment={receiptItem} onClose={() => setReceiptItem(null)} />
    </div>
  );
}
