import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  CalendarOff,
  History,
  KeyRound,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import { currentYm, formatDateIndo, formatMonthIndo, formatRupiah, todayYmd } from "../lib/format";
import type {
  MembershipStatus,
  Student,
  StudentClassHistory,
  StudentLeave,
  SwimClass,
  User,
} from "../types";

const TRAINING_LOCATION_OPTIONS = [
  "Hotel Bwalk",
  "Pusdik",
  "Tlogomas",
];

export function StudentsPage({ user }: { user: User }) {
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<SwimClass[]>([]);
  const [classFilter, setClassFilter] = useState("all");
  const [locationFilter, setLocationFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Create/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [name, setName] = useState("");
  const [nis, setNis] = useState("");
  const [gender, setGender] = useState<"L" | "P">("L");
  const [birthDate, setBirthDate] = useState("");
  const [parentName, setParentName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [classId, setClassId] = useState<number>(0);
  const [learningPeriod, setLearningPeriod] = useState("Periode 2027");
  const [levelName, setLevelName] = useState("Pemula");
  const [trainingLocation, setTrainingLocation] = useState("Pusdik");
  const [membershipStatus, setMembershipStatus] =
    useState<MembershipStatus>("aktif");
  const [joinDate, setJoinDate] = useState(todayYmd());
  const [notes, setNotes] = useState("");
  const [parentUsername, setParentUsername] = useState("");
  const [parentPassword, setParentPassword] = useState("");
  const [saving, setSaving] = useState(false);

  // Leave Modal
  const [leaveStudent, setLeaveStudent] = useState<Student | null>(null);
  const [leaveStart, setLeaveStart] = useState(currentYm());
  const [leaveEnd, setLeaveEnd] = useState(currentYm());
  const [leaveReason, setLeaveReason] = useState("");

  // Promote / Mutasi Modal
  const [promoteStudent, setPromoteStudent] = useState<Student | null>(null);
  const [toClassId, setToClassId] = useState<number>(0);
  const [toLevel, setToLevel] = useState("");
  const [promoteDate, setPromoteDate] = useState(todayYmd());
  const [promoteReason, setPromoteReason] = useState("");

  // History Modal
  const [historyStudent, setHistoryStudent] = useState<Student | null>(null);
  const [historyLeaves, setHistoryLeaves] = useState<StudentLeave[]>([]);
  const [historyClasses, setHistoryClasses] = useState<StudentClassHistory[]>(
    []
  );

  const isAdmin = user.role === "admin";

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        class_id: classFilter,
        training_location: locationFilter,
        membership_status: statusFilter,
        q: search,
      });
      const [sRes, cRes] = await Promise.all([
        apiFetch<{ students: Student[] }>(`/api/students?${qs.toString()}`),
        apiFetch<{ classes: SwimClass[] }>("/api/classes"),
      ]);
      setStudents(sRes.students);
      setClasses(cRes.classes);
    } finally {
      setLoading(false);
    }
  }, [classFilter, locationFilter, statusFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    setName("");
    setNis("");
    setGender("L");
    setBirthDate("");
    setParentName("");
    setParentPhone("");
    setClassId(classes[0]?.id || 0);
    setLearningPeriod("Periode 2027");
    setLevelName("Pemula");
    setTrainingLocation("Pusdik");
    setMembershipStatus("aktif");
    setJoinDate(todayYmd());
    setNotes("");
    setParentUsername("");
    setParentPassword("");
    setModalOpen(true);
  }

  function openEdit(s: Student) {
    setEditing(s);
    setName(s.name);
    setNis(s.nis);
    setGender(s.gender);
    setBirthDate(s.birth_date || "");
    setParentName(s.parent_name || "");
    setParentPhone(s.parent_phone || "");
    setClassId(s.class_id);
    setLearningPeriod(s.learning_period || "Periode 2027");
    setLevelName(s.level_name || "Pemula");
    setTrainingLocation(s.training_location || "");
    setMembershipStatus(s.membership_status || "aktif");
    setJoinDate(s.join_date || todayYmd());
    setNotes(s.notes || "");
    setParentUsername(s.parent_username || "");
    setParentPassword("");
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      const payload = {
        nis: nis.trim() || undefined,
        name,
        gender,
        birth_date: birthDate,
        parent_name: parentName,
        parent_phone: parentPhone,
        class_id: Number(classId),
        learning_period: learningPeriod,
        level_name: levelName,
        training_location: trainingLocation,
        membership_status: membershipStatus,
        join_date: joinDate,
        notes,
        parent_username: parentUsername.trim() || undefined,
        parent_password: parentPassword || undefined,
      };
      if (editing) {
        await apiFetch(`/api/students/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setToast({ type: "ok", text: `Data siswa ${name} diperbarui.` });
      } else {
        await apiFetch("/api/students", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setToast({ type: "ok", text: `Siswa baru ${name} berhasil ditambahkan.` });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menyimpan data siswa.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function submitLeave(e: FormEvent) {
    e.preventDefault();
    if (!leaveStudent) return;
    setSaving(true);
    try {
      await apiFetch(`/api/students/${leaveStudent.id}/leave`, {
        method: "POST",
        body: JSON.stringify({
          start_month: leaveStart,
          end_month: leaveEnd,
          reason: leaveReason,
        }),
      });
      setLeaveStudent(null);
      setToast({
        type: "ok",
        text: `Status cuti untuk ${leaveStudent.name} berhasil dicatat.`,
      });
      await loadData();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal mencatat cuti.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function submitPromote(e: FormEvent) {
    e.preventDefault();
    if (!promoteStudent) return;
    setSaving(true);
    try {
      await apiFetch(`/api/students/${promoteStudent.id}/promote`, {
        method: "POST",
        body: JSON.stringify({
          to_class_id: Number(toClassId),
          to_level: toLevel,
          effective_date: promoteDate,
          reason: promoteReason,
        }),
      });
      setPromoteStudent(null);
      setToast({
        type: "ok",
        text: `Kenaikan/perpindahan kelas ${promoteStudent.name} berhasil dicatat.`,
      });
      await loadData();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal memproses mutasi.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function openHistory(s: Student) {
    setHistoryStudent(s);
    const res = await apiFetch<{
      leaves: StudentLeave[];
      class_history: StudentClassHistory[];
    }>(`/api/students/${s.id}/history`);
    setHistoryLeaves(res.leaves);
    setHistoryClasses(res.class_history);
  }

  async function handleDelete(s: Student) {
    if (
      !window.confirm(
        `Hapus siswa ${s.name} (${s.nis})? Riwayat absensi & SPP siswa ini juga akan terhapus.`
      )
    ) {
      return;
    }
    try {
      await apiFetch(`/api/students/${s.id}`, { method: "DELETE" });
      setToast({ type: "ok", text: `Siswa ${s.name} dihapus.` });
      await loadData();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menghapus siswa.",
      });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Data Atlet & Keanggotaan
          </h1>
          <p className="text-sm text-slate-500">
            Identitas atlet, periode pembelajaran, status keanggotaan
            (aktif/cuti/nonaktif), riwayat cuti, kenaikan kelas & akun orang tua.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-cyan-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Tambah Atlet
          </button>
        )}
      </div>

      {toast && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            toast.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Filter */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-500">
            Filter Kategori Kelas
          </label>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
          >
            <option value="all">Semua Kategori</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-500">
            Filter Tempat Latihan
          </label>
          <select
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
          >
            <option value="all">Semua Lokasi</option>
            {TRAINING_LOCATION_OPTIONS.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-500">
            Status Keanggotaan
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
          >
            <option value="all">Semua Status</option>
            <option value="aktif">Aktif</option>
            <option value="cuti">Cuti</option>
            <option value="nonaktif">Nonaktif</option>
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
              placeholder="Nama atlet, NIS, atau wali..."
              className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-cyan-500"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Atlet & NIS</th>
              <th className="px-4 py-3">Kategori & Tempat Latihan</th>
              <th className="px-4 py-3">Akun & Wali</th>
              <th className="px-4 py-3 text-center">Keanggotaan</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-slate-500">
                  Memuat data atlet...
                </td>
              </tr>
            ) : students.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-slate-500">
                  Belum ada data atlet.
                </td>
              </tr>
            ) : (
              students.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-900">{s.name}</p>
                    <p className="font-mono text-xs text-slate-500">
                      {s.nis} • {s.learning_period}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-cyan-50 px-2 py-0.5 text-xs font-semibold text-cyan-800">
                        {s.class_name}
                      </span>
                      {s.training_location && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          {s.training_location}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-slate-600">
                      {s.level_name || "-"}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">
                      {s.parent_name || "-"} ({s.parent_phone || "-"})
                    </p>
                    {s.parent_username && (
                      <p className="inline-flex items-center gap-1 text-[11px] font-mono text-cyan-700">
                        <KeyRound className="h-3 w-3" />@{s.parent_username}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${
                        s.membership_status === "aktif"
                          ? "bg-emerald-50 text-emerald-700"
                          : s.membership_status === "cuti"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {s.membership_status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openHistory(s)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                        title="Riwayat Cuti & Perpindahan Kelas"
                      >
                        <History className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPromoteStudent(s);
                          setToClassId(s.class_id);
                          setToLevel(s.level_name || "");
                          setPromoteDate(todayYmd());
                          setPromoteReason("");
                        }}
                        className="rounded-lg border border-cyan-200 bg-cyan-50 p-1.5 text-cyan-700 hover:bg-cyan-100 cursor-pointer"
                        title="Naik Level / Pindah Kelas"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setLeaveStudent(s);
                              setLeaveStart(currentYm());
                              setLeaveEnd(currentYm());
                              setLeaveReason("");
                            }}
                            className="rounded-lg border border-amber-200 bg-amber-50 p-1.5 text-amber-700 hover:bg-amber-100 cursor-pointer"
                            title="Catat Cuti Siswa"
                          >
                            <CalendarOff className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(s)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            title="Edit Siswa"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(s)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            title="Hapus Siswa"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Tambah / Edit Siswa */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? "Edit Data Siswa" : "Tambah Siswa Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Nama Lengkap *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    NIS (Otomatis jika kosong)
                  </label>
                  <input
                    type="text"
                    value={nis}
                    onChange={(e) => setNis(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Kategori Kelas *
                  </label>
                  <select
                    required
                    value={classId}
                    onChange={(e) => setClassId(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({formatRupiah(c.monthly_fee)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Level Saat Ini
                  </label>
                  <input
                    type="text"
                    value={levelName}
                    onChange={(e) => setLevelName(e.target.value)}
                    placeholder="Pemula 1 / Prestasi"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Keanggotaan
                  </label>
                  <select
                    value={membershipStatus}
                    onChange={(e) =>
                      setMembershipStatus(e.target.value as MembershipStatus)
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  >
                    <option value="aktif">Aktif</option>
                    <option value="cuti">Cuti</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Tempat Latihan
                  </label>
                  <select
                    value={trainingLocation}
                    onChange={(e) => setTrainingLocation(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  >
                    <option value="">Belum ditentukan</option>
                    {TRAINING_LOCATION_OPTIONS.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Periode Pembelajaran
                  </label>
                  <input
                    type="text"
                    value={learningPeriod}
                    onChange={(e) => setLearningPeriod(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Jenis Kelamin
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as "L" | "P")}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  >
                    <option value="L">Putra</option>
                    <option value="P">Putri</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Tanggal Lahir
                  </label>
                  <input
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Nama Orang Tua / Wali
                  </label>
                  <input
                    type="text"
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    No. WhatsApp Wali
                  </label>
                  <input
                    type="text"
                    value={parentPhone}
                    onChange={(e) => setParentPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                <p className="text-xs font-bold uppercase text-slate-600">
                  Akun Login Portal Orang Tua (Opsional)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={parentUsername}
                    onChange={(e) => setParentUsername(e.target.value)}
                    placeholder="Username (misal: ortu_raka)"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                  <input
                    type="password"
                    value={parentPassword}
                    onChange={(e) => setParentPassword(e.target.value)}
                    placeholder={
                      editing?.parent_username
                        ? "Password baru (opsional)"
                        : "Password (min. 6 karakter)"
                    }
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-cyan-600 px-4 py-2 text-sm font-bold text-white hover:bg-cyan-700 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? "Menyimpan..." : "Simpan Siswa"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Cuti */}
      {leaveStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">
              Catat Cuti — {leaveStudent.name}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Charge cuti kelas {leaveStudent.class_name}:{" "}
              <strong>{formatRupiah(leaveStudent.leave_fee)}/bulan</strong>
            </p>
            <form onSubmit={submitLeave} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Mulai Bulan
                  </label>
                  <input
                    type="month"
                    required
                    value={leaveStart}
                    onChange={(e) => setLeaveStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Selesai Bulan
                  </label>
                  <input
                    type="month"
                    required
                    value={leaveEnd}
                    onChange={(e) => setLeaveEnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Alasan Cuti
                </label>
                <input
                  type="text"
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Misal: Pemulihan kesehatan / ujian sekolah"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLeaveStudent(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-bold text-white hover:bg-amber-700 cursor-pointer"
                >
                  Simpan Status Cuti
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Naik Level / Pindah Kelas */}
      {promoteStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">
              Kenaikan Level / Perpindahan Kelas
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {promoteStudent.name} • Saat ini: {promoteStudent.class_name} (
              {promoteStudent.level_name})
            </p>
            <form onSubmit={submitPromote} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Kelas Tujuan
                </label>
                <select
                  value={toClassId}
                  onChange={(e) => setToClassId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Level Tujuan *
                </label>
                <input
                  type="text"
                  required
                  value={toLevel}
                  onChange={(e) => setToLevel(e.target.value)}
                  placeholder="Misal: Pemula 3 / Prestasi Junior"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Tanggal Efektif
                </label>
                <input
                  type="date"
                  value={promoteDate}
                  onChange={(e) => setPromoteDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Catatan / Alasan
                </label>
                <input
                  type="text"
                  value={promoteReason}
                  onChange={(e) => setPromoteReason(e.target.value)}
                  placeholder="Misal: Lulus tes akhir periode"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPromoteStudent(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-cyan-600 px-4 py-2 text-sm font-bold text-white hover:bg-cyan-700 cursor-pointer"
                >
                  Simpan Mutasi Kelas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Riwayat Cuti & Mutasi */}
      {historyStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Riwayat Keanggotaan — {historyStudent.name}
              </h3>
              <button
                type="button"
                onClick={() => setHistoryStudent(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-5 text-sm">
              <div>
                <h4 className="text-xs font-bold uppercase text-slate-500">
                  Riwayat Kenaikan / Perpindahan Kelas
                </h4>
                {historyClasses.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">
                    Belum ada catatan perpindahan kelas.
                  </p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {historyClasses.map((h) => (
                      <div
                        key={h.id}
                        className="rounded-xl border border-slate-200 p-3 text-xs"
                      >
                        <p className="font-bold text-slate-900">
                          {h.from_class_name || "-"} ({h.from_level || "-"}) →{" "}
                          <span className="text-cyan-700">
                            {h.to_class_name} ({h.to_level})
                          </span>
                        </p>
                        <p className="mt-0.5 text-slate-500">
                          {formatDateIndo(h.effective_date)} • {h.reason || "-"}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase text-slate-500">
                  Riwayat Cuti Siswa
                </h4>
                {historyLeaves.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">
                    Belum ada riwayat cuti.
                  </p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {historyLeaves.map((l) => (
                      <div
                        key={l.id}
                        className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-xs"
                      >
                        <p className="font-bold text-amber-900">
                          {formatMonthIndo(l.start_month)} s/d{" "}
                          {formatMonthIndo(l.end_month)} — Charge:{" "}
                          {formatRupiah(l.leave_fee)}
                        </p>
                        <p className="mt-0.5 text-slate-600">
                          Alasan: {l.reason || "-"}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
