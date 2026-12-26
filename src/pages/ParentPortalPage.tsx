import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Printer,
  Save,
  Trophy,
  UserCog,
  Wallet,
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

interface ScheduleAttendanceItem {
  schedule_id: number;
  day_of_week: string;
  start_time: string;
  end_time: string;
  location: string;
  coach_name: string | null;
  scheduled_date: string;
  is_today: boolean;
  attendance_status: AttendanceStatus | null;
  attendance_notes: string;
}

interface AthleteAttendanceRecord {
  id: number;
  date: string;
  status: AttendanceStatus;
  notes: string;
  class_name: string;
  day_of_week?: string;
  schedule_time?: string;
  schedule_location?: string;
  coach_name?: string;
}

interface AttendanceMonthlyRecap {
  month: string;
  hadir: number;
  izin: number;
  sakit: number;
  alpha: number;
  total: number;
}

interface AthleteSppPayment extends SppPayment {
  due_date?: string;
  remaining_amount?: number;
  is_overdue?: boolean;
}

interface PaymentSummary {
  total_bills: number;
  total_billed: number;
  total_discount: number;
  total_paid: number;
  total_outstanding: number;
  lunas_count: number;
  unpaid_count: number;
  overdue_count: number;
  due_alerts: Array<{
    id: number;
    invoice_no: string;
    billing_month: string;
    due_date: string;
    remaining_amount: number;
    status: "belum_lunas" | "sebagian" | "lunas";
    is_overdue: boolean;
  }>;
}

interface ParentOverview {
  today: string;
  today_day_name: string;
  student: Student;
  schedules: ScheduleItem[];
  schedule_attendance: ScheduleAttendanceItem[];
  attendance: AthleteAttendanceRecord[];
  attendance_stats: {
    hadir: number;
    izin: number;
    sakit: number;
    alpha: number;
    total_recorded: number;
  };
  attendance_monthly_recap: AttendanceMonthlyRecap[];
  payments: AthleteSppPayment[];
  payment_summary: PaymentSummary;
  reports: StudentReport[];
  competitions: CompetitionRecord[];
}

type AthleteTab = "dashboard" | "absensi" | "akademik" | "spp" | "biodata";

export function ParentPortalPage() {
  const { showAlert } = useAppAlert();
  const [data, setData] = useState<ParentOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<AthleteTab>("dashboard");
  const [attendanceMonthFilter, setAttendanceMonthFilter] = useState("all");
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
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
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
        Memuat Portal Atlet &amp; Orang Tua...
      </div>
    );
  }

  const { student } = data;
  const profileComplete = isAthleteProfileComplete(student);
  const paymentSummary = data.payment_summary;
  const dueAlerts = paymentSummary.due_alerts || [];
  const overdueAlerts = dueAlerts.filter((b) => b.is_overdue);
  const totalSessions =
    data.attendance_stats.total_recorded ||
    data.attendance_stats.hadir +
      data.attendance_stats.izin +
      data.attendance_stats.sakit +
      data.attendance_stats.alpha;
  const attendancePct =
    totalSessions > 0
      ? Math.round((data.attendance_stats.hadir / totalSessions) * 100)
      : 0;

  const filteredAttendance =
    attendanceMonthFilter === "all"
      ? data.attendance
      : data.attendance.filter((a) => a.date.startsWith(attendanceMonthFilter));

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

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordFeedback(null);
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordFeedback({
        type: "err",
        text: "Semua kolom password wajib diisi.",
      });
      return;
    }
    if (newPassword.length < 6) {
      setPasswordFeedback({
        type: "err",
        text: "Password baru minimal 6 karakter.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: "err",
        text: "Konfirmasi password baru tidak cocok.",
      });
      return;
    }
    setSavingPassword(true);
    try {
      await apiFetch("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordFeedback({
        type: "ok",
        text: "Password akun berhasil diubah.",
      });
      showAlert("success", "Password akun berhasil diubah.");
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : "Gagal mengubah password.";
      setPasswordFeedback({ type: "err", text: msg });
      showAlert("error", msg);
    } finally {
      setSavingPassword(false);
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
              Portal Atlet &amp; Orang Tua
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

      {/* Notifikasi Peringatan Tagihan SPP Belum Dibayar / Jatuh Tempo */}
      {dueAlerts.length > 0 && tab !== "spp" && (
        <div
          role="alert"
          className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${
            overdueAlerts.length > 0
              ? "border-rose-300 bg-rose-50"
              : "border-amber-300 bg-amber-50"
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                overdueAlerts.length > 0 ? "text-rose-800" : "text-amber-800"
              }`}
              aria-hidden="true"
            />
            <div>
              <p
                className={`text-sm font-extrabold ${
                  overdueAlerts.length > 0 ? "text-rose-900" : "text-amber-900"
                }`}
              >
                {overdueAlerts.length > 0
                  ? "Tagihan Pembayaran SPP Jatuh Tempo Belum Dibayar"
                  : "Tagihan Pembayaran SPP Belum Dibayar"}
              </p>
              <p
                className={`mt-0.5 text-xs ${
                  overdueAlerts.length > 0 ? "text-rose-800" : "text-amber-800"
                }`}
              >
                Terdapat <strong>{dueAlerts.length} tagihan SPP</strong> sebesar{" "}
                <strong>{formatRupiah(paymentSummary.total_outstanding)}</strong>{" "}
                ({dueAlerts
                  .slice(0, 3)
                  .map(
                    (b) =>
                      `${formatMonthIndo(b.billing_month)} • ${b.invoice_no} (jatuh tempo ${formatDateIndo(b.due_date)})`
                  )
                  .join(", ")}
                {dueAlerts.length > 3 ? `, +${dueAlerts.length - 3} lainnya` : ""}
                ) yang menunggu pembayaran.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTab("spp")}
            className={`inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl px-4 py-2 text-xs font-extrabold text-white cursor-pointer ${
              overdueAlerts.length > 0
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            Lihat Tagihan SPP
          </button>
        </div>
      )}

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
                Mohon lengkapi biodata atlet (tempat &amp; tanggal lahir, alamat,
                asal sekolah, ukuran kaos, foto atlet, serta kontak orang
                tua/wali).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTab("biodata")}
            className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-blue-700 cursor-pointer"
          >
            Lengkapi Data Atlet
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs">
        {[
          { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
          { id: "absensi", label: "Absensi & Jadwal", icon: CalendarCheck },
          { id: "akademik", label: "Akademik", icon: GraduationCap },
          { id: "spp", label: "Pembayaran & Rekap SPP", icon: CreditCard },
          { id: "biodata", label: "Kelengkapan Data Atlet", icon: UserCog },
        ].map((t) => {
          const Icon = t.icon;
          const showIncompleteBadge = t.id === "biodata" && !profileComplete;
          const showUnpaidBadge =
            t.id === "spp" && paymentSummary.unpaid_count > 0;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as AthleteTab)}
              className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                tab === t.id
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{t.label}</span>
              {showUnpaidBadge && (
                <span className="rounded-md bg-rose-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                  {paymentSummary.unpaid_count}
                </span>
              )}
              {showIncompleteBadge && (
                <span className="rounded-md bg-amber-300 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-900">
                  Belum Lengkap
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* DASHBOARD ATLET */}
      {tab === "dashboard" && (
        <div className="space-y-6">
          {/* Status Absensi Sesuai Jadwal */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                  <Calendar className="h-5 w-5 text-blue-600" aria-hidden="true" />
                  Status Absensi Sesuai Jadwal Latihan
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Status kehadiran Anda pada setiap hari jadwal kelas {student.class_name} (Hari ini:{" "}
                  {data.today_day_name}, {formatDateIndo(data.today)}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab("absensi")}
                className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100 cursor-pointer"
              >
                Lihat Rekap Absensi
              </button>
            </div>

            {data.schedule_attendance.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                Belum ada jadwal latihan aktif untuk kelas Anda.
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {data.schedule_attendance.map((sa) => (
                  <div
                    key={sa.schedule_id}
                    className={`flex flex-col justify-between rounded-xl border p-4 ${
                      sa.is_today
                        ? "border-blue-300 bg-blue-50/40"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-block rounded-lg bg-blue-100 px-2.5 py-0.5 text-xs font-extrabold text-blue-800">
                            {sa.day_of_week}
                          </span>
                          {sa.is_today && (
                            <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                              Hari Ini
                            </span>
                          )}
                        </div>
                        <AttendanceBadge status={sa.attendance_status} />
                      </div>
                      <p className="mt-2.5 flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                        <Clock
                          className="h-4 w-4 text-blue-600"
                          aria-hidden="true"
                        />
                        {sa.start_time} - {sa.end_time} WIB
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        {sa.location}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Pelatih:{" "}
                        <strong>{sa.coach_name || "Tim Pelatih TSG"}</strong>
                      </p>
                    </div>
                    <div className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                      Sesi terakhir:{" "}
                      <strong className="text-slate-700">
                        {formatDateIndo(sa.scheduled_date)}
                      </strong>
                      {sa.attendance_notes && (
                        <p className="mt-0.5 text-slate-600">
                          Catatan: {sa.attendance_notes}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-4 text-xs sm:grid-cols-5">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                <p className="text-[11px] text-emerald-700">Hadir</p>
                <p className="font-extrabold text-emerald-900">
                  {data.attendance_stats.hadir}
                </p>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2">
                <p className="text-[11px] text-blue-700">Izin</p>
                <p className="font-extrabold text-blue-900">
                  {data.attendance_stats.izin}
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                <p className="text-[11px] text-amber-700">Sakit</p>
                <p className="font-extrabold text-amber-900">
                  {data.attendance_stats.sakit}
                </p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
                <p className="text-[11px] text-rose-700">Alpha</p>
                <p className="font-extrabold text-rose-900">
                  {data.attendance_stats.alpha}
                </p>
              </div>
              <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 sm:col-span-1">
                <p className="text-[11px] text-slate-600">Kehadiran</p>
                <p className="font-extrabold text-slate-900">
                  {attendancePct}%
                </p>
              </div>
            </div>
          </div>

          {/* Grid Ringkasan Akademik & Pembayaran SPP */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Ringkasan Akademik */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                  <GraduationCap
                    className="h-5 w-5 text-violet-600"
                    aria-hidden="true"
                  />
                  Ringkasan Akademik
                </h2>
                <button
                  type="button"
                  onClick={() => setTab("akademik")}
                  className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-bold text-violet-700 hover:bg-violet-100 cursor-pointer"
                >
                  Buka Akademik
                </button>
              </div>

              <div className="mt-4 space-y-3">
                {data.reports.length > 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-bold text-violet-800">
                        Rapor Terbaru • {data.reports[0].period}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        {formatDateIndo(data.reports[0].test_date)}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-extrabold text-slate-900">
                      {data.reports[0].current_level} →{" "}
                      {data.reports[0].target_level}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Catatan: {data.reports[0].coach_notes || "-"}
                    </p>
                  </div>
                ) : (
                  <p className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-xs text-slate-500">
                    Belum ada rapor evaluasi digital yang diterbitkan.
                  </p>
                )}

                {data.competitions.length > 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Catatan Kejuaraan Terakhir
                    </p>
                    {(() => {
                      const latestComp =
                        data.competitions[data.competitions.length - 1];
                      return (
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              {latestComp.competition_name}
                            </p>
                            <p className="text-xs text-slate-500">
                              {latestComp.distance_m}m {latestComp.stroke} (
                              {latestComp.pool_length_m}m) •{" "}
                              {formatDateIndo(latestComp.competition_date)}
                            </p>
                          </div>
                          <span className="font-mono text-sm font-extrabold text-blue-700">
                            {formatSwimTime(latestComp.time_seconds)}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <p className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-xs text-slate-500">
                    Belum ada catatan waktu kejuaraan.
                  </p>
                )}
              </div>
            </div>

            {/* Ringkasan & Rekap Pembayaran SPP */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                  <Wallet
                    className="h-5 w-5 text-amber-600"
                    aria-hidden="true"
                  />
                  Rekap Pembayaran SPP
                </h2>
                <button
                  type="button"
                  onClick={() => setTab("spp")}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                >
                  Detail &amp; Kuitansi
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-slate-500">Total Tagihan</p>
                  <p className="mt-1 text-base font-extrabold text-slate-900">
                    {formatRupiah(paymentSummary.total_billed)}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                  <p className="text-emerald-700">Sudah Dibayar</p>
                  <p className="mt-1 text-base font-extrabold text-emerald-800">
                    {formatRupiah(paymentSummary.total_paid)}
                  </p>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5">
                  <p className="text-rose-700">Sisa Tagihan</p>
                  <p className="mt-1 text-base font-extrabold text-rose-800">
                    {formatRupiah(paymentSummary.total_outstanding)}
                  </p>
                </div>
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5">
                  <p className="text-blue-700">Invoice Lunas</p>
                  <p className="mt-1 text-base font-extrabold text-blue-800">
                    {paymentSummary.lunas_count} dari{" "}
                    {paymentSummary.total_bills}
                  </p>
                </div>
              </div>

              {data.payments.length > 0 && (
                <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 px-3.5">
                  {data.payments.slice(0, 3).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900">
                          {formatMonthIndo(p.billing_month)}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {p.invoice_no}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-extrabold text-slate-900">
                          {formatRupiah(p.amount)}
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
          </div>
        </div>
      )}

      {/* ABSENSI & JADWAL */}
      {tab === "absensi" && (
        <div className="space-y-6">
          {/* Status Absensi Per Jadwal */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="text-base font-extrabold text-slate-900">
              Jadwal Latihan &amp; Status Absensi Terakhir
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Jadwal latihan resmi kelas {student.class_name} beserta status kehadiran pada sesi terakhir tiap jadwal.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {data.schedule_attendance.map((sa) => (
                <div
                  key={sa.schedule_id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-block rounded-lg bg-blue-100 px-2.5 py-0.5 text-xs font-extrabold text-blue-800">
                      {sa.day_of_week}
                    </span>
                    <AttendanceBadge status={sa.attendance_status} />
                  </div>
                  <p className="mt-2 flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                    <Clock
                      className="h-4 w-4 text-blue-600"
                      aria-hidden="true"
                    />
                    {sa.start_time} - {sa.end_time} WIB
                  </p>
                  <p className="mt-1 text-xs text-slate-600">{sa.location}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Pelatih: <strong>{sa.coach_name || "Tim Pelatih TSG"}</strong>
                  </p>
                  <p className="mt-2 text-[11px] text-slate-500">
                    Tanggal sesi: <strong>{formatDateIndo(sa.scheduled_date)}</strong>
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Rekap Absensi */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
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
              {
                label: "Kehadiran",
                val: `${attendancePct}%`,
                gradient: "from-violet-600 to-purple-700",
                sub: "text-violet-100",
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

          {data.attendance_monthly_recap.length > 0 && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-200 px-5 py-3.5">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Rekap Absensi Per Bulan
                </h3>
              </div>
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Bulan</th>
                    <th className="px-4 py-3 text-center">Hadir</th>
                    <th className="px-4 py-3 text-center">Izin</th>
                    <th className="px-4 py-3 text-center">Sakit</th>
                    <th className="px-4 py-3 text-center">Alpha</th>
                    <th className="px-4 py-3 text-center">Total Sesi</th>
                    <th className="px-4 py-3 text-right">Persentase</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.attendance_monthly_recap.map((m) => {
                    const pct =
                      m.total > 0 ? Math.round((m.hadir / m.total) * 100) : 0;
                    return (
                      <tr key={m.month} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {formatMonthIndo(m.month)}
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-emerald-700">
                          {m.hadir}
                        </td>
                        <td className="px-4 py-3 text-center font-semibold text-blue-700">
                          {m.izin}
                        </td>
                        <td className="px-4 py-3 text-center font-semibold text-amber-700">
                          {m.sakit}
                        </td>
                        <td className="px-4 py-3 text-center font-semibold text-rose-700">
                          {m.alpha}
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-slate-800">
                          {m.total}
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold text-blue-700">
                          {pct}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Riwayat Absensi Sesuai Jadwal */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-extrabold text-slate-900">
                Riwayat Absensi Latihan
              </h3>
              <select
                value={attendanceMonthFilter}
                onChange={(e) => setAttendanceMonthFilter(e.target.value)}
                aria-label="Filter bulan riwayat absensi"
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value="all">Semua Bulan</option>
                {data.attendance_monthly_recap.map((m) => (
                  <option key={m.month} value={m.month}>
                    {formatMonthIndo(m.month)}
                  </option>
                ))}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Jadwal &amp; Lokasi</th>
                    <th className="px-4 py-3">Kelas</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Catatan Pelatih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAttendance.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-slate-500">
                        Belum ada data absensi tercatat.
                      </td>
                    </tr>
                  ) : (
                    filteredAttendance.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {a.day_of_week ? `${a.day_of_week}, ` : ""}
                          {formatDateIndo(a.date)}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {a.schedule_time ? (
                            <>
                              <p className="font-semibold text-slate-800">
                                {a.schedule_time}
                              </p>
                              <p>{a.schedule_location}</p>
                            </>
                          ) : (
                            <span>Sesi Latihan Reguler</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {a.class_name}
                        </td>
                        <td className="px-4 py-3">
                          <AttendanceBadge status={a.status} />
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {a.notes || "-"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* AKADEMIK (Rapor & Grafik Kejuaraan) */}
      {tab === "akademik" && (
        <div className="space-y-6">
          <div className="space-y-3">
            <h2 className="text-base font-extrabold text-slate-900">
              Rapor Evaluasi Digital
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {data.reports.length === 0 ? (
                <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  Belum ada rapor digital untuk atlet ini.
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
                        <div
                          key={k as string}
                          className="rounded-lg bg-slate-50 p-2"
                        >
                          <p className="text-[10px] text-slate-500">
                            {k as string}
                          </p>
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
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                  <Trophy
                    className="h-5 w-5 text-amber-600"
                    aria-hidden="true"
                  />
                  Grafik Performa &amp; Kejuaraan
                </h2>
              </div>
              <select
                value={strokeFilter}
                onChange={(e) => setStrokeFilter(e.target.value)}
                aria-label="Filter gaya renang"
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
              title={`Grafik Performa ${student.name} (${
                strokeFilter === "all" ? "Semua Gaya" : strokeFilter
              })`}
            />

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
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
                  {data.competitions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-slate-500">
                        Belum ada data kejuaraan untuk atlet ini.
                      </td>
                    </tr>
                  ) : (
                    [...data.competitions].reverse().map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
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
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* PEMBAYARAN & REKAP SPP */}
      {tab === "spp" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 p-4 text-white shadow-xs">
              <Wallet
                aria-hidden="true"
                className="pointer-events-none absolute -right-2 -bottom-2 h-16 w-16 text-white/10"
              />
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
                Total Tagihan
              </p>
              <p className="mt-2 text-xl font-extrabold">
                {formatRupiah(paymentSummary.total_billed)}
              </p>
            </div>
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-700 to-emerald-800 p-4 text-white shadow-xs">
              <CheckCircle2
                aria-hidden="true"
                className="pointer-events-none absolute -right-2 -bottom-2 h-16 w-16 text-white/10"
              />
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                Total Terbayar
              </p>
              <p className="mt-2 text-xl font-extrabold">
                {formatRupiah(paymentSummary.total_paid)}
              </p>
            </div>
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-orange-700 to-amber-700 p-4 text-white shadow-xs">
              <AlertCircle
                aria-hidden="true"
                className="pointer-events-none absolute -right-2 -bottom-2 h-16 w-16 text-white/10"
              />
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-100">
                Sisa Tagihan
              </p>
              <p className="mt-2 text-xl font-extrabold">
                {formatRupiah(paymentSummary.total_outstanding)}
              </p>
            </div>
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600 to-purple-700 p-4 text-white shadow-xs">
              <CreditCard
                aria-hidden="true"
                className="pointer-events-none absolute -right-2 -bottom-2 h-16 w-16 text-white/10"
              />
              <p className="text-[11px] font-bold uppercase tracking-wider text-violet-100">
                Total Diskon
              </p>
              <p className="mt-2 text-xl font-extrabold">
                {formatRupiah(paymentSummary.total_discount)}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-extrabold text-slate-900">
                Riwayat Tagihan &amp; Rekap Pembayaran SPP
              </h2>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Periode</th>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Jatuh Tempo</th>
                  <th className="px-4 py-3 text-right">Tagihan</th>
                  <th className="px-4 py-3 text-right">Terbayar</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Kuitansi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.payments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-500">
                      Belum ada tagihan SPP yang tercatat.
                    </td>
                  </tr>
                ) : (
                  data.payments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-bold">
                        {formatMonthIndo(p.billing_month)}
                        {p.bill_type === "cuti" && (
                          <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            Charge Cuti
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {p.invoice_no}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="font-medium text-slate-700">
                          {p.due_date ? formatDateIndo(p.due_date) : "-"}
                        </span>
                        {p.is_overdue && (
                          <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-700">
                            Jatuh Tempo
                          </span>
                        )}
                      </td>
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
                          <span className="text-xs text-slate-400">
                            Menunggu
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BIODATA ATLET */}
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
                {savingProfile ? "Menyimpan..." : "Simpan"}
              </button>
            </div>
          </form>

          {/* Ubah Password Akun */}
          <div className="mt-8 border-t border-slate-200 pt-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Ubah Password Akun
                </h3>
                <p className="text-xs text-slate-500">
                  Demi keamanan, segera ganti password default setelah pertama kali login.
                </p>
              </div>
            </div>

            {passwordFeedback && (
              <InlineAlert
                variant={passwordFeedback.type === "ok" ? "success" : "error"}
                message={passwordFeedback.text}
                className="mt-4"
              />
            )}

            <form
              onSubmit={handleChangePassword}
              className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3"
            >
              <div>
                <label
                  htmlFor="parent-current-password"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Password Saat Ini
                </label>
                <div className="relative">
                  <input
                    id="parent-current-password"
                    type={showCurrentPassword ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-10 pl-3.5 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    placeholder="Masukkan password lama"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword((v) => !v)}
                    aria-label={
                      showCurrentPassword
                        ? "Sembunyikan password saat ini"
                        : "Lihat password saat ini"
                    }
                    className="absolute inset-y-0 right-2.5 flex cursor-pointer items-center text-slate-400 hover:text-slate-700"
                  >
                    {showCurrentPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="parent-new-password"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Password Baru
                </label>
                <div className="relative">
                  <input
                    id="parent-new-password"
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-10 pl-3.5 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    placeholder="Minimal 6 karakter"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    aria-label={
                      showNewPassword
                        ? "Sembunyikan password baru"
                        : "Lihat password baru"
                    }
                    className="absolute inset-y-0 right-2.5 flex cursor-pointer items-center text-slate-400 hover:text-slate-700"
                  >
                    {showNewPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="parent-confirm-password"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Konfirmasi Password Baru
                </label>
                <div className="relative">
                  <input
                    id="parent-confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-10 pl-3.5 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    placeholder="Ulangi password baru"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    aria-label={
                      showConfirmPassword
                        ? "Sembunyikan konfirmasi password"
                        : "Lihat konfirmasi password"
                    }
                    className="absolute inset-y-0 right-2.5 flex cursor-pointer items-center text-slate-400 hover:text-slate-700"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex justify-end sm:col-span-3">
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-amber-600 px-5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  {savingPassword ? "Memperbarui..." : "Simpan Password Baru"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ReceiptModal
        payment={receiptItem}
        onClose={() => setReceiptItem(null)}
      />
    </div>
  );
}
