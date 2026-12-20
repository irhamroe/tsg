import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Camera, KeyRound, Pencil, Plus, Trash2, X } from "lucide-react";
import { useAppAlert } from "../components/ModernAlertProvider";
import { apiFetch, ApiError } from "../lib/api";
import { compressImageFile } from "../lib/image";
import type { Coach, SwimClass } from "../types";

export function CoachesPage() {
  const { setToast, confirmDialog } = useAppAlert();
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [classes, setClasses] = useState<SwimClass[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Coach | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [assignedClassId, setAssignedClassId] = useState<string>("");
  const [photoData, setPhotoData] = useState("");
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [coRes, clRes] = await Promise.all([
        apiFetch<{ coaches: Coach[] }>("/api/coaches"),
        apiFetch<{ classes: SwimClass[] }>("/api/classes"),
      ]);
      setCoaches(coRes.coaches);
      setClasses(clRes.classes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    setCode("");
    setName("");
    setPhone("");
    setSpecialty("");
    setAssignedClassId("");
    setPhotoData("");
    setLoginUsername("");
    setLoginPassword("");
    setActive(true);
    setModalOpen(true);
  }

  function openEdit(c: Coach) {
    setEditing(c);
    setCode(c.code);
    setName(c.name);
    setPhone(c.phone || "");
    setSpecialty(c.specialty || "");
    setAssignedClassId(c.assigned_class_id ? String(c.assigned_class_id) : "");
    setPhotoData(c.photo_data || "");
    setLoginUsername(c.login_username || "");
    setLoginPassword("");
    setActive(c.active === 1);
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      const payload = {
        code: code.trim() || undefined,
        name,
        phone,
        specialty,
        assigned_class_id: assignedClassId ? Number(assignedClassId) : null,
        photo_data: photoData,
        active,
        login_username: loginUsername.trim() || undefined,
        login_password: loginPassword || undefined,
      };
      if (editing) {
        await apiFetch(`/api/coaches/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setToast({ type: "ok", text: `Data pelatih ${name} diperbarui.` });
      } else {
        await apiFetch("/api/coaches", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setToast({ type: "ok", text: `Pelatih ${name} berhasil ditambahkan.` });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menyimpan pelatih.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(c: Coach) {
    const confirmed = await confirmDialog({
      title: "Hapus Data Pelatih",
      message: `Hapus pelatih ${c.name} (${c.code}) beserta akun loginnya?`,
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!confirmed) {
      return;
    }
    try {
      await apiFetch(`/api/coaches/${c.id}`, { method: "DELETE" });
      setToast({ type: "ok", text: `Pelatih ${c.name} dihapus.` });
      await loadData();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menghapus pelatih.",
      });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Data Pelatih & Akun Login
          </h1>
          <p className="text-sm text-slate-500">
            Kelola profil pelatih renang serta akses login pelatih.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-cyan-700 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Tambah Pelatih
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Memuat data pelatih...
          </div>
        ) : (
          coaches.map((c) => (
            <div
              key={c.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    {c.photo_data ? (
                      <img
                        src={c.photo_data}
                        alt={c.name}
                        className="h-12 w-12 shrink-0 rounded-full border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-xs font-extrabold text-slate-600">
                        {c.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <span className="font-mono text-xs font-bold text-cyan-700">
                        {c.code}
                      </span>
                      <h3 className="mt-0.5 text-base font-bold text-slate-900">
                        {c.name}
                      </h3>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      c.active === 1
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {c.active === 1 ? "Aktif" : "Nonaktif"}
                  </span>
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                  <p>
                    <span className="font-semibold text-slate-800">
                      Kelas Binaan:
                    </span>{" "}
                    {c.assigned_class_name || "Umum / Lintas Kelas"}
                  </p>
                  <p>
                    <span className="font-semibold text-slate-800">
                      Spesialisasi:
                    </span>{" "}
                    {c.specialty || "-"}
                  </p>
                  <p>
                    <span className="font-semibold text-slate-800">No. HP:</span>{" "}
                    {c.phone || "-"}
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                  {c.login_username ? (
                    <span className="text-slate-700">
                      Akun login:{" "}
                      <strong className="font-mono">@{c.login_username}</strong>
                    </span>
                  ) : (
                    <span className="text-slate-400">
                      Belum memiliki akun login
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => openEdit(c)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(c)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-rose-600 hover:border-rose-200 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? "Edit Data Pelatih" : "Tambah Pelatih Baru"}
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
                    Nama Pelatih *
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
                    Kode (Otomatis jika kosong)
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="PLT-004"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    No. HP / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Kelas Binaan Utama
                  </label>
                  <select
                    value={assignedClassId}
                    onChange={(e) => setAssignedClassId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  >
                    <option value="">Umum / Semua Kelas</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Spesialisasi
                </label>
                <input
                  type="text"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Foto Pelatih
                </label>
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  {photoData ? (
                    <img
                      src={photoData}
                      alt="Foto pelatih"
                      className="h-14 w-14 shrink-0 rounded-full border border-slate-200 bg-white object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-400">
                      <Camera className="h-5 w-5" />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100">
                      <Camera className="h-3.5 w-3.5" />
                      {photoData ? "Ganti Foto" : "Upload Foto Pelatih"}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          compressImageFile(file, 640, 0.8)
                            .then(setPhotoData)
                            .catch(() =>
                              setToast({
                                type: "err",
                                text: "Gagal memproses foto pelatih.",
                              })
                            );
                        }}
                        className="hidden"
                      />
                    </label>
                    {photoData && (
                      <button
                        type="button"
                        onClick={() => setPhotoData("")}
                        className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        Hapus Foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <p className="text-xs font-bold uppercase text-slate-600">
                  Akun Login Pelatih (Opsional)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Username Login
                    </label>
                    <input
                      type="text"
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      {editing?.user_id
                        ? "Password Baru (opsional)"
                        : "Password (min. 6 karakter)"}
                    </label>
                    <input
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>
              </div>

              {editing && (
                <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-cyan-600"
                  />
                  Pelatih Aktif
                </label>
              )}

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
                  {saving ? "Menyimpan..." : "Simpan Pelatih"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
