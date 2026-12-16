import { useEffect, useState } from "react";
import {
  Award,
  CalendarCheck,
  CreditCard,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import {
  currentYm,
  formatDateIndo,
  formatMonthIndo,
  formatRupiah,
  todayYmd,
} from "../lib/format";
import type { DashboardData, User } from "../types";
import type { NavPage } from "../components/Layout";
import { AttendanceBadge, SppBadge } from "../components/StatusBadge";

interface DashboardPageProps {
  user: User;
  onNavigate: (page: NavPage) => void;
}

export function DashboardPage({ user, onNavigate }: DashboardPageProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch<DashboardData>(
      `/api/dashboard?date=${todayYmd()}&month=${currentYm()}`
    )
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl bg-white border border-slate-200" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-2xl bg-white border border-slate-200"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-gradient-to-r from-cyan-700 via-cyan-600 to-blue-600 p-6 text-white shadow-lg shadow-cyan-700/15 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-100">
            Selamat Datang, {user.name}
          </p>
          <h1 className="font-brand mt-1 text-2xl font-extrabold uppercase tracking-tight">
            Dashboard TIRTA SANI GEMILANG
          </h1>
          <p className="mt-1 text-sm text-cyan-50/90">
            Ringkasan operasional hari ini ({formatDateIndo(data.date)}) & periode{" "}
            {formatMonthIndo(data.month)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate("student-attendance")}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-cyan-800 shadow-sm hover:bg-cyan-50 cursor-pointer"
          >
            <CalendarCheck className="h-4 w-4" />
            Absen Siswa
          </button>
          <button
            type="button"
            onClick={() => onNavigate("coach-attendance")}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-800/60 px-4 py-2.5 text-sm font-bold text-white ring-1 ring-white/25 hover:bg-cyan-800 cursor-pointer"
          >
            <UserCheck className="h-4 w-4" />
            Absen Pelatih
          </button>
        </div>
      </div>

      {user.role === "coach" && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-cyan-200 bg-cyan-50/70 p-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-bold text-slate-900">
              Status Kehadiran Anda Hari Ini
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {data.my_coach_attendance_today
                ? `Tercatat ${data.my_coach_attendance_today.status.toUpperCase()} pukul ${data.my_coach_attendance_today.check_in_time || "-"} • Materi: ${data.my_coach_attendance_today.session_topic || "-"}`
                : "Anda belum melakukan absensi pelatih hari ini (batas 21.00 WIB)."}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <AttendanceBadge
              status={data.my_coach_attendance_today?.status || null}
            />
            <button
              type="button"
              onClick={() => onNavigate("coach-attendance")}
              className="rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-cyan-700 cursor-pointer"
            >
              {data.my_coach_attendance_today ? "Perbarui Absen" : "Check-In Sekarang"}
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Siswa Aktif
            </span>
            <div className="rounded-xl bg-cyan-50 p-2 text-cyan-600">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-slate-900">
            {data.counts.active_students}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Terbagi di {data.counts.active_classes} kategori kelas
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Absensi Siswa Hari Ini
            </span>
            <div className="rounded-xl bg-emerald-50 p-2 text-emerald-600">
              <CalendarCheck className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-slate-900">
            {data.student_attendance_today.hadir}
            <span className="text-base font-semibold text-slate-400">
              {" "}
              / {data.counts.active_students}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Izin: {data.student_attendance_today.izin} • Sakit:{" "}
            {data.student_attendance_today.sakit} • Alpha:{" "}
            {data.student_attendance_today.alpha}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Kehadiran Pelatih
            </span>
            <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600">
              <Award className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-slate-900">
            {data.coach_attendance_today.hadir}
            <span className="text-base font-semibold text-slate-400">
              {" "}
              / {data.counts.active_coaches}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Pelatih hadir hari ini</p>
        </div>

        {data.spp_summary ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                SPP Terkumpul
              </span>
              <div className="rounded-xl bg-amber-50 p-2 text-amber-600">
                <Wallet className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-900">
              {formatRupiah(data.spp_summary.total_collected)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {data.spp_summary.lunas_count} lunas •{" "}
              {data.spp_summary.belum_lunas_count +
                data.spp_summary.sebagian_count}{" "}
              menunggak/sebagian
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Kategori Kelas
              </span>
              <div className="rounded-xl bg-sky-50 p-2 text-sky-600">
                <TrendingUp className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-slate-900">
              {data.counts.active_classes}
            </p>
            <p className="mt-1 text-xs text-slate-500">Program latihan aktif</p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Program Kelas & Siswa Aktif
            </h2>
            {user.role === "admin" && (
              <button
                type="button"
                onClick={() => onNavigate("classes")}
                className="text-xs font-semibold text-cyan-600 hover:text-cyan-700 cursor-pointer"
              >
                Kelola Kelas →
              </button>
            )}
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {data.classes_breakdown.map((cls) => (
              <div
                key={cls.id}
                className="flex items-center justify-between gap-4 py-3"
              >
                <div className="min-w-0">
                  <p className="font-bold text-slate-900">{cls.name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {cls.schedule_info || "Jadwal fleksibel"}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-slate-900">
                    {cls.student_count} Siswa
                  </p>
                  {user.role === "admin" && (
                    <p className="text-xs text-slate-500">
                      {formatRupiah(cls.monthly_fee)}/bln
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {user.role === "admin" && data.spp_summary ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Pembayaran SPP Terbaru
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("spp")}
                className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-600 hover:text-cyan-700 cursor-pointer"
              >
                <CreditCard className="h-3.5 w-3.5" />
                Kelola SPP →
              </button>
            </div>

            {data.recent_payments.length === 0 ? (
              <p className="mt-6 text-center text-sm text-slate-500">
                Belum ada transaksi pembayaran SPP.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {data.recent_payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        {p.student_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {p.class_name} • {formatMonthIndo(p.billing_month)} •{" "}
                        <span className="uppercase">{p.payment_method}</span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-emerald-700">
                        {formatRupiah(p.paid_amount)}
                      </p>
                      <div className="mt-0.5">
                        <SppBadge status={p.status} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">
              Panduan Cepat Pelatih
            </h2>
            <ul className="mt-4 space-y-3 text-sm text-slate-600">
              <li className="rounded-xl bg-slate-50 p-3">
                <span className="font-bold text-slate-900">1. Absensi Pelatih:</span>{" "}
                Check-in kehadiran beserta foto dokumentasi wajib sebelum pukul
                21.00 WIB pada hari yang sama.
              </li>
              <li className="rounded-xl bg-slate-50 p-3">
                <span className="font-bold text-slate-900">2. Absensi Siswa:</span>{" "}
                Tandai kehadiran siswa saat pemanasan berdasarkan kelas.
              </li>
              <li className="rounded-xl bg-slate-50 p-3">
                <span className="font-bold text-slate-900">3. Rapor & Kejuaraan:</span>{" "}
                Input hasil evaluasi kenaikan level & catatan waktu kejuaraan
                atlet agar langsung terlihat di Portal Orang Tua.
              </li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
