import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  Camera,
  Eye,
  EyeOff,
  KeyRound,
  Save,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { InlineAlert, useAppAlert } from "../components/ModernAlertProvider";
import { ApiError, apiFetch } from "../lib/api";
import { compressImageFile } from "../lib/image";
import type { Coach, User } from "../types";

interface CoachProfilePageProps {
  user: User;
  onProfileSaved: (updatedName: string) => void;
}

interface ProfileFormState {
  name: string;
  phone: string;
  specialty: string;
  gender: string;
  birth_place: string;
  birth_date: string;
  address: string;
  photo_data: string;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "PL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function CoachProfilePage({ user, onProfileSaved }: CoachProfilePageProps) {
  const { setToast } = useAppAlert();

  const [coach, setCoach] = useState<Coach | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [form, setForm] = useState<ProfileFormState>({
    name: user.name || "",
    phone: "",
    specialty: "",
    gender: "",
    birth_place: "",
    birth_date: "",
    address: "",
    photo_data: "",
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    apiFetch<{ coach: Coach }>("/api/coaches/me")
      .then((res) => {
        if (!active) return;
        setCoach(res.coach);
        setForm({
          name: res.coach.name || user.name || "",
          phone: res.coach.phone || "",
          specialty: res.coach.specialty || "",
          gender: res.coach.gender || "",
          birth_place: res.coach.birth_place || "",
          birth_date: res.coach.birth_date || "",
          address: res.coach.address || "",
          photo_data: res.coach.photo_data || "",
        });
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err instanceof ApiError ? err.message : "Gagal memuat profil pelatih."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user.name]);

  async function handlePhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setProfileError("Pilih file gambar (JPG, PNG, atau WebP).");
      return;
    }
    setProfileError("");
    setUploadingPhoto(true);
    try {
      const compressed = await compressImageFile(file, 640, 0.8);
      setForm((prev) => ({ ...prev, photo_data: compressed }));
      setToast({
        type: "info",
        text: "Foto profil siap disimpan. Klik 'Simpan Data Pribadi' untuk menyimpan perubahan.",
      });
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Gagal memproses foto profil."
      );
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileError("");
    if (!form.name.trim()) {
      setProfileError("Nama lengkap wajib diisi.");
      return;
    }
    setSavingProfile(true);
    try {
      const res = await apiFetch<{ coach: Coach }>("/api/coaches/me", {
        method: "PUT",
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone.trim(),
          specialty: form.specialty.trim(),
          gender: form.gender,
          birth_place: form.birth_place.trim(),
          birth_date: form.birth_date.trim(),
          address: form.address.trim(),
          photo_data: form.photo_data,
        }),
      });
      setCoach(res.coach);
      setForm({
        name: res.coach.name,
        phone: res.coach.phone || "",
        specialty: res.coach.specialty || "",
        gender: res.coach.gender || "",
        birth_place: res.coach.birth_place || "",
        birth_date: res.coach.birth_date || "",
        address: res.coach.address || "",
        photo_data: res.coach.photo_data || "",
      });
      onProfileSaved(res.coach.name);
      setToast({
        type: "ok",
        text: "Data pribadi dan foto profil berhasil diperbarui.",
      });
    } catch (err) {
      setProfileError(
        err instanceof ApiError ? err.message : "Gagal menyimpan data pribadi."
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordError("");
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError("Semua kolom password wajib diisi.");
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError("Password baru minimal 6 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Konfirmasi password baru tidak cocok.");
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
      setToast({
        type: "ok",
        text: "Password akun berhasil diubah.",
      });
    } catch (err) {
      setPasswordError(
        err instanceof ApiError ? err.message : "Gagal mengubah password."
      );
    } finally {
      setSavingPassword(false);
    }
  }

  const displayName = form.name.trim() || coach?.name || user.name;

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#2563eb] via-[#1d4ed8] to-[#1e40af] p-6 text-white shadow-sm">
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-white/30 bg-white/15 shadow-sm">
              {form.photo_data ? (
                <img
                  src={form.photo_data}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-lg font-extrabold tracking-tight text-white">
                  {getInitials(displayName)}
                </span>
              )}
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
                Portal Pelatih • {coach?.code || "TSG Coach"}
              </p>
              <h1 className="mt-0.5 text-xl font-extrabold tracking-tight sm:text-2xl">
                {displayName}
              </h1>
              <p className="mt-0.5 text-xs font-medium text-blue-100">
                {coach?.assigned_class_name
                  ? `Pengampu ${coach.assigned_class_name}`
                  : "Pelatih Tirta Sani Gemilang"}
                {coach?.login_username || user.username
                  ? ` • Akun: ${coach?.login_username || user.username}`
                  : ""}
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-2 self-start rounded-full border border-white/25 bg-white/15 px-3.5 py-1.5 text-xs font-bold text-white backdrop-blur-xs sm:self-center">
            <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Profil &amp; Keamanan Akun
          </div>
        </div>
      </section>

      {loadError && <InlineAlert variant="error" message={loadError} />}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-medium text-slate-500 shadow-xs">
          Memuat data profil pelatih...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Data Pribadi &amp; Foto Profil
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Lengkapi biodata Anda dan unggah foto profil yang tampil di halaman presensi.
                </p>
              </div>
              {coach?.code && (
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                  Kode: {coach.code}
                </span>
              )}
            </div>

            <form onSubmit={handleSaveProfile} className="mt-5 space-y-5">
              {profileError && <InlineAlert variant="error" message={profileError} />}

              <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                  {form.photo_data ? (
                    <img
                      src={form.photo_data}
                      alt={displayName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-lg font-extrabold text-blue-700">
                      {getInitials(displayName)}
                    </span>
                  )}
                </div>
                <div className="flex-1 space-y-2">
                  <p className="text-xs font-bold text-slate-800">
                    Foto Profil Pelatih
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Format JPG/PNG/WebP. Foto ini otomatis ditampilkan pada kartu presensi datang &amp; pulang Anda.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-blue-700">
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      {uploadingPhoto ? "Memproses..." : "Upload Foto Profil"}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        disabled={uploadingPhoto}
                        className="sr-only"
                      />
                    </label>
                    {form.photo_data && (
                      <button
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, photo_data: "" }))}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Hapus Foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="coach-name"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    Nama Lengkap <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="coach-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, name: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    placeholder="Masukkan nama lengkap"
                  />
                </div>

                <div>
                  <label
                    htmlFor="coach-phone"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    No. HP / WhatsApp
                  </label>
                  <input
                    id="coach-phone"
                    type="text"
                    value={form.phone}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, phone: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    placeholder="08xxxxxxxxxx"
                  />
                </div>

                <div>
                  <label
                    htmlFor="coach-gender"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    Jenis Kelamin
                  </label>
                  <select
                    id="coach-gender"
                    value={form.gender}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, gender: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="">Pilih Jenis Kelamin</option>
                    <option value="L">Laki-laki</option>
                    <option value="P">Perempuan</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="coach-birth-place"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    Tempat Lahir
                  </label>
                  <input
                    id="coach-birth-place"
                    type="text"
                    value={form.birth_place}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, birth_place: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    placeholder="Kota/Kabupaten lahir"
                  />
                </div>

                <div>
                  <label
                    htmlFor="coach-birth-date"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    Tanggal Lahir
                  </label>
                  <input
                    id="coach-birth-date"
                    type="date"
                    value={form.birth_date}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, birth_date: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="coach-specialty"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    Spesialisasi / Sertifikasi Kepelatihan
                  </label>
                  <input
                    id="coach-specialty"
                    type="text"
                    value={form.specialty}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, specialty: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    placeholder="Contoh: Gaya Bebas & Kupu-Kupu, Lisensi Pelatih PRSI"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="coach-address"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    Alamat Domisili Lengkap
                  </label>
                  <textarea
                    id="coach-address"
                    rows={3}
                    value={form.address}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, address: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    placeholder="Alamat tempat tinggal saat ini"
                  />
                </div>
              </div>

              <div className="flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {savingProfile ? "Menyimpan..." : "Simpan Data Pribadi"}
                </button>
              </div>
            </form>
          </section>

          <section className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Ubah Password
                </h2>
                <p className="text-xs text-slate-500">
                  Username: <span className="font-bold text-slate-700">{coach?.login_username || user.username}</span>
                </p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
              {passwordError && (
                <InlineAlert variant="error" message={passwordError} />
              )}

              <div>
                <label
                  htmlFor="current-password"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Password Saat Ini
                </label>
                <div className="relative">
                  <input
                    id="current-password"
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
                  htmlFor="new-password"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Password Baru
                </label>
                <div className="relative">
                  <input
                    id="new-password"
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
                  htmlFor="confirm-password"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Konfirmasi Password Baru
                </label>
                <div className="relative">
                  <input
                    id="confirm-password"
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

              <button
                type="submit"
                disabled={savingPassword}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                {savingPassword ? "Memperbarui..." : "Simpan Password Baru"}
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
