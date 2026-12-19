import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  Save,
  Users,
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
import { InlineAlert, useAppAlert } from "../components/ModernAlertProvider";
import { AttendanceBadge } from "../components/StatusBadge";

const COACH_TRAINING_LOCATIONS = [
  "Kolam Renang Pusdikarhanud",
  "Kolam Renang Hotel Bwalk Dau",
  "Kolam Renang Tlogomas",
  "Lapangan bola UMM",
];

interface CoachDraft {
  status: AttendanceStatus | null;
  class_id: number | null;
  location: string;
  check_in_time: string;
  session_topic: string;
  photo_data: string;
  notes: string;
}

export function CoachAttendancePage({ user }: { user: User }) {
  const { setToast } = useAppAlert();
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
  const isCoach = user.role === "coach";

  // Live Camera Modal state for Hadir button
  const [cameraCoachId, setCameraCoachId] = useState<number | null>(null);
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
      const nowTime = new Date().toTimeString().slice(0, 5);
      const init: Record<number, CoachDraft> = {};
      const customFlags: Record<number, boolean> = {};
      for (const r of res.records) {
        const savedLoc = (r.location || "").trim();
        const isPreset = COACH_TRAINING_LOCATIONS.includes(savedLoc);
        const isCustom = Boolean(savedLoc) && !isPreset && Boolean(r.status);
        customFlags[r.coach_id] = isCustom;
        init[r.coach_id] = {
          status: r.status,
          class_id: r.taught_class_id ?? r.assigned_class_id ?? null,
          location: isPreset
            ? savedLoc
            : isCustom
            ? savedLoc
            : COACH_TRAINING_LOCATIONS[0],
          check_in_time: r.check_in_time || nowTime,
          session_topic: r.session_topic || "",
          photo_data: r.photo_data || "",
          notes: r.notes || "",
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
        status: prev[coachId]?.status || "hadir",
        class_id: prev[coachId]?.class_id ?? null,
        location: prev[coachId]?.location || COACH_TRAINING_LOCATIONS[0],
        check_in_time:
          prev[coachId]?.check_in_time || new Date().toTimeString().slice(0, 5),
        session_topic: prev[coachId]?.session_topic || "",
        photo_data: prev[coachId]?.photo_data || "",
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
    setCameraCoachId(null);
    setCameraError("");
  }, [stopCameraStream]);

  useEffect(() => {
    if (cameraCoachId === null) return;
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
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCameraReady(true);
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            "Izin kamera belum diberikan atau kamera tidak terdeteksi. Anda dapat mengambil foto lewat Kamera Perangkat."
          );
        }
      }
    }

    startCamera();
    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [cameraCoachId, facingMode, stopCameraStream]);

  async function saveAttendanceEntry(
    coachId: number,
    entry: CoachDraft,
    successMessage: string
  ) {
    if (!entry.status) {
      setToast({
        type: "err",
        text: "Pilih status kehadiran terlebih dahulu.",
      });
      return;
    }
    if (!entry.location.trim()) {
      setToast({
        type: "err",
        text: "Lokasi latihan wajib diisi.",
      });
      return;
    }
    setSavingId(coachId);
    setToast(null);
    try {
      await apiFetch("/api/attendance/coaches", {
        method: "POST",
        body: JSON.stringify({
          date,
          records: [{ coach_id: coachId, ...entry }],
        }),
      });
      setToast({ type: "ok", text: successMessage });
      await loadDaily();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menyimpan.",
      });
    } finally {
      setSavingId(null);
    }
  }

  function openCameraForHadir(coachId: number) {
    const entry = drafts[coachId];
    if (entry && !entry.location.trim()) {
      setToast({
        type: "err",
        text: "Isi lokasi latihan terlebih dahulu sebelum absen Hadir.",
      });
      return;
    }
    setCameraCoachId(coachId);
  }

  async function captureLivePhotoAndSubmit() {
    if (cameraCoachId === null || !videoRef.current) return;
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
      const targetCoachId = cameraCoachId;
      const currentDraft = drafts[targetCoachId] || {
        status: "hadir",
        class_id: null,
        location: COACH_TRAINING_LOCATIONS[0],
        check_in_time: new Date().toTimeString().slice(0, 5),
        session_topic: "",
        photo_data: "",
        notes: "",
      };
      const updatedEntry: CoachDraft = {
        ...currentDraft,
        status: "hadir",
        check_in_time:
          currentDraft.check_in_time || new Date().toTimeString().slice(0, 5),
        photo_data: photoData,
      };
      updateDraft(targetCoachId, updatedEntry);
      closeCameraModal();
      await saveAttendanceEntry(
        targetCoachId,
        updatedEntry,
        "Foto berhasil diambil dan absensi Hadir otomatis tercatat."
      );
    } finally {
      setCapturing(false);
    }
  }

  async function handleFallbackCameraFile(file: File | undefined) {
    if (!file || cameraCoachId === null) return;
    setCapturing(true);
    try {
      const compressed = await compressImageFile(file, 1024, 0.78);
      const targetCoachId = cameraCoachId;
      const currentDraft = drafts[targetCoachId] || {
        status: "hadir",
        class_id: null,
        location: COACH_TRAINING_LOCATIONS[0],
        check_in_time: new Date().toTimeString().slice(0, 5),
        session_topic: "",
        photo_data: "",
        notes: "",
      };
      const updatedEntry: CoachDraft = {
        ...currentDraft,
        status: "hadir",
        check_in_time:
          currentDraft.check_in_time || new Date().toTimeString().slice(0, 5),
        photo_data: compressed,
      };
      updateDraft(targetCoachId, updatedEntry);
      closeCameraModal();
      await saveAttendanceEntry(
        targetCoachId,
        updatedEntry,
        "Foto berhasil diambil dan absensi Hadir otomatis tercatat."
      );
    } catch {
      setToast({ type: "err", text: "Gagal memproses foto dokumentasi." });
    } finally {
      setCapturing(false);
    }
  }

  async function saveSingleCoach(coachId: number) {
    const entry = drafts[coachId];
    if (!entry || !entry.status) {
      setToast({
        type: "err",
        text: "Pilih status kehadiran terlebih dahulu.",
      });
      return;
    }
    if (entry.status === "hadir" && !entry.photo_data) {
      openCameraForHadir(coachId);
      return;
    }
    await saveAttendanceEntry(coachId, entry, "Absensi pelatih berhasil disimpan.");
  }

  const visibleRows = isCoach
    ? rows.filter((r) => r.coach_id === user.coach_id)
    : rows;
  const visibleRecap = isCoach
    ? recap.filter((r) => r.coach_id === user.coach_id)
    : recap;

  const adminMonitorStats = {
    total: visibleRows.length,
    hadir: visibleRows.filter((r) => r.status === "hadir").length,
    absentOrExcused: visibleRows.filter(
      (r) => r.status === "izin" || r.status === "sakit" || r.status === "alpha"
    ).length,
    pending: visibleRows.filter((r) => !r.status).length,
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {isCoach ? "Absensi Pelatih" : "Pantau Absensi Pelatih"}
          </h1>
          <p className="text-sm text-slate-600">
            {isCoach
              ? "Pengisian absensi harian Anda beserta kelas diampu, lokasi latihan, jam mengajar, dan foto dokumentasi wajib hingga pukul 21.00 WIB."
              : "Pemantauan absensi harian yang diisi langsung oleh masing-masing pelatih setiap harinya (hanya-baca)."}
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setTab("harian")}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
              tab === "harian"
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            Absensi Harian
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

      {isCoach && tab === "harian" && (
        <InlineAlert
          variant="warning"
          title="Ketentuan Absensi Pelatih"
          message={`Pengisian absensi tersedia setiap hari (termasuk Sabtu-Minggu) dan dibatasi hingga pukul 21.00 WIB pada hari yang sama. Foto dokumentasi latihan wajib diunggah saat Hadir.${
            serverWibTime ? ` (Waktu server: ${serverWibTime} WIB)` : ""
          }`}
        />
      )}

      {!isCoach && tab === "harian" && (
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
                Sudah Absen Hadir
              </span>
              <div className="rounded-xl border border-white/20 bg-white/15 p-2">
                <CheckCircle2 className="h-4.5 w-4.5 text-white" aria-hidden="true" />
              </div>
            </div>
            <p className="relative mt-3 text-3xl font-extrabold">
              {adminMonitorStats.hadir}
            </p>
            <p className="relative mt-1 text-xs font-medium text-emerald-100">
              Melampirkan dokumentasi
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
                <AlertCircle className="h-4.5 w-4.5 text-white" aria-hidden="true" />
              </div>
            </div>
            <p className="relative mt-3 text-3xl font-extrabold">
              {adminMonitorStats.pending}
            </p>
            <p className="relative mt-1 text-xs font-medium text-violet-100">
              Menunggu check-in pelatih
            </p>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="w-full sm:w-64">
          <label className="mb-1 block text-xs font-bold text-slate-500">
            {tab === "harian" ? "Tanggal Pemantauan" : "Bulan Rekap"}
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

        {!isCoach && tab === "harian" && (
          <p className="text-xs font-semibold text-slate-500">
            Mode Pantau Admin • Pengisian absensi dilakukan langsung oleh akun
            pelatih.
          </p>
        )}
      </div>

      {tab === "harian" ? (
        <div className="grid grid-cols-1 gap-4">
          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Memuat data absensi pelatih...
            </div>
          ) : visibleRows.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Tidak ada data absensi pelatih untuk ditampilkan.
            </div>
          ) : (
            visibleRows.map((row) => {
              const isSelf = user.coach_id === row.coach_id;
              const canEdit = isCoach && isSelf;
              const draft = drafts[row.coach_id] || {
                status: row.status,
                class_id: row.taught_class_id ?? row.assigned_class_id ?? null,
                location: row.location || "Kolam Renang Tirta Sani",
                check_in_time: row.check_in_time || "",
                session_topic: row.session_topic || "",
                photo_data: row.photo_data || "",
                notes: row.notes || "",
              };

              const statuses: Array<{
                val: AttendanceStatus;
                label: string;
                activeCls: string;
              }> = [
                {
                  val: "hadir",
                  label: "Hadir",
                  activeCls: "bg-emerald-600 text-white border-emerald-600",
                },
                {
                  val: "izin",
                  label: "Izin",
                  activeCls: "bg-sky-600 text-white border-sky-600",
                },
                {
                  val: "sakit",
                  label: "Sakit",
                  activeCls: "bg-amber-500 text-white border-amber-500",
                },
                {
                  val: "alpha",
                  label: "Alpha",
                  activeCls: "bg-rose-600 text-white border-rose-600",
                },
              ];

              return (
                <div
                  key={row.coach_id}
                  className={`rounded-2xl border bg-white p-5 shadow-xs ${
                    isSelf
                      ? "border-cyan-300 ring-2 ring-cyan-500/15"
                      : "border-slate-200"
                  }`}
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900">
                          {row.coach_name}
                        </h3>
                        {isSelf && (
                          <span className="rounded-full bg-cyan-100 px-2.5 py-0.5 text-[11px] font-bold text-cyan-800">
                            Akun Anda
                          </span>
                        )}
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          {row.code}
                        </span>
                        <AttendanceBadge status={draft.status} />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Spesialisasi: {row.specialty || "-"}
                      </p>
                    </div>

                    {canEdit && (
                      <div className="grid grid-cols-4 gap-1.5 sm:w-auto">
                        {statuses.map((s) => (
                          <button
                            key={s.val}
                            type="button"
                            onClick={() => {
                              if (s.val === "hadir") {
                                openCameraForHadir(row.coach_id);
                              } else {
                                updateDraft(row.coach_id, { status: s.val });
                              }
                            }}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                              draft.status === s.val
                                ? s.activeCls
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {canEdit ? (
                    <>
                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div>
                          <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                            Kelas Diampu
                          </label>
                          <select
                            value={draft.class_id ?? ""}
                            onChange={(e) =>
                              updateDraft(row.coach_id, {
                                class_id: e.target.value
                                  ? Number(e.target.value)
                                  : null,
                              })
                            }
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600"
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
                          <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                            Lokasi Latihan
                          </label>
                          <div className="relative">
                            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                            <select
                              value={
                                customLocations[row.coach_id]
                                  ? "__custom__"
                                  : COACH_TRAINING_LOCATIONS.includes(
                                      draft.location
                                    )
                                  ? draft.location
                                  : "__custom__"
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === "__custom__") {
                                  setCustomLocations((prev) => ({
                                    ...prev,
                                    [row.coach_id]: true,
                                  }));
                                  updateDraft(row.coach_id, {
                                    location: COACH_TRAINING_LOCATIONS.includes(
                                      draft.location
                                    )
                                      ? ""
                                      : draft.location,
                                  });
                                } else {
                                  setCustomLocations((prev) => ({
                                    ...prev,
                                    [row.coach_id]: false,
                                  }));
                                  updateDraft(row.coach_id, { location: val });
                                }
                              }}
                              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-blue-600"
                            >
                              {COACH_TRAINING_LOCATIONS.map((loc) => (
                                <option key={loc} value={loc}>
                                  {loc}
                                </option>
                              ))}
                              <option value="__custom__">di isi sendiri</option>
                            </select>
                          </div>
                          {(customLocations[row.coach_id] ||
                            !COACH_TRAINING_LOCATIONS.includes(
                              draft.location
                            )) && (
                            <input
                              type="text"
                              value={draft.location}
                              onChange={(e) =>
                                updateDraft(row.coach_id, {
                                  location: e.target.value,
                                })
                              }
                              placeholder="Ketik lokasi latihan..."
                              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-600"
                            />
                          )}
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                            Jam Mengajar
                          </label>
                          <div className="relative">
                            <Clock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                            <input
                              type="time"
                              value={draft.check_in_time}
                              onChange={(e) =>
                                updateDraft(row.coach_id, {
                                  check_in_time: e.target.value,
                                })
                              }
                              className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs outline-none focus:border-blue-600"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                            Materi Latihan
                          </label>
                          <input
                            type="text"
                            value={draft.session_topic}
                            onChange={(e) =>
                              updateDraft(row.coach_id, {
                                session_topic: e.target.value,
                              })
                            }
                            placeholder="Misal: Teknik start & gaya bebas"
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-600"
                          />
                        </div>
                      </div>

                      {/* Tombol Hadir (Buka Kamera -> Otomatis Tercatat) + Simpan Status Lain */}
                      <div className="mt-3 flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => openCameraForHadir(row.coach_id)}
                            disabled={savingId === row.coach_id}
                            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-60"
                          >
                            <Camera className="h-4 w-4" aria-hidden="true" />
                            <span>Hadir</span>
                          </button>
                          {draft.photo_data && (
                            <img
                              src={draft.photo_data}
                              alt="Dokumentasi latihan"
                              className="h-11 w-16 rounded-lg border border-slate-200 object-cover"
                            />
                          )}
                        </div>

                        <div className="flex flex-1 items-center justify-end gap-2">
                          <input
                            type="text"
                            value={draft.notes}
                            onChange={(e) =>
                              updateDraft(row.coach_id, {
                                notes: e.target.value,
                              })
                            }
                            placeholder="Catatan tambahan..."
                            className="w-full max-w-xs rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-600"
                          />
                          <button
                            type="button"
                            onClick={() => saveSingleCoach(row.coach_id)}
                            disabled={savingId === row.coach_id}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                          >
                            <Save className="h-3.5 w-3.5" />
                            {savingId === row.coach_id ? "..." : "Simpan"}
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    /* Admin Read-Only Monitoring View */
                    <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-5">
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
                          Jam Mengajar
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-slate-800">
                          {row.check_in_time ? `${row.check_in_time} WIB` : "-"}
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
                          Foto Dokumentasi
                        </p>
                        {row.photo_data ? (
                          <img
                            src={row.photo_data}
                            alt={`Dokumentasi ${row.coach_name}`}
                            className="mt-1 h-12 w-20 rounded-lg border border-slate-200 object-cover"
                          />
                        ) : (
                          <p className="mt-0.5 text-xs text-slate-400">
                            Belum ada foto
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-5 py-3">
            <h2 className="text-sm font-bold text-slate-800">
              Rekap Kehadiran Pelatih — {formatMonthIndo(month)}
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
                <th className="px-4 py-3 text-center">Total Hari</th>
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
      )}

      {/* Modal Kamera Absensi Hadir */}
      {cameraCoachId !== null && (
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
                  Kamera Absensi Hadir Pelatih
                </h2>
                <p className="text-xs text-slate-500">
                  Ambil foto dokumentasi latihan. Absensi otomatis tercatat
                  setelah foto diambil.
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

            <div className="p-5 space-y-4">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-950 flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={`h-full w-full object-cover ${
                    cameraReady ? "block" : "hidden"
                  }`}
                />
                {!cameraReady && !cameraError && (
                  <p className="text-xs font-medium text-slate-300">
                    Menyiapkan kamera...
                  </p>
                )}
                {cameraError && (
                  <div className="p-6 text-center">
                    <Camera className="mx-auto h-8 w-8 text-slate-400" />
                    <p className="mt-2 text-xs font-medium text-slate-200">
                      {cameraError}
                    </p>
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
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Camera className="h-4 w-4" />
                    {capturing ? "Mencatat..." : "Ambil Foto & Hadir"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
