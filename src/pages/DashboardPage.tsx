import { useEffect, useState } from "react";
import {
  ArrowRight,
  Award,
  BellRing,
  CalendarCheck,
  CreditCard,
  LayoutGrid,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  Waves,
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
        <div className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      </div>
    );
  }

  const isAdmin = user.role === "admin";

  return (
    <div className="space-y-6">
      {/* Hero Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-700 p-6 text-white shadow-sm">
        {/* Subtle decorative geometric grid watermark on right */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-4 -bottom-6 grid grid-cols-2 gap-3 opacity-15"
        >
          <div className="h-16 w-16 rounded-2xl border-4 border-white/70" />
          <div className="h-16 w-16 rounded-2xl border-4 border-white/70" />
          <div className="h-16 w-16 rounded-2xl border-4 border-white/70" />
          <div className="h-16 w-16 rounded-2xl border-4 border-white/70" />
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white">
              {isAdmin ? "Portal Admin" : "Portal Pelatih"}
            </span>
            <span className="text-xs font-semibold text-blue-100">
              @{user.username}
            </span>
          </div>

          <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-emerald-300"
            />
            {formatMonthIndo(data.month)} • {formatDateIndo(data.date)}
          </span>
        </div>

        <div className="relative mt-4 flex items-center gap-4">
          <div className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/15 sm:flex">
            <LayoutGrid className="h-6 w-6 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              Selamat Datang, {user.name}
            </h1>
            <p className="mt-0.5 text-sm text-blue-100">
              Sistem Manajemen Club Renang Tirta Sani Gemilang • Pembinaan Pemula
              & Prestasi
            </p>
          </div>
        </div>
      </div>

      {isAdmin && (data.new_registrations_count ?? 0) > 0 && (
        <div
          role="status"
          className="flex flex-col justify-between gap-4 rounded-2xl border border-amber-300 bg-amber-50 p-5 shadow-xs lg:flex-row lg:items-center"
        >
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-100 text-amber-800">
              <BellRing className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-extrabold text-amber-950">
                  Notifikasi Pendaftar Baru
                </p>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                  <UserPlus className="h-3 w-3" aria-hidden="true" />
                  {data.new_registrations_count} Pendaftar Baru
                </span>
              </div>
              <p className="mt-1 text-xs text-amber-900">
                Ada calon atlet baru yang mengirim formulir pendaftaran dan menunggu verifikasi admin:
              </p>
              {data.new_registrations && data.new_registrations.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {data.new_registrations.map((reg) => (
                    <span
                      key={reg.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800"
                    >
                      <span className="font-mono font-bold text-blue-700">
                        {reg.reg_no}
                      </span>
                      <span>• {reg.full_name}</span>
                      {(reg.training_location || reg.desired_class_name) && (
                        <span className="text-slate-500">
                          ({[reg.desired_class_name, reg.training_location].filter(Boolean).join(" - ")})
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate("registrations-list")}
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 self-start rounded-xl bg-amber-700 px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-amber-800 lg:self-center cursor-pointer"
          >
            Lihat Pendaftar Baru
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {user.role === "coach" && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-blue-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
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
              className="min-h-10 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 cursor-pointer"
            >
              {data.my_coach_attendance_today
                ? "Perbarui Absen"
                : "Check-In Sekarang"}
            </button>
          </div>
        </div>
      )}

      {/* 4 Color-Coded KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 p-5 text-white shadow-xs">
          <Users
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
              Atlet Aktif
            </span>
            <div className="rounded-xl border border-white/20 bg-white/15 p-2">
              <Users className="h-4.5 w-4.5 text-white" aria-hidden="true" />
            </div>
          </div>
          <p className="relative mt-3 text-3xl font-extrabold">
            {data.counts.active_students}
          </p>
          <p className="relative mt-1 text-xs font-medium text-blue-100">
            Terbagi di {data.counts.active_classes} kategori kelas
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-700 to-emerald-800 p-5 text-white shadow-xs">
          <CalendarCheck
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
              Absensi Atlet Hari Ini
            </span>
            <div className="rounded-xl border border-white/20 bg-white/15 p-2">
              <CalendarCheck
                className="h-4.5 w-4.5 text-white"
                aria-hidden="true"
              />
            </div>
          </div>
          <p className="relative mt-3 text-3xl font-extrabold">
            {data.student_attendance_today.hadir}
            <span className="text-base font-bold text-emerald-100">
              {" "}
              / {data.counts.active_students}
            </span>
          </p>
          <p className="relative mt-1 text-xs font-medium text-emerald-100">
            Izin: {data.student_attendance_today.izin} • Sakit:{" "}
            {data.student_attendance_today.sakit} • Alpha:{" "}
            {data.student_attendance_today.alpha}
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-orange-700 to-amber-700 p-5 text-white shadow-xs">
          <Award
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-100">
              Kehadiran Pelatih
            </span>
            <div className="rounded-xl border border-white/20 bg-white/15 p-2">
              <Award className="h-4.5 w-4.5 text-white" aria-hidden="true" />
            </div>
          </div>
          <p className="relative mt-3 text-3xl font-extrabold">
            {data.coach_attendance_today.hadir}
            <span className="text-base font-bold text-amber-100">
              {" "}
              / {data.counts.active_coaches}
            </span>
          </p>
          <p className="relative mt-1 text-xs font-medium text-amber-100">
            Pelatih hadir hari ini
          </p>
        </div>

        {data.spp_summary ? (
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600 to-purple-700 p-5 text-white shadow-xs">
            <Wallet
              aria-hidden="true"
              className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
            />
            <div className="relative flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-violet-100">
                SPP Terkumpul
              </span>
              <div className="rounded-xl border border-white/20 bg-white/15 p-2">
                <Wallet className="h-4.5 w-4.5 text-white" aria-hidden="true" />
              </div>
            </div>
            <p className="relative mt-3 text-2xl font-extrabold">
              {formatRupiah(data.spp_summary.total_collected)}
            </p>
            <p className="relative mt-1 text-xs font-medium text-violet-100">
              {data.spp_summary.lunas_count} lunas •{" "}
              {data.spp_summary.belum_lunas_count +
                data.spp_summary.sebagian_count}{" "}
              menunggak/sebagian
            </p>
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600 to-purple-700 p-5 text-white shadow-xs">
            <TrendingUp
              aria-hidden="true"
              className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
            />
            <div className="relative flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-violet-100">
                Kategori Kelas
              </span>
              <div className="rounded-xl border border-white/20 bg-white/15 p-2">
                <TrendingUp
                  className="h-4.5 w-4.5 text-white"
                  aria-hidden="true"
                />
              </div>
            </div>
            <p className="relative mt-3 text-3xl font-extrabold">
              {data.counts.active_classes}
            </p>
            <p className="relative mt-1 text-xs font-medium text-violet-100">
              Program latihan aktif
            </p>
          </div>
        )}
      </div>

      {/* Main White Operational Card (matching reference screenshot structure) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Waves className="h-5 w-5 text-blue-700" aria-hidden="true" />
              <h2 className="text-lg font-extrabold text-slate-900">
                Program Kelas & Operasional Latihan
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-emerald-600"
                />
                Aktif
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Ringkasan kategori kelas renang beserta jumlah atlet aktif pada
              periode berjalan.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate("student-attendance")}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-blue-700 cursor-pointer"
            >
              <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              Absensi Atlet
            </button>
            <button
              type="button"
              onClick={() => onNavigate("coach-attendance")}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800 cursor-pointer"
            >
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              Absensi Pelatih
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.classes_breakdown.map((cls) => (
            <div
              key={cls.id}
              className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 transition hover:border-blue-300"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-extrabold text-slate-900">
                      Kelas {cls.name}
                    </h3>
                    {isAdmin && (
                      <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                        {formatRupiah(cls.monthly_fee)}/bln
                      </span>
                    )}
                  </div>
                  <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    Aktif
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">
                  {cls.schedule_info || "Jadwal latihan reguler"}
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <p className="text-xs font-medium text-slate-600">
                  Atlet Terdaftar:{" "}
                  <strong className="text-slate-900">
                    {cls.student_count} Atlet
                  </strong>
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate("students")}
                  className="inline-flex items-center rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-bold text-blue-700 transition hover:bg-blue-100 cursor-pointer"
                >
                  Lihat Atlet
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Secondary Section: Recent SPP Payments (Admin) or Quick Guide (Coach) */}
      {isAdmin && data.spp_summary ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CreditCard
                className="h-5 w-5 text-blue-700"
                aria-hidden="true"
              />
              <h2 className="text-base font-extrabold text-slate-900">
                Pembayaran SPP Terbaru
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("spp")}
              className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100 cursor-pointer"
            >
              Kelola Pembayaran SPP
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
                    <p className="truncate font-bold text-slate-900">
                      {p.student_name}
                    </p>
                    <p className="text-xs text-slate-600">
                      {p.class_name} • {formatMonthIndo(p.billing_month)} •{" "}
                      <span className="uppercase">{p.payment_method}</span>
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-extrabold text-emerald-700">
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
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-extrabold text-slate-900">
            Panduan Cepat Pelatih
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wide text-blue-700">
                1. Absensi Pelatih
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                Check-in kehadiran beserta foto dokumentasi wajib sebelum pukul
                21.00 WIB pada hari yang sama.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wide text-emerald-700">
                2. Absensi Atlet
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                Tandai kehadiran atlet saat pemanasan berdasarkan kategori kelas
                Pemula atau Prestasi.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wide text-violet-700">
                3. Rapor & Kejuaraan
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                Input hasil evaluasi kenaikan level & catatan waktu lomba agar
                langsung terlihat di Portal Atlet & Orang Tua.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
