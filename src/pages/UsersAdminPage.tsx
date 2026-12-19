import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Award,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  UserX,
  Waves,
  X,
} from "lucide-react";
import { InlineAlert, useAppAlert } from "../components/ModernAlertProvider";
import { apiFetch, ApiError } from "../lib/api";
import type { Coach, Student, User, UserAccountItem, UserRole } from "../types";

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  coach: "Pelatih",
  parent: "Orang Tua",
};

const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  admin: "bg-indigo-50 text-indigo-800 border-indigo-200",
  coach: "bg-sky-50 text-sky-800 border-sky-200",
  parent: "bg-amber-50 text-amber-800 border-amber-200",
};

export function UsersAdminPage({ currentUser }: { currentUser: User }) {
  const { setToast, confirmDialog } = useAppAlert();
  const [users, setUsers] = useState<UserAccountItem[]>([]);
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserAccountItem | null>(null);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [role, setRole] = useState<UserRole>("admin");
  const [coachId, setCoachId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [password, setPassword] = useState("");
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [uRes, cRes, sRes] = await Promise.all([
        apiFetch<{ users: UserAccountItem[] }>("/api/users"),
        apiFetch<{ coaches: Coach[] }>("/api/coaches"),
        apiFetch<{ students: Student[] }>("/api/students"),
      ]);
      setUsers(uRes.users);
      setCoaches(cRes.coaches);
      setStudents(sRes.students);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal memuat daftar pengguna."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen]);

  function openCreate() {
    setEditing(null);
    setName("");
    setUsername("");
    setRole("admin");
    setCoachId("");
    setStudentId("");
    setPassword("");
    setActive(true);
    setModalOpen(true);
  }

  function openEdit(item: UserAccountItem) {
    setEditing(item);
    setName(item.name);
    setUsername(item.username);
    setRole(item.role);
    setCoachId(item.coach_id ? String(item.coach_id) : "");
    setStudentId(item.student_id ? String(item.student_id) : "");
    setPassword("");
    setActive(item.active === 1);
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      if (editing) {
        await apiFetch(`/api/users/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify({
            name,
            username,
            role,
            coach_id: role === "coach" && coachId ? Number(coachId) : null,
            student_id: role === "parent" && studentId ? Number(studentId) : null,
            active: active ? 1 : 0,
            ...(password ? { new_password: password } : {}),
          }),
        });
        setToast({ type: "ok", text: "Data pengguna berhasil diperbarui." });
      } else {
        await apiFetch("/api/users", {
          method: "POST",
          body: JSON.stringify({
            name,
            username,
            password,
            role,
            coach_id: role === "coach" && coachId ? Number(coachId) : null,
            student_id: role === "parent" && studentId ? Number(studentId) : null,
            active: active ? 1 : 0,
          }),
        });
        setToast({ type: "ok", text: "Pengguna baru berhasil ditambahkan." });
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menyimpan pengguna.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(item: UserAccountItem) {
    setToast(null);
    try {
      await apiFetch(`/api/users/${item.id}`, {
        method: "PUT",
        body: JSON.stringify({ active: item.active === 1 ? 0 : 1 }),
      });
      setToast({
        type: "ok",
        text:
          item.active === 1
            ? `Akun ${item.username} dinonaktifkan.`
            : `Akun ${item.username} diaktifkan kembali.`,
      });
      await loadAll();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal mengubah status akun.",
      });
    }
  }

  async function handleDelete(item: UserAccountItem) {
    const confirmed = await confirmDialog({
      title: "Hapus Akun Pengguna",
      message: `Hapus akun pengguna "${item.name}" (@${item.username})?`,
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!confirmed) {
      return;
    }
    setToast(null);
    try {
      await apiFetch(`/api/users/${item.id}`, { method: "DELETE" });
      setToast({ type: "ok", text: `Akun @${item.username} berhasil dihapus.` });
      await loadAll();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menghapus pengguna.",
      });
    }
  }

  const filtered = users.filter((u) => {
    if (roleFilter !== "all" && u.role !== roleFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      (u.coach_name || "").toLowerCase().includes(q) ||
      (u.student_name || "").toLowerCase().includes(q)
    );
  });

  const adminCount = users.filter((u) => u.role === "admin").length;
  const coachCount = users.filter((u) => u.role === "coach").length;
  const parentCount = users.filter((u) => u.role === "parent").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Manajemen Pengguna
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola akun login Admin, Pelatih, dan Orang Tua atau Wali Atlet.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tambah Pengguna
        </button>
      </div>

      {error && <InlineAlert variant="error" message={error} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 p-5 text-white shadow-xs">
          <Users
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
              Total Akun
            </span>
            <div className="rounded-xl border border-white/20 bg-white/15 p-2">
              <Users className="h-4.5 w-4.5 text-white" aria-hidden="true" />
            </div>
          </div>
          <p className="relative mt-3 text-3xl font-extrabold">{users.length}</p>
          <p className="relative mt-1 text-xs font-medium text-blue-100">
            Seluruh pengguna terdaftar
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600 to-purple-700 p-5 text-white shadow-xs">
          <ShieldCheck
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-violet-100">
              Admin
            </span>
            <div className="rounded-xl border border-white/20 bg-white/15 p-2">
              <ShieldCheck className="h-4.5 w-4.5 text-white" aria-hidden="true" />
            </div>
          </div>
          <p className="relative mt-3 text-3xl font-extrabold">{adminCount}</p>
          <p className="relative mt-1 text-xs font-medium text-violet-100">
            Pengelola portal sistem
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-700 to-emerald-800 p-5 text-white shadow-xs">
          <Award
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
              Pelatih
            </span>
            <div className="rounded-xl border border-white/20 bg-white/15 p-2">
              <Award className="h-4.5 w-4.5 text-white" aria-hidden="true" />
            </div>
          </div>
          <p className="relative mt-3 text-3xl font-extrabold">{coachCount}</p>
          <p className="relative mt-1 text-xs font-medium text-emerald-100">
            Akses absensi & rapor atlet
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-orange-700 to-amber-700 p-5 text-white shadow-xs">
          <Waves
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-100">
              Orang Tua / Atlet
            </span>
            <div className="rounded-xl border border-white/20 bg-white/15 p-2">
              <Waves className="h-4.5 w-4.5 text-white" aria-hidden="true" />
            </div>
          </div>
          <p className="relative mt-3 text-3xl font-extrabold">{parentCount}</p>
          <p className="relative mt-1 text-xs font-medium text-amber-100">
            Akses portal orang tua
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(["all", "admin", "coach", "parent"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`min-h-10 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                roleFilter === r
                  ? "bg-blue-600 text-white shadow-xs"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {r === "all" ? "Semua Role" : ROLE_LABELS[r]}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau username..."
            aria-label="Cari pengguna"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#153c78] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-8 text-center text-sm font-medium text-slate-600">
            Memuat data pengguna...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <ShieldCheck
              className="mx-auto h-10 w-10 text-slate-300"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-bold text-slate-800">
              Tidak ada pengguna ditemukan
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Ubah kata kunci pencarian atau tambahkan pengguna baru.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3.5">Nama</th>
                  <th className="px-4 py-3.5">Username</th>
                  <th className="px-4 py-3.5">Role</th>
                  <th className="px-4 py-3.5">Tautan Data</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  const isSelf = item.id === currentUser.id;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 font-bold text-slate-900">
                        {item.name}
                        {isSelf && (
                          <span className="ml-2 rounded-md bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                            Akun Anda
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-700">
                        @{item.username}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-bold ${ROLE_BADGE_CLASSES[item.role]}`}
                        >
                          {ROLE_LABELS[item.role]}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {item.role === "coach" && item.coach_name
                          ? `${item.coach_name} (${item.coach_code})`
                          : item.role === "parent" && item.student_name
                          ? `${item.student_name} (${item.student_nis})`
                          : "-"}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-bold ${
                            item.active === 1
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-rose-200 bg-rose-50 text-rose-800"
                          }`}
                        >
                          {item.active === 1 ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            aria-label={`Edit pengguna ${item.name}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => handleToggleActive(item)}
                            aria-label={
                              item.active === 1
                                ? `Nonaktifkan ${item.name}`
                                : `Aktifkan ${item.name}`
                            }
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                          >
                            {item.active === 1 ? (
                              <UserX className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <UserCheck className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => handleDelete(item)}
                            aria-label={`Hapus ${item.name}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-modal-title"
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2
                id="user-modal-title"
                className="text-lg font-extrabold text-slate-900"
              >
                {editing ? "Edit Akun Pengguna" : "Tambah Akun Pengguna"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup dialog"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="usr-name"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  Nama Lengkap *
                </label>
                <input
                  id="usr-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="usr-username"
                    className="mb-1 block text-xs font-bold text-slate-700"
                  >
                    Username *
                  </label>
                  <input
                    id="usr-username"
                    type="text"
                    required
                    minLength={3}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="usr-role"
                    className="mb-1 block text-xs font-bold text-slate-700"
                  >
                    Role Akses *
                  </label>
                  <select
                    id="usr-role"
                    value={role}
                    disabled={editing?.id === currentUser.id}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:outline-none disabled:bg-slate-100"
                  >
                    <option value="admin">Admin</option>
                    <option value="coach">Pelatih</option>
                    <option value="parent">Orang Tua</option>
                  </select>
                </div>
              </div>

              {role === "coach" && (
                <div>
                  <label
                    htmlFor="usr-coach"
                    className="mb-1 block text-xs font-bold text-slate-700"
                  >
                    Tautkan ke Data Pelatih
                  </label>
                  <select
                    id="usr-coach"
                    value={coachId}
                    onChange={(e) => setCoachId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:outline-none"
                  >
                    <option value="">Tanpa tautan pelatih</option>
                    {coaches.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {role === "parent" && (
                <div>
                  <label
                    htmlFor="usr-student"
                    className="mb-1 block text-xs font-bold text-slate-700"
                  >
                    Tautkan ke Data Atlet
                  </label>
                  <select
                    id="usr-student"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:outline-none"
                  >
                    <option value="">Tanpa tautan atlet</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.nis})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="usr-pw"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  {editing
                    ? "Password Baru (kosongkan jika tidak ingin mengubah)"
                    : "Password * (minimal 6 karakter)"}
                </label>
                <input
                  id="usr-pw"
                  type="password"
                  required={!editing}
                  minLength={editing ? undefined : 6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={active}
                  disabled={editing?.id === currentUser.id}
                  onChange={(e) => setActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Akun aktif dan dapat login
              </label>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-10 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-10 rounded-xl bg-[#153c78] px-5 py-2 text-sm font-bold text-white hover:bg-[#0f2d5c] disabled:opacity-60"
                >
                  {saving ? "Menyimpan..." : "Simpan Akun"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
