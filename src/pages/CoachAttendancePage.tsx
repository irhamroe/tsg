import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  MapPin,
  Pencil,
  RefreshCw,
  Save,
  Trash2,
  Users,
  Waves,
  X,
} from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import { compressImageFile } from "../lib/image";
import { currentYm, formatMonthIndo, todayYmd } from "../lib/format";
import type {
  AttendanceStatus,
  CoachAttendanceRecap,
  CoachAttendanceRow,
  SwimClass,
  User,
} from "../types";
import { BrandLogo } from "../components/BrandLogo";
import { InlineAlert, useAppAlert } from "../components/ModernAlertProvider";
import { AttendanceBadge } from "../components/StatusBadge";

const COACH_TRAINING_LOCATIONS = [
  "Kolam Renang Pusdikarhanud",
  "Kolam Renang Hotel Bwalk Dau",
  "Kolam Renang Tlogomas",
  "Lapangan bola UMM",
];

type CameraMode = "datang" | "pulang";

interface CoachDraft {
  status: AttendanceStatus | null;
  class_id: number | null;
  location: string;
  check_in_time: string;
  check_out_time: string;
  session_topic: string;
  photo_data: string;
  check_out_photo_data: string;
  notes: string;
}

function getLiveClockParts(now: Date): {
  hhmm: string;
  hhmmss: string;
  weekday: string;
  fullDate: string;
} {
  const hhmm = now.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const hhmmss = now.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const weekday = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
  }).format(now);
  const fullDate = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
  return {
    hhmm: hhmm.replace(".", ":"),
    hhmmss: hhmmss.replace(/\./g, ":"),
    weekday,
    fullDate,
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function CoachAttendancePage({ user }: { user: User }) {
  const { setToast, confirmDialog } = useAppAlert();
  const [tab, setTab] = useState<"harian" | "rekap">("harian");
  const [date, setDate] = useState(todayYmd());
  const [month, setMonth] = useState(currentYm());
  const [classes, setClasses] = useState<SwimClass[]>([]);
  const [rows, setRows] = useState<CoachAttendanceRow[]>([]);
  const [recap, setRecap] = useState<CoachAttendanceRecap[]>([]);
  const [drafts, setDrafts] = useState<Record<number, CoachDraft>>({});
  const [customLocations, setCustomLocations] = useState<Record<number, boolean>>(
    {}
  );
  const [serverWibTime, setServerWibTime] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [nowClock, setNowClock] = useState(() => new Date());
  const [editRecord, setEditRecord] = useState<{
    attendance_id: number;
    coach_name: string;
    code: string;
    status: AttendanceStatus;
    class_id: number | null;
    location: string;
    check_in_time: string;
    check_out_time: string;
    session_topic: string;
    notes: string;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const isCoach = user.role === "coach";

  // Live Camera Modal state for Datang / Pulang buttons
  const [cameraState, setCameraState] = useState<{
    coachId: number;
    mode: CameraMode;
    attendanceId?: number | null;
  } | null>(null);
  const [cameraRetryTick, setCameraRetryTick] = useState(0);
  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [capturing, setCapturing] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackCameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isCoach) return;
    const timer = window.setInterval(() => setNowClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [isCoach]);

  useEffect(() => {
    apiFetch<{ classes: SwimClass[] }>("/api/classes")
      .then((res) => setClasses(res.classes))
      .catch(() => {});
  }, []);

  const loadDaily = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        records: CoachAttendanceRow[];
        server_wib_time?: string;
      }>(`/api/attendance/coaches?date=${date}`);
      setRows(res.records);
      setServerWibTime(res.server_wib_time || "");
      const init: Record<number, CoachDraft> = {};
      const customFlags: Record<number, boolean> = {};
      // For each coach, keep default draft clean (or pre-filled from active open session if any)
      const byCoach = new Map<number, CoachAttendanceRow[]>();
      for (const r of res.records) {
        const list = byCoach.get(r.coach_id) || [];
        list.push(r);
        byCoach.set(r.coach_id, list);
      }
      for (const [coachId, list] of byCoach.entries()) {
        const openSess = [...list]
          .reverse()
          .find((s) => s.attendance_id && s.status === "hadir" && !s.check_out_time);
        const refRow = openSess || list[0];
        const savedLoc = (refRow.location || "").trim();
        const isPreset = COACH_TRAINING_LOCATIONS.includes(savedLoc);
        const isCustom =
          Boolean(savedLoc) && !isPreset && Boolean(openSess);
        customFlags[coachId] = isCustom;
        init[coachId] = {
          status: openSess ? openSess.status : null,
          class_id: refRow.taught_class_id ?? refRow.assigned_class_id ?? null,
          location: openSess && savedLoc
            ? savedLoc
            : isPreset
            ? savedLoc
            : COACH_TRAINING_LOCATIONS[0],
          check_in_time: openSess ? openSess.check_in_time || "" : "",
          check_out_time: "",
          session_topic: openSess ? openSess.session_topic || "" : "",
          photo_data: "",
          check_out_photo_data: "",
          notes: openSess ? openSess.notes || "" : "",
        };
      }
      setDrafts(init);
      setCustomLocations(customFlags);
    } finally {
      setLoading(false);
    }
  }, [date]);

  const loadRecap = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ recap: CoachAttendanceRecap[] }>(
        `/api/attendance/coaches/recap?month=${month}`
      );
      setRecap(res.recap);
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    if (tab === "harian") loadDaily();
    else loadRecap();
  }, [tab, loadDaily, loadRecap]);

  function updateDraft(coachId: number, patch: Partial<CoachDraft>) {
    setDrafts((prev) => ({
      ...prev,
      [coachId]: {
        status: prev[coachId]?.status || null,
        class_id: prev[coachId]?.class_id ?? null,
        location: prev[coachId]?.location || COACH_TRAINING_LOCATIONS[0],
        check_in_time: prev[coachId]?.check_in_time || "",
        check_out_time: prev[coachId]?.check_out_time || "",
        session_topic: prev[coachId]?.session_topic || "",
        photo_data: prev[coachId]?.photo_data || "",
        check_out_photo_data: prev[coachId]?.check_out_photo_data || "",
        notes: prev[coachId]?.notes || "",
        ...patch,
      },
    }));
  }

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const closeCameraModal = useCallback(() => {
    stopCameraStream();
    setCameraState(null);
    setCameraError("");
  }, [stopCameraStream]);

  useEffect(() => {
    if (!cameraState) return;
    let cancelled = false;
    setCameraError("");
    setCameraReady(false);

    async function startCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          "Kamera langsung tidak didukung browser ini. Gunakan tombol Kamera Perangkat di bawah."
        );
        return;
      }
      try {
        stopCameraStream();
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (streamRef.current) {
          streamRef.current = stream;
        } else {
          streamRef.current = stream;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCameraReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          const errName = err instanceof Error ? err.name : "";
          if (!window.isSecureContext) {
            setCameraError(
              "Akses kamera browser memerlukan koneksi HTTPS / localhost. Gunakan tombol Kamera Perangkat di bawah."
            );
          } else if (
            errName === "NotAllowedError" ||
            errName === "PermissionDeniedError"
          ) {
            setCameraError(
              "Izin kamera ditolak oleh browser. Izinkan akses kamera di ikon gembok/kamera address bar lalu tekan Coba Lagi, atau gunakan Kamera Perangkat."
            );
          } else if (
            errName === "NotFoundError" ||
            errName === "DevicesNotFoundError"
          ) {
            setCameraError(
              "Perangkat kamera tidak ditemukan. Pastikan webcam terpasang atau gunakan tombol Kamera Perangkat."
            );
          } else if (
            errName === "NotReadableError" ||
            errName === "TrackStartError"
          ) {
            setCameraError(
              "Kamera sedang digunakan aplikasi lain. Tutup aplikasi tersebut lalu coba lagi."
            );
          } else {
            setCameraError(
              "Kamera belum dapat diakses. Klik Coba Lagi atau gunakan tombol Kamera Perangkat."
            );
          }
        }
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !capturing) {
        closeCameraModal();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    startCamera();
    return () => {
      cancelled = true;
      window.removeEventListener("keydown", onKeyDown);
      stopCameraStream();
    };
  }, [
    cameraState,
    facingMode,
    cameraRetryTick,
    capturing,
    stopCameraStream,
    closeCameraModal,
  ]);

  async function saveAttendanceEntry(
    coachId: number,
    payload: {
      attendance_id?: number | null;
      class_id: number | null;
      location: string;
      status: AttendanceStatus;
      attendance_type?: CameraMode;
      check_in_time?: string;
      check_out_time?: string;
      session_topic: string;
      photo_data?: string;
      check_out_photo_data?: string;
      notes?: string;
    },
    successMessage: string
  ) {
    if (!payload.location.trim()) {
      setToast({
        type: "err",
        text: "Lokasi latihan wajib dipilih atau diisi.",
      });
      return;
    }
    setSavingId(coachId);
    setToast(null);
    try {
      await apiFetch("/api/attendance/coaches", {
        method: "POST",
        body: JSON.stringify({
          date: isCoach ? todayYmd() : date,
          records: [{ coach_id: coachId, ...payload }],
        }),
      });
      setToast({ type: "ok", text: successMessage });
      await loadDaily();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menyimpan presensi.",
      });
    } finally {
      setSavingId(null);
    }
  }

  function openCamera(
    coachId: number,
    mode: CameraMode,
    attendanceId?: number | null
  ) {
    const entry = drafts[coachId];
    if (mode === "datang" && entry && !entry.location.trim()) {
      setToast({
        type: "err",
        text: "Isi lokasi latihan terlebih dahulu sebelum mengambil foto presensi.",
      });
      return;
    }
    setCameraState({ coachId, mode, attendanceId: attendanceId ?? null });
  }

  async function submitCameraPhoto(
    coachId: number,
    mode: CameraMode,
    photoData: string,
    attendanceId?: number | null
  ) {
    const currentDraft = drafts[coachId] || {
      status: "hadir",
      class_id: null,
      location: COACH_TRAINING_LOCATIONS[0],
      check_in_time: "",
      check_out_time: "",
      session_topic: "",
      photo_data: "",
      check_out_photo_data: "",
      notes: "",
    };
    const timeNow = getLiveClockParts(new Date()).hhmm;

    if (mode === "datang") {
      updateDraft(coachId, {
        status: "hadir",
        check_in_time: timeNow,
        photo_data: photoData,
      });
      closeCameraModal();
      await saveAttendanceEntry(
        coachId,
        {
          class_id: currentDraft.class_id,
          location: currentDraft.location,
          status: "hadir",
          attendance_type: "datang",
          check_in_time: timeNow,
          session_topic: currentDraft.session_topic,
          photo_data: photoData,
          notes: currentDraft.notes,
        },
        `Presensi Datang sesi baru berhasil tercatat pukul ${timeNow} WIB di ${currentDraft.location}.`
      );
    } else {
      updateDraft(coachId, {
        status: "hadir",
        check_out_time: timeNow,
        check_out_photo_data: photoData,
      });
      closeCameraModal();
      await saveAttendanceEntry(
        coachId,
        {
          attendance_id: attendanceId ?? null,
          class_id: attendanceId ? null : currentDraft.class_id,
          location: attendanceId ? "" : currentDraft.location,
          status: "hadir",
          attendance_type: "pulang",
          check_out_time: timeNow,
          session_topic: currentDraft.session_topic,
          check_out_photo_data: photoData,
          notes: currentDraft.notes,
        },
        `Presensi Pulang berhasil tercatat pukul ${timeNow} WIB.`
      );
    }
  }

  async function captureLivePhotoAndSubmit() {
    if (!cameraState || !videoRef.current) return;
    const video = videoRef.current;
    if (!video.videoWidth || !video.videoHeight) {
      setCameraError("Kamera belum siap. Tunggu sebentar lalu coba lagi.");
      return;
    }
    setCapturing(true);
    try {
      const maxWidth = 1024;
      const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
      const w = Math.max(1, Math.round(video.videoWidth * scale));
      const h = Math.max(1, Math.round(video.videoHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        setCameraError("Gagal memproses gambar kamera.");
        return;
      }
      ctx.drawImage(video, 0, 0, w, h);
      const photoData = canvas.toDataURL("image/jpeg", 0.78);
      await submitCameraPhoto(
        cameraState.coachId,
        cameraState.mode,
        photoData,
        cameraState.attendanceId
      );
    } finally {
      setCapturing(false);
    }
  }

  async function handleFallbackCameraFile(file: File | undefined) {
    if (!file || !cameraState) return;
    setCapturing(true);
    try {
      const compressed = await compressImageFile(file, 1024, 0.78);
      await submitCameraPhoto(
        cameraState.coachId,
        cameraState.mode,
        compressed,
        cameraState.attendanceId
      );
    } catch {
      setToast({ type: "err", text: "Gagal memproses foto dokumentasi." });
    } finally {
      setCapturing(false);
    }
  }

  async function handleSaveAdminEdit(e: FormEvent) {
    e.preventDefault();
    if (!editRecord) return;
    setSavingEdit(true);
    setToast(null);
    try {
      await apiFetch(`/api/attendance/coaches/${editRecord.attendance_id}`, {
        method: "PUT",
        body: JSON.stringify({
          status: editRecord.status,
          class_id: editRecord.class_id,
          location: editRecord.location,
          check_in_time: editRecord.check_in_time,
          check_out_time: editRecord.check_out_time,
          session_topic: editRecord.session_topic,
          notes: editRecord.notes,
        }),
      });
      setToast({
        type: "ok",
        text: `Data absensi ${editRecord.coach_name} berhasil diperbarui.`,
      });
      setEditRecord(null);
      await loadDaily();
    } catch (err) {
      setToast({
        type: "err",
        text:
          err instanceof ApiError
            ? err.message
            : "Gagal memperbarui absensi pelatih.",
      });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteCoachAttendance(row: CoachAttendanceRow) {
    if (!row.attendance_id) return;
    const confirmed = await confirmDialog({
      title: "Hapus Data Absensi Pelatih",
      message: `Hapus sesi absensi ${row.coach_name} (${row.location || "-"}${row.check_in_time ? `, ${row.check_in_time} WIB` : ""}) pada tanggal ${date}?`,
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!confirmed) return;
    setToast(null);
    try {
      await apiFetch(`/api/attendance/coaches/${row.attendance_id}`, {
        method: "DELETE",
      });
      setToast({
        type: "ok",
        text: `Sesi absensi ${row.coach_name} berhasil dihapus.`,
      });
      await loadDaily();
    } catch (err) {
      setToast({
        type: "err",
        text:
          err instanceof ApiError
            ? err.message
            : "Gagal menghapus absensi pelatih.",
      });
    }
  }

  const visibleRows = isCoach
    ? rows.filter((r) => r.coach_id === user.coach_id)
    : rows;
  const visibleRecap = isCoach
    ? recap.filter((r) => r.coach_id === user.coach_id)
    : recap;

  const distinctCoachIds = new Set(visibleRows.map((r) => r.coach_id));
  const coachesWithRecord = new Set(
    visibleRows.filter((r) => r.status !== null).map((r) => r.coach_id)
  );
  const adminMonitorStats = {
    total: distinctCoachIds.size,
    hadir: visibleRows.filter((r) => r.status === "hadir").length,
    absentOrExcused: visibleRows.filter(
      (r) => r.status === "izin" || r.status === "sakit" || r.status === "alpha"
    ).length,
    pending: distinctCoachIds.size - coachesWithRecord.size,
  };

  // Count sessions per coach for labeling "Sesi #1", "Sesi #2" when > 1
  const coachSessionIndexMap = new Map<number, number>();
  const coachSessionTotalMap = new Map<number, number>();
  for (const r of visibleRows) {
    if (r.attendance_id) {
      coachSessionTotalMap.set(
        r.coach_id,
        (coachSessionTotalMap.get(r.coach_id) || 0) + 1
      );
    }
  }
  const sessionLabelByAttId = new Map<number, string>();
  for (const r of visibleRows) {
    if (r.attendance_id) {
      const nextIdx = (coachSessionIndexMap.get(r.coach_id) || 0) + 1;
      coachSessionIndexMap.set(r.coach_id, nextIdx);
      if ((coachSessionTotalMap.get(r.coach_id) || 0) > 1) {
        sessionLabelByAttId.set(r.attendance_id, `Sesi #${nextIdx}`);
      }
    }
  }

  const liveClock = getLiveClockParts(nowClock);
  const myRow = isCoach ? visibleRows[0] : undefined;
  const mySessions = isCoach
    ? visibleRows.filter((r) => r.attendance_id !== null)
    : [];
  const myOpenSession = isCoach
    ? [...mySessions]
        .reverse()
        .find((s) => s.status === "hadir" && !s.check_out_time)
    : undefined;
  const myDisplaySession =
    myOpenSession ||
    (mySessions.length > 0 ? mySessions[mySessions.length - 1] : myRow);
  const myDraft = myRow ? drafts[myRow.coach_id] : undefined;

  return (
    <div className="space-y-5">
      {/* Top Switcher / Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {isCoach ? "Presensi Pelatih" : "Pantau & Kelola Absensi Pelatih"}
          </h1>
          <p className="text-sm text-slate-600">
            {isCoach
              ? "Rekam kehadiran Datang & Pulang harian Anda (mendukung lebih dari 1 sesi per hari di lokasi berbeda)."
              : "Pantau, ubah status, atau hapus catatan sesi absensi harian yang diisi oleh masing-masing pelatih."}
          </p>
        </div>

        <div className="inline-flex self-start rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setTab("harian")}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
              tab === "harian"
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            {isCoach ? "Presensi Hari Ini" : "Absensi Harian"}
          </button>
          <button
            type="button"
            onClick={() => setTab("rekap")}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
              tab === "rekap"
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            Rekap Bulanan
          </button>
        </div>
      </div>

      {/* ================================================================
          TAMPILAN PRESENSI KHUSUS PELATIH (MIRIP LAYOUT GAMBAR REFERENSI)
         ================================================================ */}
      {isCoach && tab === "harian" ? (
        loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-xs">
            Memuat kartu presensi pelatih...
          </div>
        ) : !myRow || !myDraft ? (
          <InlineAlert
            variant="warning"
            title="Profil Pelatih Tidak Ditemukan"
            message="Akun Anda belum terhubung ke data pelatih aktif. Hubungi Admin Tirta Sani Gemilang."
          />
        ) : (
          <div className="w-full overflow-hidden rounded-3xl border border-slate-200 bg-[#f4f7fb] shadow-sm">
            {/* Header Biru + Logo Tirta Sani Gemilang di Atas */}
            <div className="bg-gradient-to-r from-sky-500 via-blue-600 to-blue-700 px-5 pt-5 pb-14 text-center text-white">
              <div className="flex flex-col items-center justify-center gap-1.5 sm:flex-row sm:gap-3">
                <div className="rounded-2xl bg-white/95 p-1.5 shadow-sm">
                  <BrandLogo size="md" />
                </div>
                <div className="text-center sm:text-left">
                  <p className="font-brand text-sm font-extrabold uppercase tracking-wider text-white sm:text-base">
                    TIRTA SANI GEMILANG
                  </p>
                  <p className="font-brand-sub text-[9px] font-bold uppercase text-blue-100">
                    SWIMMING CLUB
                  </p>
                </div>
              </div>
            </div>

            {/* Baris Atas Responsif: Profil Pelatih | Jam & Tanggal Live | Status Datang & Pulang */}
            <div className="-mt-9 grid grid-cols-1 gap-4 px-4 sm:px-6 lg:grid-cols-12">
              {/* Kartu Profil Pelatih */}
              <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-5">
                {myRow.coach_photo ? (
                  <img
                    src={myRow.coach_photo}
                    alt={myRow.coach_name}
                    className="h-16 w-16 shrink-0 rounded-full border-2 border-blue-200 object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-blue-200 bg-blue-50 text-lg font-extrabold text-[#153c78]">
                    {getInitials(myRow.coach_name)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-extrabold uppercase tracking-tight text-[#153c78] sm:text-lg">
                    {myRow.coach_name}
                  </h2>
                  <p className="mt-0.5 text-xs font-semibold text-slate-600">
                    {myRow.specialty || "Pelatih Club Renang"} • {myRow.code}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <AttendanceBadge status={myDisplaySession?.status ?? null} />
                    {mySessions.length > 0 && (
                      <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                        {mySessions.length} sesi hari ini
                      </span>
                    )}
                    {serverWibTime && (
                      <span className="text-[11px] font-medium text-slate-500">
                        Batas 21.00 WIB
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Jam & Tanggal Live */}
              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-xs lg:col-span-3">
                <p className="text-3xl font-extrabold tracking-tight text-[#153c78] tabular-nums sm:text-4xl">
                  {liveClock.hhmmss}
                </p>
                <p className="mt-1 text-xs font-bold text-slate-700 sm:text-sm">
                  {liveClock.fullDate}
                </p>
              </div>

              {/* Kartu Status Jam Datang & Jam Pulang */}
              <div className="flex flex-col justify-center rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-xs lg:col-span-4">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#153c78]">
                  {myOpenSession
                    ? `Sesi Aktif • ${myOpenSession.location || liveClock.weekday}`
                    : liveClock.weekday}
                </p>
                <div className="mt-2 grid grid-cols-2 divide-x divide-slate-200">
                  <div className="px-2">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Jam Datang
                    </p>
                    <p className="mt-0.5 text-sm font-extrabold text-emerald-700 tabular-nums sm:text-base">
                      {myDisplaySession?.check_in_time
                        ? `${myDisplaySession.check_in_time} WIB`
                        : "--:--"}
                    </p>
                    {myDisplaySession?.photo_data && (
                      <img
                        src={myDisplaySession.photo_data}
                        alt="Foto Datang"
                        className="mx-auto mt-1.5 h-10 w-14 rounded-lg border border-slate-200 object-cover"
                      />
                    )}
                  </div>
                  <div className="px-2">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Jam Pulang
                    </p>
                    <p className="mt-0.5 text-sm font-extrabold text-rose-700 tabular-nums sm:text-base">
                      {myDisplaySession?.check_out_time
                        ? `${myDisplaySession.check_out_time} WIB`
                        : "--:--"}
                    </p>
                    {myDisplaySession?.check_out_photo_data && (
                      <img
                        src={myDisplaySession.check_out_photo_data}
                        alt="Foto Pulang"
                        className="mx-auto mt-1.5 h-10 w-14 rounded-lg border border-slate-200 object-cover"
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Kartu Pilihan Kelas, Lokasi & Materi Latihan */}
            <div className="mx-4 mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:mx-6 sm:p-5">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Kelas
                  </label>
                  <div className="relative">
                    <Waves
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-600"
                      aria-hidden="true"
                    />
                    <select
                      value={myDraft.class_id ?? ""}
                      onChange={(e) =>
                        updateDraft(myRow.coach_id, {
                          class_id: e.target.value
                            ? Number(e.target.value)
                            : null,
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-3 text-sm font-semibold text-slate-800 outline-none focus:border-blue-600 focus:bg-white"
                    >
                      <option value="">Umum</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Lokasi
                  </label>
                  <div className="relative">
                    <MapPin
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-600"
                      aria-hidden="true"
                    />
                    <select
                      value={
                        customLocations[myRow.coach_id]
                          ? "__custom__"
                          : COACH_TRAINING_LOCATIONS.includes(myDraft.location)
                          ? myDraft.location
                          : "__custom__"
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "__custom__") {
                          setCustomLocations((prev) => ({
                            ...prev,
                            [myRow.coach_id]: true,
                          }));
                          updateDraft(myRow.coach_id, {
                            location: COACH_TRAINING_LOCATIONS.includes(
                              myDraft.location
                            )
                              ? ""
                              : myDraft.location,
                          });
                        } else {
                          setCustomLocations((prev) => ({
                            ...prev,
                            [myRow.coach_id]: false,
                          }));
                          updateDraft(myRow.coach_id, { location: val });
                        }
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-3 text-sm font-semibold text-slate-800 outline-none focus:border-blue-600 focus:bg-white"
                    >
                      {COACH_TRAINING_LOCATIONS.map((loc) => (
                        <option key={loc} value={loc}>
                          {loc}
                        </option>
                      ))}
                      <option value="__custom__">Lainnya</option>
                    </select>
                  </div>
                  {(customLocations[myRow.coach_id] ||
                    !COACH_TRAINING_LOCATIONS.includes(myDraft.location)) && (
                    <input
                      type="text"
                      value={myDraft.location}
                      onChange={(e) =>
                        updateDraft(myRow.coach_id, {
                          location: e.target.value,
                        })
                      }
                      placeholder="Ketik lokasi latihan..."
                      className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-blue-600"
                    />
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Materi Latihan
                  </label>
                  <div className="relative">
                    <BookOpen
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-600"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={myDraft.session_topic}
                      onChange={(e) =>
                        updateDraft(myRow.coach_id, {
                          session_topic: e.target.value,
                        })
                      }
                      placeholder="Contoh: Teknik start & gaya bebas"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-3 text-sm text-slate-800 outline-none focus:border-blue-600 focus:bg-white"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Info Sesi Aktif / Multi-Sesi */}
            {myOpenSession ? (
              <div className="mx-4 mt-4 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-2.5 text-xs text-emerald-900 sm:mx-6">
                Sesi aktif tercatat di{" "}
                <strong>{myOpenSession.location}</strong> (Datang{" "}
                <strong>{myOpenSession.check_in_time} WIB</strong>). Tekan{" "}
                <strong>Pulang</strong> untuk menutup sesi ini, atau pilih lokasi
                lain lalu tekan <strong>Datang</strong> untuk menambah sesi baru.
              </div>
            ) : (
              mySessions.length > 0 && (
                <div className="mx-4 mt-4 rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-2.5 text-xs text-blue-900 sm:mx-6">
                  Anda sudah memiliki <strong>{mySessions.length} sesi</strong>{" "}
                  presensi hari ini. Pilih kelas/lokasi sesi berikutnya lalu tekan{" "}
                  <strong>Datang</strong> untuk menambah presensi baru.
                </div>
              )
            )}

            {/* Tombol Datang & Pulang */}
            <div className="mx-4 mt-4 grid grid-cols-2 gap-3 sm:mx-6 sm:gap-4">
              <button
                type="button"
                disabled={savingId === myRow.coach_id}
                onClick={() => openCamera(myRow.coach_id, "datang")}
                className="flex min-h-14 cursor-pointer items-center justify-center gap-2.5 rounded-2xl border border-emerald-300 bg-emerald-100 px-4 py-3.5 text-base font-extrabold text-emerald-950 transition hover:bg-emerald-200 active:scale-[0.99] disabled:opacity-60"
              >
                <LogIn className="h-5 w-5 text-blue-700" aria-hidden="true" />
                <span>{mySessions.length > 0 ? "Datang (Sesi Baru)" : "Datang"}</span>
              </button>

              <button
                type="button"
                disabled={savingId === myRow.coach_id}
                onClick={() =>
                  openCamera(
                    myRow.coach_id,
                    "pulang",
                    myOpenSession?.attendance_id ?? null
                  )
                }
                className="flex min-h-14 cursor-pointer items-center justify-center gap-2.5 rounded-2xl border border-rose-300 bg-rose-100 px-4 py-3.5 text-base font-extrabold text-rose-950 transition hover:bg-rose-200 active:scale-[0.99] disabled:opacity-60"
              >
                <LogOut className="h-5 w-5 text-blue-700" aria-hidden="true" />
                <span>Pulang</span>
              </button>
            </div>

            {/* Daftar Riwayat Sesi Hari Ini */}
            {mySessions.length > 0 && (
              <div className="mx-4 mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:mx-6">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Sesi Presensi Hari Ini ({mySessions.length} Sesi)
                </h3>
                <div className="mt-3 space-y-2.5">
                  {mySessions.map((sess, idx) => (
                    <div
                      key={sess.attendance_id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                            Sesi #{idx + 1}
                          </span>
                          <AttendanceBadge status={sess.status} />
                          <span className="font-bold text-slate-800">
                            {sess.location || "-"}
                          </span>
                          <span className="text-slate-500">
                            • {sess.taught_class_name || sess.assigned_class_name || "Umum"}
                          </span>
                        </div>
                        <p className="text-slate-600">
                          Datang:{" "}
                          <strong className="text-emerald-700">
                            {sess.check_in_time ? `${sess.check_in_time} WIB` : "-"}
                          </strong>{" "}
                          • Pulang:{" "}
                          <strong className="text-rose-700">
                            {sess.check_out_time ? `${sess.check_out_time} WIB` : "-"}
                          </strong>
                          {sess.session_topic ? ` • ${sess.session_topic}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {sess.photo_data && (
                          <img
                            src={sess.photo_data}
                            alt={`Datang sesi ${idx + 1}`}
                            className="h-9 w-12 rounded-md border border-slate-200 object-cover"
                          />
                        )}
                        {sess.check_out_photo_data && (
                          <img
                            src={sess.check_out_photo_data}
                            alt={`Pulang sesi ${idx + 1}`}
                            className="h-9 w-12 rounded-md border border-slate-200 object-cover"
                          />
                        )}
                        {sess.status === "hadir" && !sess.check_out_time && (
                          <button
                            type="button"
                            disabled={savingId === myRow.coach_id}
                            onClick={() =>
                              openCamera(
                                myRow.coach_id,
                                "pulang",
                                sess.attendance_id
                              )
                            }
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-700 cursor-pointer"
                          >
                            <LogOut className="h-3 w-3" />
                            Pulang Sesi Ini
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Opsi Izin / Sakit (jika berhalangan) */}
            <div className="mx-4 mt-3 mb-5 sm:mx-6">
              <button
                type="button"
                onClick={() => setLeaveOpen((v) => !v)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                {leaveOpen
                  ? "Tutup Form Izin / Sakit"
                  : "Berhalangan Hadir? Laporkan Izin / Sakit"}
              </button>

              {leaveOpen && (
                <div className="mt-2.5 space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="grid grid-cols-2 gap-2">
                    {(["izin", "sakit"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          updateDraft(myRow.coach_id, { status: st })
                        }
                        className={`rounded-xl border py-2 text-xs font-bold capitalize cursor-pointer ${
                          myDraft.status === st
                            ? "border-blue-600 bg-blue-600 text-white"
                            : "border-slate-200 bg-slate-50 text-slate-700"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={myDraft.notes}
                    onChange={(e) =>
                      updateDraft(myRow.coach_id, { notes: e.target.value })
                    }
                    placeholder="Keterangan izin / sakit..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-600"
                  />
                  <button
                    type="button"
                    disabled={savingId === myRow.coach_id}
                    onClick={() =>
                      saveAttendanceEntry(
                        myRow.coach_id,
                        {
                          class_id: myDraft.class_id,
                          location: myDraft.location,
                          status:
                            myDraft.status === "sakit" ? "sakit" : "izin",
                          session_topic: myDraft.session_topic,
                          notes: myDraft.notes,
                        },
                        "Keterangan ketidakhadiran berhasil disimpan."
                      )
                    }
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Simpan Keterangan
                  </button>
                </div>
              )}
            </div>
          </div>
        )
      ) : tab === "harian" ? (
        /* ================================================================
           TAMPILAN ADMIN: PEMANTAUAN ABSENSI PELATIH (READ-ONLY)
           ================================================================ */
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 p-5 text-white shadow-xs">
              <Users
                aria-hidden="true"
                className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
              />
              <div className="relative flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
                  Total Pelatih
                </span>
                <div className="rounded-xl border border-white/20 bg-white/15 p-2">
                  <Users className="h-4.5 w-4.5 text-white" aria-hidden="true" />
                </div>
              </div>
              <p className="relative mt-3 text-3xl font-extrabold">
                {adminMonitorStats.total}
              </p>
              <p className="relative mt-1 text-xs font-medium text-blue-100">
                Pelatih aktif terjadwal
              </p>
            </div>

            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-700 to-emerald-800 p-5 text-white shadow-xs">
              <CheckCircle2
                aria-hidden="true"
                className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
              />
              <div className="relative flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                  Total Sesi Hadir
                </span>
                <div className="rounded-xl border border-white/20 bg-white/15 p-2">
                  <CheckCircle2
                    className="h-4.5 w-4.5 text-white"
                    aria-hidden="true"
                  />
                </div>
              </div>
              <p className="relative mt-3 text-3xl font-extrabold">
                {adminMonitorStats.hadir}
              </p>
              <p className="relative mt-1 text-xs font-medium text-emerald-100">
                Melampirkan foto kamera
              </p>
            </div>

            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-orange-700 to-amber-700 p-5 text-white shadow-xs">
              <Clock
                aria-hidden="true"
                className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
              />
              <div className="relative flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-100">
                  Izin / Sakit / Alpha
                </span>
                <div className="rounded-xl border border-white/20 bg-white/15 p-2">
                  <Clock className="h-4.5 w-4.5 text-white" aria-hidden="true" />
                </div>
              </div>
              <p className="relative mt-3 text-3xl font-extrabold">
                {adminMonitorStats.absentOrExcused}
              </p>
              <p className="relative mt-1 text-xs font-medium text-amber-100">
                Tidak hadir melatih
              </p>
            </div>

            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600 to-purple-700 p-5 text-white shadow-xs">
              <AlertCircle
                aria-hidden="true"
                className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
              />
              <div className="relative flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-violet-100">
                  Belum Absen
                </span>
                <div className="rounded-xl border border-white/20 bg-white/15 p-2">
                  <AlertCircle
                    className="h-4.5 w-4.5 text-white"
                    aria-hidden="true"
                  />
                </div>
              </div>
              <p className="relative mt-3 text-3xl font-extrabold">
                {adminMonitorStats.pending}
              </p>
              <p className="relative mt-1 text-xs font-medium text-violet-100">
                Menunggu presensi pelatih
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="w-full sm:w-64">
              <label className="mb-1 block text-xs font-bold text-slate-500">
                Tanggal Pemantauan
              </label>
              <div className="relative">
                <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-600"
                />
              </div>
            </div>
            <p className="text-xs font-semibold text-slate-500">
              Mode Admin • Dapat mengubah status atau menghapus sesi absensi pelatih.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {loading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Memuat data absensi pelatih...
              </div>
            ) : visibleRows.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Tidak ada data absensi pelatih.
              </div>
            ) : (
              visibleRows.map((row) => (
                <div
                  key={row.attendance_id ? `att-${row.attendance_id}` : `coach-${row.coach_id}`}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">
                        {row.coach_name}
                      </h3>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        {row.code}
                      </span>
                      {row.attendance_id && sessionLabelByAttId.get(row.attendance_id) && (
                        <span className="rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                          {sessionLabelByAttId.get(row.attendance_id)}
                        </span>
                      )}
                      <AttendanceBadge status={row.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs text-slate-500">
                        Spesialisasi: {row.specialty || "-"}
                      </p>
                      {!isCoach && row.attendance_id && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setEditRecord({
                                attendance_id: row.attendance_id!,
                                coach_name: row.coach_name,
                                code: row.code,
                                status: row.status || "hadir",
                                class_id: row.taught_class_id ?? row.assigned_class_id ?? null,
                                location: row.location || "",
                                check_in_time: row.check_in_time || "",
                                check_out_time: row.check_out_time || "",
                                session_topic: row.session_topic || "",
                                notes: row.notes || "",
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100 cursor-pointer"
                            title="Ubah status / detail absensi"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCoachAttendance(row)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                            title="Hapus sesi absensi"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Hapus
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-6">
                    <div>
                      <p className="text-[11px] font-bold uppercase text-slate-400">
                        Kelas Diampu
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-slate-800">
                        {row.taught_class_name || row.assigned_class_name || "Umum"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase text-slate-400">
                        Lokasi Latihan
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-slate-800">
                        {row.location || "-"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase text-slate-400">
                        Jam Datang / Pulang
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-slate-800">
                        {row.check_in_time ? `${row.check_in_time} WIB` : "-"} /{" "}
                        {row.check_out_time ? `${row.check_out_time} WIB` : "-"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase text-slate-400">
                        Materi & Catatan
                      </p>
                      <p className="mt-0.5 text-xs text-slate-700">
                        {row.session_topic || "-"}
                        {row.notes ? ` (${row.notes})` : ""}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase text-slate-400">
                        Foto Datang
                      </p>
                      {row.photo_data ? (
                        <img
                          src={row.photo_data}
                          alt={`Foto Datang ${row.coach_name}`}
                          className="mt-1 h-12 w-20 rounded-lg border border-slate-200 object-cover"
                        />
                      ) : (
                        <p className="mt-0.5 text-xs text-slate-400">-</p>
                      )}
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase text-slate-400">
                        Foto Pulang
                      </p>
                      {row.check_out_photo_data ? (
                        <img
                          src={row.check_out_photo_data}
                          alt={`Foto Pulang ${row.coach_name}`}
                          className="mt-1 h-12 w-20 rounded-lg border border-slate-200 object-cover"
                        />
                      ) : (
                        <p className="mt-0.5 text-xs text-slate-400">-</p>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        /* ================================================================
           REKAP BULANAN
           ================================================================ */
        <>
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="w-full sm:w-64">
              <label className="mb-1 block text-xs font-bold text-slate-500">
                Bulan Rekap
              </label>
              <div className="relative">
                <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-600"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-3">
              <h2 className="text-sm font-bold text-slate-800">
                Rekap Kehadiran Pelatih - {formatMonthIndo(month)}
              </h2>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Nama Pelatih</th>
                  <th className="px-4 py-3">Kelas Binaan</th>
                  <th className="px-4 py-3 text-center text-emerald-700">Hadir</th>
                  <th className="px-4 py-3 text-center text-sky-700">Izin</th>
                  <th className="px-4 py-3 text-center text-amber-700">Sakit</th>
                  <th className="px-4 py-3 text-center text-rose-700">Alpha</th>
                  <th className="px-4 py-3 text-center">Total Sesi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRecap.map((r) => (
                  <tr key={r.coach_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {r.code}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {r.coach_name}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {r.assigned_class_name || "Umum"}
                    </td>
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
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Modal Kamera Presensi Datang / Pulang */}
      {cameraState !== null && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget && !capturing) closeCameraModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tsg-camera-title"
            className="tsg-dialog-enter w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2
                  id="tsg-camera-title"
                  className="text-base font-extrabold text-slate-900"
                >
                  {cameraState.mode === "datang"
                    ? "Kamera Presensi Datang"
                    : "Kamera Presensi Pulang"}
                </h2>
                <p className="text-xs text-slate-500">
                  Ambil foto dokumentasi latihan. Presensi{" "}
                  <strong>
                    {cameraState.mode === "datang" ? "Datang" : "Pulang"}
                  </strong>{" "}
                  otomatis tersimpan setelah foto diambil.
                </p>
              </div>
              <button
                type="button"
                disabled={capturing}
                onClick={closeCameraModal}
                aria-label="Tutup kamera"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={`h-full w-full object-cover transition-opacity ${
                    cameraReady ? "opacity-100" : "pointer-events-none opacity-0"
                  }`}
                />
                {!cameraReady && !cameraError && (
                  <p className="absolute text-xs font-medium text-slate-300">
                    Menyiapkan kamera...
                  </p>
                )}
                {cameraError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 p-6 text-center">
                    <Camera className="mx-auto h-8 w-8 text-slate-400" />
                    <p className="mt-2 max-w-sm text-xs leading-relaxed font-medium text-slate-200">
                      {cameraError}
                    </p>
                    <button
                      type="button"
                      onClick={() => setCameraRetryTick((n) => n + 1)}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Coba Lagi Kamera
                    </button>
                  </div>
                )}
              </div>

              <input
                ref={fallbackCameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => {
                  handleFallbackCameraFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
                className="hidden"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={capturing}
                    onClick={() =>
                      setFacingMode((m) =>
                        m === "environment" ? "user" : "environment"
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Balik Kamera
                  </button>
                  <button
                    type="button"
                    disabled={capturing}
                    onClick={() => fallbackCameraInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Kamera Perangkat
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={capturing}
                    onClick={closeCameraModal}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={capturing || !cameraReady}
                    onClick={captureLivePhotoAndSubmit}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50 cursor-pointer ${
                      cameraState.mode === "datang"
                        ? "bg-emerald-700 hover:bg-emerald-800"
                        : "bg-rose-700 hover:bg-rose-800"
                    }`}
                  >
                    <Camera className="h-4 w-4" />
                    {capturing
                      ? "Menyimpan..."
                      : cameraState.mode === "datang"
                      ? "Ambil Foto & Datang"
                      : "Ambil Foto & Pulang"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Edit Absensi Pelatih (Admin) */}
      {editRecord && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingEdit)
              setEditRecord(null);
          }}
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Ubah Absensi Pelatih
                </h3>
                <p className="text-xs text-slate-500">
                  {editRecord.coach_name} ({editRecord.code}) • {date}
                </p>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditRecord(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAdminEdit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-600">
                  Status Kehadiran
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(["hadir", "izin", "sakit", "alpha"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        setEditRecord({ ...editRecord, status: st })
                      }
                      className={`rounded-xl border py-2 text-xs font-bold capitalize cursor-pointer ${
                        editRecord.status === st
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Kelas Diampu
                  </label>
                  <select
                    value={editRecord.class_id ?? ""}
                    onChange={(e) =>
                      setEditRecord({
                        ...editRecord,
                        class_id: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
                  >
                    <option value="">Umum</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Lokasi Latihan
                  </label>
                  <input
                    type="text"
                    value={editRecord.location}
                    onChange={(e) =>
                      setEditRecord({ ...editRecord, location: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Jam Datang (HH:MM)
                  </label>
                  <input
                    type="text"
                    value={editRecord.check_in_time}
                    onChange={(e) =>
                      setEditRecord({
                        ...editRecord,
                        check_in_time: e.target.value,
                      })
                    }
                    placeholder="Contoh: 07:30"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Jam Pulang (HH:MM)
                  </label>
                  <input
                    type="text"
                    value={editRecord.check_out_time}
                    onChange={(e) =>
                      setEditRecord({
                        ...editRecord,
                        check_out_time: e.target.value,
                      })
                    }
                    placeholder="Contoh: 09:30"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Materi Latihan
                </label>
                <input
                  type="text"
                  value={editRecord.session_topic}
                  onChange={(e) =>
                    setEditRecord({
                      ...editRecord,
                      session_topic: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Catatan
                </label>
                <input
                  type="text"
                  value={editRecord.notes}
                  onChange={(e) =>
                    setEditRecord({ ...editRecord, notes: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditRecord(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingEdit ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
