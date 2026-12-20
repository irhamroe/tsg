import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Award,
  Calendar,
  CalendarCheck,
  Clock,
  CreditCard,
  FileText,
  Printer,
  Save,
  Trophy,
  UserCog,
  Waves,
} from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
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
import { InlineAlert, useAppAlert } from "../components/ModernAlertProvider";
import {
  AthleteProfileFields,
  isAthleteProfileComplete,
  studentToProfileValues,
  type AthleteProfileValues,
} from "../components/AthleteProfileFields";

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
  const { showAlert } = useAppAlert();
  const [data, setData] = useState<ParentOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<
    "jadwal" | "kehadiran" | "spp" | "rapor" | "grafik" | "biodata"
  >("jadwal");
  const [receiptItem, setReceiptItem] = useState<SppPayment | null>(null);
  const [strokeFilter, setStrokeFilter] = useState("Gaya Bebas");
  const [profileForm, setProfileForm] = useState<AthleteProfileValues | null>(
    null
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    apiFetch<ParentOverview>("/api/parent/overview")
      .then((res) => {
        setData(res);
        setProfileForm(studentToProfileValues(res.student));
      })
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
  const profileComplete = isAthleteProfileComplete(student);
  const unpaidCount = data.payments.filter((p) => p.status !== "lunas").length;
  const chartRecs = data.competitions.filter(
    (c) => strokeFilter === "all" || c.stroke === strokeFilter
  );

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    if (!profileForm) return;
    setSavingProfile(true);
    setProfileFeedback(null);
    try {
      const res = await apiFetch<{ student: Student }>("/api/parent/profile", {
        method: "PUT",
        body: JSON.stringify({
          name: profileForm.name,
          nickname: profileForm.nickname,
          gender: profileForm.gender,
          birth_place: profileForm.birthPlace,
          birth_date: profileForm.birthDate,
          address: profileForm.address,
          school_origin: profileForm.schoolOrigin,
          school_grade: profileForm.schoolGrade,
          shirt_size: profileForm.shirtSize,
          has_swimming_course: profileForm.hasSwimmingCourse,
          training_location: profileForm.trainingLocation,
          student_photo: profileForm.studentPhoto,
          parent_name: profileForm.parentName,
          parent_phone: profileForm.parentPhone,
        }),
      });
      setData((prev) => (prev ? { ...prev, student: res.student } : prev));
      setProfileForm(studentToProfileValues(res.student));
      setProfileFeedback({
        type: "ok",
        text: "Kelengkapan data atlet berhasil disimpan.",
      });
      showAlert("success", "Kelengkapan data atlet berhasil disimpan.");
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Gagal menyimpan kelengkapan data atlet.";
      setProfileFeedback({
        type: "err",
        text: msg,
      });
      showAlert("error", msg);
    } finally {
      setSavingProfile(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Profil Atlet */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-700 p-6 text-white shadow-sm">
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
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white">
              Portal Atlet & Orang Tua
            </span>
            <span className="font-mono text-xs font-bold text-blue-100">
              NIA {student.nis}
            </span>
          </div>

          <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-emerald-300"
            />
            {student.learning_period} • Status:{" "}
            <strong className="uppercase">{student.membership_status}</strong>
          </span>
        </div>

        <div className="relative mt-4 flex items-center gap-4">
          {student.student_photo ? (
            <img
              src={student.student_photo}
              alt={`Foto ${student.name}`}
              className="h-16 w-14 shrink-0 rounded-xl border-2 border-white/40 bg-white object-cover"
            />
          ) : (
            <div className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/15 sm:flex">
              <Waves className="h-7 w-7 text-white" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="truncate text-xl font-extrabold tracking-tight sm:text-2xl">
              {student.name}
            </h1>
            <p className="mt-0.5 text-sm text-blue-100">
              Tirta Sani Gemilang • Kelas {student.class_name} (
              {student.training_location || student.level_name})
            </p>
          </div>
        </div>
      </div>

      {/* 4 Color-Coded KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 p-5 text-white shadow-xs">
          <Waves
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
              Kategori & Lokasi
            </span>
            <div className="rounded-xl border border-white/20 bg-white/15 p-2">
              <Waves className="h-4.5 w-4.5 text-white" aria-hidden="true" />
            </div>
          </div>
          <p className="relative mt-3 text-2xl font-extrabold">
            {student.class_name}
          </p>
          <p className="relative mt-1 text-xs font-medium text-blue-100">
            Lokasi: {student.training_location || "Belum ditentukan"}
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-700 to-emerald-800 p-5 text-white shadow-xs">
          <CalendarCheck
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
              Kehadiran Latihan
            </span>
            <div className="rounded-xl border border-white/20 bg-white/15 p-2">
              <CalendarCheck
                className="h-4.5 w-4.5 text-white"
                aria-hidden="true"
              />
            </div>
          </div>
          <p className="relative mt-3 text-2xl font-extrabold">
            {data.attendance_stats.hadir} Hadir
          </p>
          <p className="relative mt-1 text-xs font-medium text-emerald-100">
            Izin: {data.attendance_stats.izin} • Sakit:{" "}
            {data.attendance_stats.sakit} • Alpha: {data.attendance_stats.alpha}
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-orange-700 to-amber-700 p-5 text-white shadow-xs">
          <CreditCard
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-100">
              Status SPP
            </span>
            <div className="rounded-xl border border-white/20 bg-white/15 p-2">
              <CreditCard
                className="h-4.5 w-4.5 text-white"
                aria-hidden="true"
              />
            </div>
          </div>
          <p className="relative mt-3 text-2xl font-extrabold">
            {unpaidCount === 0 ? "Lunas" : `${unpaidCount} Tagihan`}
          </p>
          <p className="relative mt-1 text-xs font-medium text-amber-100">
            {data.payments.length} total tagihan tercatat
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600 to-purple-700 p-5 text-white shadow-xs">
          <Award
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-violet-100">
              Lomba & Rapor
            </span>
            <div className="rounded-xl border border-white/20 bg-white/15 p-2">
              <Trophy className="h-4.5 w-4.5 text-white" aria-hidden="true" />
            </div>
          </div>
          <p className="relative mt-3 text-2xl font-extrabold">
            {data.competitions.length} Lomba
          </p>
          <p className="relative mt-1 text-xs font-medium text-violet-100">
            {data.reports.length} rapor evaluasi digital
          </p>
        </div>
      </div>

      {!profileComplete && tab !== "biodata" && (
        <div
          role="status"
          className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-amber-800"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-extrabold text-amber-900">
                Kelengkapan Data Atlet Belum Terisi Penuh
              </p>
              <p className="mt-0.5 text-xs text-amber-800">
                Mohon lengkapi biodata atlet (tempat & tanggal lahir, alamat,
                asal sekolah, ukuran kaos, foto atlet, serta kontak orang
                tua/wali).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTab("biodata")}
            className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-blue-700"
          >
            Lengkapi Data Atlet
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs">
        {[
          { id: "jadwal", label: "Jadwal Latihan", icon: Calendar },
          { id: "kehadiran", label: "Kehadiran Atlet", icon: CalendarCheck },
          { id: "spp", label: "Tagihan & Kuitansi", icon: CreditCard },
          { id: "rapor", label: "Rapor Digital", icon: FileText },
          { id: "grafik", label: "Grafik & Kejuaraan", icon: Trophy },
          { id: "biodata", label: "Kelengkapan Data Atlet", icon: UserCog },
        ].map((t) => {
          const Icon = t.icon;
          const showBadge = t.id === "biodata" && !profileComplete;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() =>
                setTab(
                  t.id as
                    | "jadwal"
                    | "kehadiran"
                    | "spp"
                    | "rapor"
                    | "grafik"
                    | "biodata"
                )
              }
              className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                tab === t.id
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{t.label}</span>
              {showBadge && (
                <span className="rounded-md bg-amber-300 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-900">
                  Belum Lengkap
                </span>
              )}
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
              <span className="inline-block rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-extrabold text-blue-700">
                {sc.day_of_week}
              </span>
              <p className="mt-2 flex items-center gap-1.5 text-base font-extrabold text-slate-900">
                <Clock className="h-4 w-4 text-blue-600" />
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
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              {
                label: "Hadir",
                val: data.attendance_stats.hadir,
                gradient: "from-emerald-700 to-emerald-800",
                sub: "text-emerald-100",
              },
              {
                label: "Izin",
                val: data.attendance_stats.izin,
                gradient: "from-blue-600 to-blue-700",
                sub: "text-blue-100",
              },
              {
                label: "Sakit",
                val: data.attendance_stats.sakit,
                gradient: "from-orange-700 to-amber-700",
                sub: "text-amber-100",
              },
              {
                label: "Alpha",
                val: data.attendance_stats.alpha,
                gradient: "from-rose-700 to-rose-800",
                sub: "text-rose-100",
              },
            ].map(({ label, val, gradient, sub }) => (
              <div
                key={label}
                className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${gradient} p-4 text-white shadow-xs`}
              >
                <CalendarCheck
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-2 -bottom-2 h-16 w-16 text-white/10"
                />
                <p
                  className={`relative text-[11px] font-bold uppercase tracking-wider ${sub}`}
                >
                  {label}
                </p>
                <p className="relative mt-2 text-2xl font-extrabold">{val}</p>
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
                    {(p.discount_amount ?? 0) > 0 && (
                      <p className="text-[11px] font-medium text-amber-700">
                        Diskon -{formatRupiah(p.discount_amount ?? 0)}
                      </p>
                    )}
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
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                  {r.report_type === "perpindahan_prestasi"
                    ? "Rapor Perpindahan ke Prestasi"
                    : "Rapor Kenaikan Level Pemula"}
                </span>
                <h3 className="mt-2 text-base font-extrabold text-slate-900">
                  {r.period} ({formatDateIndo(r.test_date)})
                </h3>
                <p className="text-xs font-semibold text-blue-700">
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
                    <td className="px-4 py-3 text-right font-mono font-bold text-blue-700">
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

      {tab === "biodata" && profileForm && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Kelengkapan Data Atlet
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Lengkapi data sesuai kolom formulir resmi Tirta Sani Gemilang
                (tidak termasuk nomor HP pribadi atlet).
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-bold text-slate-700">
                NIA: {student.nis}
              </span>
              <span className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 font-bold text-sky-800">
                Kelas: {student.class_name}
              </span>
            </div>
          </div>

          {profileFeedback && (
            <InlineAlert
              variant={profileFeedback.type === "ok" ? "success" : "error"}
              message={profileFeedback.text}
              className="mt-4"
            />
          )}

          <form onSubmit={handleSaveProfile} className="mt-5 space-y-6">
            <AthleteProfileFields
              idPrefix="parent-profile"
              values={profileForm}
              requireComplete
              onPhotoError={(msg) =>
                setProfileFeedback({ type: "err", text: msg })
              }
              onChange={(patch) =>
                setProfileForm((prev) => (prev ? { ...prev, ...patch } : prev))
              }
            />

            <div className="flex justify-end border-t border-slate-200 pt-4">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-extrabold text-white transition hover:bg-blue-700 disabled:opacity-60"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {savingProfile
                  ? "Menyimpan..."
                  : "Simpan Kelengkapan Data Atlet"}
              </button>
            </div>
          </form>
        </div>
      )}

      <ReceiptModal payment={receiptItem} onClose={() => setReceiptItem(null)} />
    </div>
  );
}
