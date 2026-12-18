import { Camera, Trash2 } from "lucide-react";
import { compressImageFile } from "../lib/image";
import type { Student } from "../types";

export const TRAINING_LOCATION_OPTIONS = [
  "Hotel Bwalk",
  "Pusdik",
  "Tlogomas",
];

export const SHIRT_SIZE_OPTIONS = [
  "XS Anak",
  "S Anak",
  "M Anak",
  "L Anak",
  "XL Anak",
  "S Dewasa",
  "M Dewasa",
  "L Dewasa",
  "XL Dewasa",
];

export interface AthleteProfileValues {
  name: string;
  nickname: string;
  gender: "L" | "P";
  birthPlace: string;
  birthDate: string;
  address: string;
  schoolOrigin: string;
  schoolGrade: string;
  shirtSize: string;
  hasSwimmingCourse: string;
  trainingLocation: string;
  studentPhoto: string;
  parentName: string;
  parentPhone: string;
}

export function studentToProfileValues(s: Student): AthleteProfileValues {
  return {
    name: s.name || "",
    nickname: s.nickname || "",
    gender: s.gender || "L",
    birthPlace: s.birth_place || "",
    birthDate: s.birth_date || "",
    address: s.address || "",
    schoolOrigin: s.school_origin || "",
    schoolGrade: s.school_grade || "",
    shirtSize: s.shirt_size || "M Anak",
    hasSwimmingCourse: s.has_swimming_course || "",
    trainingLocation: s.training_location || "",
    studentPhoto: s.student_photo || "",
    parentName: s.parent_name || "",
    parentPhone: s.parent_phone || "",
  };
}

export function isAthleteProfileComplete(s: Student): boolean {
  return Boolean(
    s.name?.trim() &&
      s.birth_place?.trim() &&
      s.birth_date?.trim() &&
      s.address?.trim() &&
      s.school_origin?.trim() &&
      s.shirt_size?.trim() &&
      s.has_swimming_course?.trim() &&
      s.training_location?.trim() &&
      s.student_photo?.trim() &&
      s.parent_name?.trim() &&
      s.parent_phone?.trim()
  );
}

interface AthleteProfileFieldsProps {
  idPrefix: string;
  values: AthleteProfileValues;
  onChange: (patch: Partial<AthleteProfileValues>) => void;
  requireComplete?: boolean;
  onPhotoError?: (msg: string) => void;
}

export function AthleteProfileFields({
  idPrefix,
  values,
  onChange,
  requireComplete = false,
  onPhotoError,
}: AthleteProfileFieldsProps) {
  const inputCls =
    "w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#153c78] focus:bg-white focus:outline-none";

  async function handlePhotoFile(file: File | undefined) {
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 600, 0.8);
      onChange({ studentPhoto: compressed });
    } catch {
      onPhotoError?.("Gagal memproses foto atlet.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-3">
          <span className="inline-block rounded-md bg-amber-300 px-3 py-1 text-xs font-extrabold text-slate-900">
            Data Atlet
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label
              htmlFor={`${idPrefix}-name`}
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Nama Lengkap *
            </label>
            <input
              id={`${idPrefix}-name`}
              type="text"
              required
              value={values.name}
              onChange={(e) => onChange({ name: e.target.value })}
              placeholder="Nama lengkap sesuai akta / kartu keluarga"
              className={inputCls}
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-nickname`}
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Nama Panggilan
            </label>
            <input
              id={`${idPrefix}-nickname`}
              type="text"
              value={values.nickname}
              onChange={(e) => onChange({ nickname: e.target.value })}
              placeholder="Nama panggilan atlet"
              className={inputCls}
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-gender`}
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Jenis Kelamin *
            </label>
            <select
              id={`${idPrefix}-gender`}
              value={values.gender}
              onChange={(e) =>
                onChange({ gender: e.target.value as "L" | "P" })
              }
              className={inputCls}
            >
              <option value="L">Laki-laki</option>
              <option value="P">Perempuan</option>
            </select>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-birth-place`}
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Tempat Lahir{requireComplete ? " *" : ""}
            </label>
            <input
              id={`${idPrefix}-birth-place`}
              type="text"
              required={requireComplete}
              value={values.birthPlace}
              onChange={(e) => onChange({ birthPlace: e.target.value })}
              placeholder="Contoh: Malang"
              className={inputCls}
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-birth-date`}
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Tanggal Lahir{requireComplete ? " *" : ""}
            </label>
            <input
              id={`${idPrefix}-birth-date`}
              type="date"
              required={requireComplete}
              value={values.birthDate}
              onChange={(e) => onChange({ birthDate: e.target.value })}
              className={inputCls}
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor={`${idPrefix}-address`}
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Alamat Rumah{requireComplete ? " *" : ""}
            </label>
            <textarea
              id={`${idPrefix}-address`}
              rows={2}
              required={requireComplete}
              value={values.address}
              onChange={(e) => onChange({ address: e.target.value })}
              placeholder="Alamat lengkap tempat tinggal saat ini"
              className={inputCls}
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-school`}
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Asal Sekolah{requireComplete ? " *" : ""}
            </label>
            <input
              id={`${idPrefix}-school`}
              type="text"
              required={requireComplete}
              value={values.schoolOrigin}
              onChange={(e) => onChange({ schoolOrigin: e.target.value })}
              placeholder="Contoh: SDN 1 / TK / SMP..."
              className={inputCls}
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-grade`}
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Kelas (di Sekolah)
            </label>
            <input
              id={`${idPrefix}-grade`}
              type="text"
              value={values.schoolGrade}
              onChange={(e) => onChange({ schoolGrade: e.target.value })}
              placeholder="Contoh: TK B / Kelas 3 SD / Kelas 7 SMP"
              className={inputCls}
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-shirt`}
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Ukuran Kaos
            </label>
            <select
              id={`${idPrefix}-shirt`}
              value={values.shirtSize}
              onChange={(e) => onChange({ shirtSize: e.target.value })}
              className={inputCls}
            >
              <option value="">Pilih Ukuran Kaos</option>
              {SHIRT_SIZE_OPTIONS.map((sz) => (
                <option key={sz} value={sz}>
                  {sz}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-course`}
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Sudah pernah kursus renang ?{requireComplete ? " *" : ""}
            </label>
            <select
              id={`${idPrefix}-course`}
              required={requireComplete}
              value={values.hasSwimmingCourse}
              onChange={(e) => onChange({ hasSwimmingCourse: e.target.value })}
              className={inputCls}
            >
              <option value="">Pilih Jawaban</option>
              <option value="Belum pernah">Belum pernah</option>
              <option value="Sudah pernah">Sudah pernah</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor={`${idPrefix}-location`}
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Tempat Latihan
            </label>
            <select
              id={`${idPrefix}-location`}
              value={values.trainingLocation}
              onChange={(e) => onChange({ trainingLocation: e.target.value })}
              className={inputCls}
            >
              <option value="">Belum ditentukan</option>
              {TRAINING_LOCATION_OPTIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-bold text-slate-700">
              Foto Atlet (Pas foto / foto tampak wajah jelas)
            </span>
            <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-sky-300 bg-sky-50/40 p-4 sm:flex-row sm:items-center">
              {values.studentPhoto ? (
                <img
                  src={values.studentPhoto}
                  alt="Preview Foto Atlet"
                  className="h-28 w-24 shrink-0 rounded-xl border border-slate-200 bg-white object-cover"
                />
              ) : (
                <div className="flex h-28 w-24 shrink-0 flex-col items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400">
                  <Camera className="h-6 w-6" aria-hidden="true" />
                  <span className="mt-1 text-[10px] font-semibold">
                    Foto Atlet
                  </span>
                </div>
              )}
              <div className="flex-1 space-y-2">
                <p className="text-xs text-slate-600">
                  Pilih foto atlet dari galeri HP atau komputer (format JPG/PNG,
                  otomatis dikompresi).
                </p>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#153c78] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0f2d5c]">
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {values.studentPhoto ? "Ganti Foto" : "Pilih Foto Atlet"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handlePhotoFile(e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                  {values.studentPhoto && (
                    <button
                      type="button"
                      onClick={() => onChange({ studentPhoto: "" })}
                      className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Hapus
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-200 pt-5">
        <div className="mb-3">
          <span className="inline-block rounded-md bg-amber-300 px-3 py-1 text-xs font-extrabold text-slate-900">
            Data Orang Tua / Wali
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-parent-name`}
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Nama Orang Tua / Wali{requireComplete ? " *" : ""}
            </label>
            <input
              id={`${idPrefix}-parent-name`}
              type="text"
              required={requireComplete}
              value={values.parentName}
              onChange={(e) => onChange({ parentName: e.target.value })}
              placeholder="Nama lengkap Ayah / Ibu / Wali"
              className={inputCls}
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-parent-phone`}
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              No. Telp / WA Orang Tua / Wali{requireComplete ? " *" : ""}
            </label>
            <input
              id={`${idPrefix}-parent-phone`}
              type="text"
              required={requireComplete}
              value={values.parentPhone}
              onChange={(e) => onChange({ parentPhone: e.target.value })}
              placeholder="0812..."
              className={inputCls}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
