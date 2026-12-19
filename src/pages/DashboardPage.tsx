import { useEffect, useState } from "react";
import {
  Award,
  CalendarCheck,
  CreditCard,
  LayoutGrid,
  TrendingUp,
  UserCheck,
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
        <div className="h-32 animate-pulse rounded-lg border border-[#e0e0df] bg-[#f7f6f6]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-lg border border-[#e0e0df] bg-[#f7f6f6]"
            />
          ))}
        </div>
      </div>
    );
  }

  const isAdmin = user.role === "admin";

  return (
    <div className="space-y-6">
      {/* Banner Informasi / Welcome Banner (Preserved) */}
      <div className="relative overflow-hidden rounded-lg bg-[#2e5bff] p-6 text-[#fcfcfd] sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-4 -bottom-6 grid grid-cols-2 gap-3 opacity-20"
        >
          <div className="h-16 w-16 rounded-lg border-2 border-[#fcfcfd]/70" />
          <div className="h-16 w-16 rounded-lg border-2 border-[#fcfcfd]/70" />
          <div className="h-16 w-16 rounded-lg border-2 border-[#fcfcfd]/70" />
          <div className="h-16 w-16 rounded-lg border-2 border-[#fcfcfd]/70" />
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center rounded-full bg-[#141314]/30 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#fcfcfd]">
              {isAdmin ? "Portal Admin" : "Portal Pelatih"}
            </span>
            <span className="text-xs font-medium text-[#f3f6ff]">
              @{user.username}
            </span>
          </div>

          <span className="inline-flex items-center gap-2 rounded-full bg-[#141314]/30 px-3 py-1 text-xs font-medium text-[#fcfcfd]">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-emerald-300"
            />
            {formatMonthIndo(data.month)} • {formatDateIndo(data.date)}
          </span>
        </div>

        <div className="relative mt-4 flex items-center gap-4">
          <div className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[#fcfcfd]/30 bg-[#141314]/20 sm:flex">
            <LayoutGrid className="h-6 w-6 text-[#fcfcfd]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-medium tracking-tight text-[#fcfcfd] sm:text-2xl">
              Selamat Datang, {user.name}
            </h1>
            <p className="mt-0.5 text-sm text-[#f3f6ff]">
              Sistem Manajemen Club Renang Tirta Sani Gemilang • Pembinaan Pemula
              & Prestasi
            </p>
          </div>
        </div>
      </div>

      {user.role === "coach" && (
        <div className="flex flex-col justify-between gap-3 rounded-lg border border-[#e0e0df] bg-[#f7f6f6] p-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-[#201f20]">
              Status Kehadiran Anda Hari Ini
            </p>
            <p className="mt-0.5 text-xs text-[#494949]">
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
              className="min-h-10 rounded-full bg-[#2e5bff] px-5 py-2 text-xs font-semibold text-[#fcfcfd] transition hover:bg-[#1f4ae6] cursor-pointer"
            >
              {data.my_coach_attendance_today
                ? "Perbarui Absen"
                : "Check-In Sekarang"}
            </button>
          </div>
        </div>
      )}

      {/* 4 Flat KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#e0e0df] bg-[#f7f6f6] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#606060]">
              Atlet Aktif
            </span>
            <div className="rounded-lg border border-[#e0e0df] bg-white p-2">
              <Users className="h-4.5 w-4.5 text-[#2e5bff]" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-medium tracking-tight text-[#201f20]">
            {data.counts.active_students}
          </p>
          <p className="mt-1 text-xs text-[#494949]">
            Terbagi di {data.counts.active_classes} kategori kelas
          </p>
        </div>

        <div className="rounded-lg border border-[#e0e0df] bg-[#f7f6f6] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#606060]">
              Absensi Atlet Hari Ini
            </span>
            <div className="rounded-lg border border-[#e0e0df] bg-white p-2">
              <CalendarCheck
                className="h-4.5 w-4.5 text-emerald-700"
                aria-hidden="true"
              />
            </div>
          </div>
          <p className="mt-3 text-3xl font-medium tracking-tight text-[#201f20]">
            {data.student_attendance_today.hadir}
            <span className="text-base font-normal text-[#606060]">
              {" "}
              / {data.counts.active_students}
            </span>
          </p>
          <p className="mt-1 text-xs text-[#494949]">
            Izin: {data.student_attendance_today.izin} • Sakit:{" "}
            {data.student_attendance_today.sakit} • Alpha:{" "}
            {data.student_attendance_today.alpha}
          </p>
        </div>

        <div className="rounded-lg border border-[#e0e0df] bg-[#f7f6f6] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#606060]">
              Kehadiran Pelatih
            </span>
            <div className="rounded-lg border border-[#e0e0df] bg-white p-2">
              <Award className="h-4.5 w-4.5 text-amber-700" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-medium tracking-tight text-[#201f20]">
            {data.coach_attendance_today.hadir}
            <span className="text-base font-normal text-[#606060]">
              {" "}
              / {data.counts.active_coaches}
            </span>
          </p>
          <p className="mt-1 text-xs text-[#494949]">
            Pelatih hadir hari ini
          </p>
        </div>

        {data.spp_summary ? (
          <div className="rounded-lg border border-[#e0e0df] bg-[#f7f6f6] p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#606060]">
                SPP Terkumpul
              </span>
              <div className="rounded-lg border border-[#e0e0df] bg-white p-2">
                <Wallet className="h-4.5 w-4.5 text-violet-700" aria-hidden="true" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-medium tracking-tight text-[#201f20]">
              {formatRupiah(data.spp_summary.total_collected)}
            </p>
            <p className="mt-1 text-xs text-[#494949]">
              {data.spp_summary.lunas_count} lunas •{" "}
              {data.spp_summary.belum_lunas_count +
                data.spp_summary.sebagian_count}{" "}
              menunggak/sebagian
            </p>
          </div>
        ) : (
          <div className="rounded-lg border border-[#e0e0df] bg-[#f7f6f6] p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#606060]">
                Kategori Kelas
              </span>
              <div className="rounded-lg border border-[#e0e0df] bg-white p-2">
                <TrendingUp
                  className="h-4.5 w-4.5 text-violet-700"
                  aria-hidden="true"
                />
              </div>
            </div>
            <p className="mt-3 text-3xl font-medium tracking-tight text-[#201f20]">
              {data.counts.active_classes}
            </p>
            <p className="mt-1 text-xs text-[#494949]">
              Program latihan aktif
            </p>
          </div>
        )}
      </div>

      {/* Main Flat Operational Card */}
      <div className="rounded-lg border border-[#e0e0df] bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[#e0e0df] pb-5 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Waves className="h-5 w-5 text-[#2e5bff]" aria-hidden="true" />
              <h2 className="text-lg font-medium text-[#201f20]">
                Program Kelas & Operasional Latihan
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-emerald-600"
                />
                Aktif
              </span>
            </div>
            <p className="mt-1 text-xs text-[#606060]">
              Ringkasan kategori kelas renang beserta jumlah atlet aktif pada
              periode berjalan.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate("student-attendance")}
              className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#2e5bff] px-5 py-2 text-xs font-semibold text-[#fcfcfd] transition hover:bg-[#1f4ae6] cursor-pointer"
            >
              <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              Absensi Atlet
            </button>
            <button
              type="button"
              onClick={() => onNavigate("coach-attendance")}
              className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#141314] px-5 py-2 text-xs font-semibold text-[#fcfcfd] transition hover:bg-[#2b2a2b] cursor-pointer"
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
              className="flex flex-col justify-between gap-4 rounded-lg border border-[#e0e0df] bg-[#f7f6f6] p-5 transition hover:border-[#2e5bff]/45"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-medium text-[#201f20]">
                      Kelas {cls.name}
                    </h3>
                    {isAdmin && (
                      <span className="rounded-full border border-[#e0e0df] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#2e5bff]">
                        {formatRupiah(cls.monthly_fee)}/bln
                      </span>
                    )}
                  </div>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    Aktif
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#494949]">
                  {cls.schedule_info || "Jadwal latihan reguler"}
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-[#e0e0df] pt-3">
                <p className="text-xs font-medium text-[#606060]">
                  Atlet Terdaftar:{" "}
                  <strong className="text-[#201f20]">
                    {cls.student_count} Atlet
                  </strong>
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate("students")}
                  className="inline-flex items-center rounded-full border border-[#e0e0df] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#201f20] transition hover:border-[#2e5bff]/40 hover:text-[#2e5bff] cursor-pointer"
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
        <div className="rounded-lg border border-[#e0e0df] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CreditCard
                className="h-5 w-5 text-[#2e5bff]"
                aria-hidden="true"
              />
              <h2 className="text-base font-medium text-[#201f20]">
                Pembayaran SPP Terbaru
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("spp")}
              className="rounded-full border border-[#e0e0df] bg-[#f7f6f6] px-4 py-1.5 text-xs font-semibold text-[#201f20] transition hover:border-[#2e5bff]/40 hover:text-[#2e5bff] cursor-pointer"
            >
              Kelola Pembayaran SPP
            </button>
          </div>

          {data.recent_payments.length === 0 ? (
            <p className="mt-6 text-center text-sm text-[#606060]">
              Belum ada transaksi pembayaran SPP.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[#e0e0df]">
              {data.recent_payments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#201f20]">
                      {p.student_name}
                    </p>
                    <p className="text-xs text-[#606060]">
                      {p.class_name} • {formatMonthIndo(p.billing_month)} •{" "}
                      <span className="uppercase">{p.payment_method}</span>
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold text-emerald-700">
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
        <div className="rounded-lg border border-[#e0e0df] bg-white p-6">
          <h2 className="text-base font-medium text-[#201f20]">
            Panduan Cepat Pelatih
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-lg border border-[#e0e0df] bg-[#f7f6f6] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#2e5bff]">
                1. Absensi Pelatih
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#494949]">
                Check-in kehadiran beserta foto dokumentasi wajib sebelum pukul
                21.00 WIB pada hari yang sama.
              </p>
            </div>
            <div className="rounded-lg border border-[#e0e0df] bg-[#f7f6f6] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                2. Absensi Atlet
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#494949]">
                Tandai kehadiran atlet saat pemanasan berdasarkan kategori kelas
                Pemula atau Prestasi.
              </p>
            </div>
            <div className="rounded-lg border border-[#e0e0df] bg-[#f7f6f6] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">
                3. Rapor & Kejuaraan
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#494949]">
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
