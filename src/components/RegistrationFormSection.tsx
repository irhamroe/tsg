import { useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardList,
  Download,
  Lock,
  MessageCircle,
  Printer,
  Send,
  Trash2,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { InlineAlert } from "./ModernAlertProvider";
import { apiFetch, ApiError } from "../lib/api";
import { formatDateIndo, formatRupiah, normalizeWaPhone } from "../lib/format";
import { compressImageFile } from "../lib/image";
import { downloadRegistrationFormPdf } from "../lib/registrationDownload";
import {
  RegistrationAlertDialog,
  RegistrationPaymentInfo,
  buildRegistrationProofWaUrl,
  parsePaymentAccountsFromSettings,
  parseRupiahSetting,
  type RegistrationAlertState,
} from "./RegistrationAlertDialog";
import type { RegistrationItem, RegistrationLocation, SwimClass } from "../types";

function calculateAgeYears(birthDateStr: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDateStr.trim());
  if (!m) return null;
  const by = Number(m[1]);
  const bm = Number(m[2]);
  const bd = Number(m[3]);
  const now = new Date();
  const ny = now.getFullYear();
  const nm = now.getMonth() + 1;
  const nd = now.getDate();
  let age = ny - by;
  if (nm < bm || (nm === bm && nd < bd)) age -= 1;
  return age;
}

interface RegistrationFormSectionProps {
  settings: Record<string, string>;
  classes: SwimClass[];
  locations: RegistrationLocation[];
  onSubmitted?: () => void;
}

export function RegistrationFormSection({
  settings,
  classes,
  locations,
  onSubmitted,
}: RegistrationFormSectionProps) {
  const isOpen = settings.registration_open !== "0";
  const shirtSizes = (
    settings.registration_shirt_sizes ||
    "XS Anak,S Anak,M Anak,L Anak,XL Anak,S Dewasa,M Dewasa,L Dewasa,XL Dewasa"
  )
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

  const [fullName, setFullName] = useState("");
  const [nickname, setNickname] = useState("");
  const [gender, setGender] = useState<"L" | "P">("L");
  const [birthPlace, setBirthPlace] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [schoolOrigin, setSchoolOrigin] = useState("");
  const [schoolGrade, setSchoolGrade] = useState("");
  const [shirtSize, setShirtSize] = useState(shirtSizes[0] || "M Anak");
  const [hasSwimmingCourse, setHasSwimmingCourse] = useState("");
  const firstAvailableLoc =
    locations.find(
      (l) => l.remaining_quota === null || l.remaining_quota > 0
    )?.name ||
    locations[0]?.name ||
    "";
  const [trainingLocation, setTrainingLocation] = useState(firstAvailableLoc);
  const [desiredClassId, setDesiredClassId] = useState<string>(
    classes[0]?.id ? String(classes[0].id) : ""
  );
  const [parentName, setParentName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [studentPhoto, setStudentPhoto] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [alertModal, setAlertModal] = useState<RegistrationAlertState | null>(
    null
  );
  const [submitted, setSubmitted] = useState<{
    registration: RegistrationItem;
    message: string;
  } | null>(null);

  const birthDateRef = useRef<HTMLInputElement>(null);
  const locationSelectRef = useRef<HTMLSelectElement>(null);
  const photoSectionRef = useRef<HTMLDivElement>(null);
  const photoUploadLabelRef = useRef<HTMLLabelElement>(null);

  const waAdmin = normalizeWaPhone(
    settings.registration_payment_whatsapp?.trim() ||
      settings.whatsapp_number ||
      "6281234567890"
  );
  const registrationFeeAmount = parseRupiahSetting(
    settings.registration_payment_fee_amount,
    150000
  );
  const shirtFeeAmount = parseRupiahSetting(
    settings.registration_payment_shirt_fee,
    0
  );
  const paymentAccounts = parsePaymentAccountsFromSettings(settings);
  const selectedClassObj =
    classes.find((c) => String(c.id) === desiredClassId) || null;
  const paymentInfo = {
    instruction:
      settings.registration_payment_instruction ??
      "Silahkan melakukan pembayaran biaya pendaftaran ke :",
    accounts: paymentAccounts,
    registrationFee: registrationFeeAmount,
    shirtFee: shirtFeeAmount,
  };
  const submittedClassFee = submitted?.registration
    ? submitted.registration.desired_class_monthly_fee ??
      classes.find((c) => c.id === submitted.registration.desired_class_id)
        ?.monthly_fee ??
      null
    : null;
  const minAgeVal = Number(settings.registration_min_age);
  const maxAgeVal = Number(settings.registration_max_age);
  const minAge =
    Number.isFinite(minAgeVal) && minAgeVal > 0 ? Math.floor(minAgeVal) : 0;
  const maxAge =
    Number.isFinite(maxAgeVal) && maxAgeVal > 0 ? Math.floor(maxAgeVal) : 0;

  const calculatedAge = calculateAgeYears(birthDate);
  const isUnderAge =
    minAge > 0 && calculatedAge !== null && calculatedAge < minAge;
  const isOverAge =
    maxAge > 0 && calculatedAge !== null && calculatedAge > maxAge;
  const isAgeBlocked = isUnderAge || isOverAge;

  const ageWarningMsg = isUnderAge
    ? `Usia Anda kurang dari ${minAge} tahun, kembali lagi jika usia Anda sudah ${minAge} tahun.`
    : isOverAge
    ? `Mohon maaf, usia Anda melebihi batas maksimal pendaftaran (${maxAge} tahun).`
    : "";

  const ageHintLabel =
    minAge > 0 && maxAge > 0
      ? ` (Usia ${minAge} – ${maxAge} tahun)`
      : minAge > 0
      ? ` (Minimal usia ${minAge} tahun)`
      : maxAge > 0
      ? ` (Maksimal usia ${maxAge} tahun)`
      : "";

  const selectedLocationObj = locations.find(
    (l) => l.name === (trainingLocation || firstAvailableLoc)
  );
  const isLocationFull =
    locations.length > 0 &&
    selectedLocationObj !== undefined &&
    selectedLocationObj.remaining_quota !== null &&
    selectedLocationObj.remaining_quota <= 0;

  async function handlePhotoChange(file: File | undefined) {
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 600, 0.8);
      setStudentPhoto(compressed);
      setError("");
    } catch {
      setError("Gagal memproses foto siswa.");
    }
  }

  async function handleDownloadRegistration(reg: RegistrationItem) {
    setDownloading(true);
    try {
      await downloadRegistrationFormPdf(
        reg,
        reg.desired_class_name || undefined
      );
    } finally {
      setDownloading(false);
    }
  }

  function handleCloseAlert() {
    if (submitting) return;
    const target = alertModal?.focusTarget;
    setAlertModal(null);
    if (!target) return;
    requestAnimationFrame(() => {
      if (target === "birthDate") {
        birthDateRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
        birthDateRef.current?.focus();
      } else if (target === "location") {
        locationSelectRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
        locationSelectRef.current?.focus();
      } else if (target === "photo") {
        photoSectionRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
        photoUploadLabelRef.current?.focus();
      }
    });
  }

  function handlePrintFromAlert() {
    setAlertModal(null);
    setTimeout(() => {
      window.print();
    }, 120);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (isAgeBlocked) {
      setError(ageWarningMsg);
      setAlertModal({
        variant: "warning",
        title: "Usia Belum Memenuhi Syarat",
        message: ageWarningMsg,
        actionLabel: "Perbaiki Tanggal Lahir",
        focusTarget: "birthDate",
      });
      return;
    }
    if (isLocationFull) {
      const fullMsg = `Mohon maaf, kuota pendaftar untuk lokasi ${selectedLocationObj?.name} sudah penuh.`;
      setError(fullMsg);
      setAlertModal({
        variant: "warning",
        title: "Kuota Lokasi Latihan Penuh",
        message: fullMsg,
        actionLabel: "Pilih Lokasi Lain",
        focusTarget: "location",
      });
      return;
    }
    if (!studentPhoto) {
      const photoMsg = "Foto siswa wajib diunggah sebelum mengirim pendaftaran.";
      setError(photoMsg);
      setAlertModal({
        variant: "warning",
        title: "Foto Siswa Belum Diunggah",
        message:
          "Silakan unggah pas foto atau foto tampak wajah siswa sebelum mengirim formulir pendaftaran.",
        actionLabel: "Unggah Foto Siswa",
        focusTarget: "photo",
      });
      return;
    }
    setAlertModal({
      variant: "confirm",
      title: "Konfirmasi Pengiriman Pendaftaran",
      message:
        "Periksa kembali data peserta dan rincian biaya pendaftaran di bawah ini sebelum mengirim formulir.",
      confirmSummary: {
        fullName: fullName.trim(),
        birthDateLabel: birthDate ? formatDateIndo(birthDate) : "-",
        trainingLocation: trainingLocation || firstAvailableLoc || "-",
        className: selectedClassObj
          ? `Kelas ${selectedClassObj.name}`
          : "Konsultasikan dengan Pelatih",
        parentName: parentName.trim(),
        parentPhone: parentPhone.trim(),
      },
      feeBreakdown: {
        registrationFee: registrationFeeAmount,
        firstMonthFee: selectedClassObj?.monthly_fee ?? null,
        shirtFee: shirtFeeAmount,
        className: selectedClassObj?.name ?? null,
      },
    });
  }

  async function executeSubmitRegistration() {
    setError("");
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        registration: RegistrationItem;
        message: string;
      }>("/api/public/registrations", {
        method: "POST",
        body: JSON.stringify({
          full_name: fullName,
          nickname,
          gender,
          birth_place: birthPlace,
          birth_date: birthDate,
          address,
          phone,
          school_origin: schoolOrigin,
          school_grade: schoolGrade,
          shirt_size: shirtSize,
          has_swimming_course: hasSwimmingCourse,
          training_location: trainingLocation || firstAvailableLoc,
          student_photo: studentPhoto,
          desired_class_id: desiredClassId ? Number(desiredClassId) : null,
          parent_name: parentName,
          parent_phone: parentPhone,
        }),
      });
      const resolvedClassFee =
        res.registration.desired_class_monthly_fee ??
        selectedClassObj?.monthly_fee ??
        null;
      setSubmitted(res);
      onSubmitted?.();
      setAlertModal({
        variant: "success",
        title: "Pendaftaran Berhasil Dikirim",
        message:
          "Data calon siswa sudah tercatat. Silakan unduh atau cetak bukti pendaftaran untuk ditunjukkan saat verifikasi di lokasi latihan.",
        registration: res.registration,
        feeBreakdown: {
          registrationFee: registrationFeeAmount,
          firstMonthFee: resolvedClassFee,
          shirtFee: shirtFeeAmount,
          className: res.registration.desired_class_name ?? null,
        },
      });
      setFullName("");
      setNickname("");
      setBirthPlace("");
      setBirthDate("");
      setAddress("");
      setPhone("");
      setSchoolOrigin("");
      setSchoolGrade("");
      setHasSwimmingCourse("");
      setStudentPhoto("");
      setParentName("");
      setParentPhone("");
    } catch (err) {
      const errMsg =
        err instanceof ApiError
          ? err.message
          : "Gagal mengirim formulir pendaftaran.";
      setError(errMsg);
      setAlertModal({
        variant: "error",
        title: "Pendaftaran Gagal Dikirim",
        message: errMsg,
        actionLabel: "Tutup",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      id="pendaftaran"
      className="bg-gradient-to-b from-white via-sky-50/60 to-white py-16"
    >
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-800">
            <ClipboardList className="h-3.5 w-3.5" />
            Pendaftaran Siswa Baru
          </span>
          <h2 className="mt-3 text-2xl font-extrabold text-[#153c78] sm:text-4xl">
            {settings.registration_title || "Formulir Pendaftaran"}
          </h2>
          {settings.registration_subtitle && (
            <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600">
              {settings.registration_subtitle}
            </p>
          )}
          {settings.registration_fee_info && (
            <p className="mt-3 inline-block rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-bold text-[#153c78]">
              {settings.registration_fee_info}
            </p>
          )}
        </div>

        <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-lg shadow-sky-900/5 sm:p-10">
          {!isOpen ? (
            <div className="py-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <Lock className="h-7 w-7" />
              </div>
              <p className="mt-4 text-xl font-extrabold text-[#153c78]">
                Pendaftaran Belum Dibuka
              </p>
              <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
                {settings.registration_closed_message ||
                  "Pendaftaran siswa baru saat ini belum dibuka. Silakan pantau pengumuman di website atau hubungi Admin melalui WhatsApp untuk informasi jadwal gelombang berikutnya."}
              </p>
              <a
                href={`https://wa.me/${waAdmin}`}
                target="_blank"
                rel="noreferrer"
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-emerald-500 px-6 py-3 text-xs font-extrabold text-white hover:bg-emerald-600"
              >
                <MessageCircle className="h-4 w-4" />
                Hubungi WhatsApp Admin
              </a>
            </div>
          ) : submitted ? (
            <div className="space-y-6">
              {/* Alert Banner + Download & Cetak Options */}
              <div
                role="alert"
                className="no-print rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center"
              >
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <h3 className="mt-3 text-xl font-extrabold text-[#153c78]">
                  Pendaftaran Berhasil Dikirim!
                </h3>
                <p className="mt-1 inline-block rounded-lg bg-white px-3 py-1 font-mono text-sm font-extrabold text-[#153c78] ring-1 ring-emerald-200">
                  No. Registrasi: {submitted.registration.reg_no}
                </p>
                <p className="mx-auto mt-3 max-w-lg text-sm text-slate-600">
                  {submitted.message}
                </p>

                <RegistrationPaymentInfo
                  {...paymentInfo}
                  firstMonthFee={submittedClassFee}
                  className={submitted.registration.desired_class_name ?? null}
                  wrapperClassName="mx-auto mt-5 max-w-md"
                />

                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={() => handleDownloadRegistration(submitted.registration)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#153c78] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-[#0f2d5c] active:bg-[#0b2247] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#153c78]"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {downloading
                      ? "Menyiapkan PDF..."
                      : "Download Form Pendaftaran (PDF)"}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-extrabold text-slate-900 shadow-sm transition-colors hover:bg-amber-300 active:bg-amber-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#153c78]"
                  >
                    <Printer className="h-4 w-4" aria-hidden="true" />
                    Cetak Formulir
                  </button>
                  <a
                    href={buildRegistrationProofWaUrl(
                      waAdmin,
                      submitted.registration
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    Kirim Bukti ke Admin
                  </a>
                  <button
                    type="button"
                    onClick={() => setSubmitted(null)}
                    className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-slate-900 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#153c78]"
                  >
                    Daftarkan Peserta Lain
                  </button>
                </div>
              </div>

              {/* Preview & Print-ready Formulir Pendaftaran */}
              <div
                id="printable-receipt"
                className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 text-slate-800"
              >
                <div className="flex items-center justify-between border-b-2 border-[#153c78] pb-4">
                  <div className="flex items-center gap-3">
                    <BrandLogo size="lg" />
                    <div>
                      <h2 className="font-brand text-base font-extrabold uppercase text-[#153c78]">
                        TIRTA SANI GEMILANG
                      </h2>
                      <p className="font-brand-sub text-[9px] font-bold uppercase text-slate-500">
                        SWIMMING CLUB
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-extrabold text-slate-900">
                      Formulir Pendaftaran
                    </p>
                    <p className="font-mono text-xs font-bold text-[#0097b2]">
                      {submitted.registration.reg_no}
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex flex-col-reverse gap-5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex-1">
                    <span className="inline-block bg-amber-300 px-2.5 py-0.5 text-xs font-extrabold text-slate-900">
                      Data Peserta
                    </span>
                    <dl className="mt-3 space-y-2 text-sm">
                      {[
                        ["Nama Lengkap", submitted.registration.full_name],
                        ["Nama Panggilan", submitted.registration.nickname || "-"],
                        [
                          "Jenis Kelamin",
                          submitted.registration.gender === "L"
                            ? "Laki-laki"
                            : "Perempuan",
                        ],
                        [
                          "Tempat, Tgl Lahir",
                          `${submitted.registration.birth_place || "-"}, ${
                            submitted.registration.birth_date
                              ? formatDateIndo(submitted.registration.birth_date)
                              : "-"
                          }`,
                        ],
                        ["Alamat Rumah", submitted.registration.address || "-"],
                        ["No. Tlp/WA", submitted.registration.phone || "-"],
                        ["Asal Sekolah", submitted.registration.school_origin || "-"],
                        ["Kelas", submitted.registration.school_grade || "-"],
                        ["Ukuran Kaos", submitted.registration.shirt_size || "-"],
                        [
                          "Sudah pernah kursus renang ?",
                          submitted.registration.has_swimming_course || "-",
                        ],
                        [
                          "Lokasi Latihan",
                          submitted.registration.training_location || "-",
                        ],
                        [
                          "Program Diminati",
                          submitted.registration.desired_class_name ||
                            "Konsultasi Pelatih",
                        ],
                      ].map(([k, v]) => (
                        <div
                          key={k}
                          className="grid grid-cols-3 border-b border-dashed border-slate-200 pb-1.5"
                        >
                          <dt className="font-medium text-slate-600">{k}</dt>
                          <dd className="col-span-2 font-semibold text-slate-900">
                            : {v}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>

                  {submitted.registration.student_photo && (
                    <div className="shrink-0 self-center sm:self-start">
                      <img
                        src={submitted.registration.student_photo}
                        alt="Foto Siswa"
                        className="h-36 w-28 rounded-xl border border-slate-300 object-cover shadow-xs"
                      />
                    </div>
                  )}
                </div>

                <div className="mt-6">
                  <span className="inline-block bg-amber-300 px-2.5 py-0.5 text-xs font-extrabold text-slate-900">
                    Data Orangtua/Wali
                  </span>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div className="grid grid-cols-3 border-b border-dashed border-slate-200 pb-1.5">
                      <dt className="font-medium text-slate-600">Nama Ortu/Wali</dt>
                      <dd className="col-span-2 font-semibold text-slate-900">
                        : {submitted.registration.parent_name}
                      </dd>
                    </div>
                    <div className="grid grid-cols-3 border-b border-dashed border-slate-200 pb-1.5">
                      <dt className="font-medium text-slate-600">No. Telp/WA</dt>
                      <dd className="col-span-2 font-semibold text-slate-900">
                        : {submitted.registration.parent_phone}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-10 flex justify-end text-xs text-slate-600">
                  <div className="text-center">
                    <p>Orangtua/Wali</p>
                    <div className="mt-12 border-t border-slate-300 pt-1 font-bold text-slate-800">
                      {submitted.registration.parent_name}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {error && <InlineAlert variant="error" message={error} />}

              {/* Bagian 1: Data Peserta (highlight kuning sesuai gambar) */}
              <div>
                <div className="mb-4">
                  <span className="inline-block bg-amber-300 px-3 py-1 text-sm font-extrabold text-slate-900">
                    Data Peserta
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Nama Lengkap *
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nama lengkap sesuai akta / kartu keluarga"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#0097b2] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Nama Panggilan
                    </label>
                    <input
                      type="text"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder="Nama panggilan anak"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#0097b2] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Jenis Kelamin *
                    </label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as "L" | "P")}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#0097b2] focus:bg-white"
                    >
                      <option value="L">Laki-laki</option>
                      <option value="P">Perempuan</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Tempat Lahir
                    </label>
                    <input
                      type="text"
                      value={birthPlace}
                      onChange={(e) => setBirthPlace(e.target.value)}
                      placeholder="Contoh: Malang"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#0097b2] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Tanggal Lahir *{ageHintLabel}
                    </label>
                    <input
                      ref={birthDateRef}
                      type="date"
                      required
                      value={birthDate}
                      onChange={(e) => {
                        setBirthDate(e.target.value);
                        setError("");
                      }}
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none ${
                        isAgeBlocked
                          ? "border-rose-400 bg-rose-50 text-rose-900 focus:border-rose-500"
                          : "border-slate-200 bg-slate-50/70 focus:border-[#0097b2] focus:bg-white"
                      }`}
                    />
                  </div>

                  {isAgeBlocked && (
                    <div className="sm:col-span-2 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
                      <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-600" />
                      <span>{ageWarningMsg}</span>
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Alamat Rumah
                    </label>
                    <textarea
                      rows={2}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Alamat lengkap tempat tinggal saat ini"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#0097b2] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      No. Tlp/WA Peserta (opsional)
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="08..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#0097b2] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Asal Sekolah
                    </label>
                    <input
                      type="text"
                      value={schoolOrigin}
                      onChange={(e) => setSchoolOrigin(e.target.value)}
                      placeholder="Contoh: SDN 1 / TK / SMP..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#0097b2] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Kelas (di Sekolah)
                    </label>
                    <input
                      type="text"
                      value={schoolGrade}
                      onChange={(e) => setSchoolGrade(e.target.value)}
                      placeholder="Contoh: TK B / Kelas 3 SD / Kelas 7 SMP"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#0097b2] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Ukuran Kaos
                    </label>
                    <select
                      value={shirtSize}
                      onChange={(e) => setShirtSize(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#0097b2] focus:bg-white"
                    >
                      {shirtSizes.map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Sudah pernah kursus renang ? *
                    </label>
                    <select
                      required
                      value={hasSwimmingCourse}
                      onChange={(e) => setHasSwimmingCourse(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#0097b2] focus:bg-white"
                    >
                      <option value="">— Pilih Jawaban —</option>
                      <option value="Belum pernah">Belum pernah</option>
                      <option value="Sudah pernah">Sudah pernah</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Pilih Lokasi Latihan *
                    </label>
                    <select
                      ref={locationSelectRef}
                      required
                      value={trainingLocation || firstAvailableLoc}
                      onChange={(e) => {
                        setTrainingLocation(e.target.value);
                        setError("");
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#0097b2] focus:bg-white"
                    >
                      {locations.length === 0 ? (
                        <option value="Kolam Renang Tlogomas">
                          Kolam Renang Tlogomas
                        </option>
                      ) : (
                        locations.map((loc) => {
                          const full =
                            loc.remaining_quota !== null &&
                            loc.remaining_quota <= 0;
                          const quotaLabel =
                            loc.quota === null
                              ? "Kuota tersedia"
                              : full
                              ? "Kuota Penuh"
                              : `Sisa kuota: ${loc.remaining_quota} dari ${loc.quota}`;
                          return (
                            <option
                              key={loc.id}
                              value={loc.name}
                              disabled={full}
                            >
                              {loc.name} ({quotaLabel})
                            </option>
                          );
                        })
                      )}
                    </select>
                    {selectedLocationObj?.address && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        Alamat: {selectedLocationObj.address}
                      </p>
                    )}
                    {isLocationFull && (
                      <p className="mt-1 text-xs font-bold text-rose-600">
                        Kuota pendaftar untuk lokasi ini sudah penuh. Silakan
                        pilih lokasi latihan lainnya.
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Program Kelas Renang yang Diminati
                    </label>
                    <select
                      value={desiredClassId}
                      onChange={(e) => setDesiredClassId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#0097b2] focus:bg-white"
                    >
                      <option value="">— Konsultasikan dengan Pelatih —</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          Kelas {c.name} ({c.sessions_per_week}x/minggu —{" "}
                          {formatRupiah(c.monthly_fee)}/bln)
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Upload Foto Siswa */}
                  <div ref={photoSectionRef} className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Upload Foto Siswa * (Pas foto / foto tampak wajah jelas)
                    </label>
                    <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-sky-300 bg-sky-50/40 p-4 sm:flex-row sm:items-center">
                      {studentPhoto ? (
                        <img
                          src={studentPhoto}
                          alt="Preview Foto Siswa"
                          className="h-28 w-24 shrink-0 rounded-xl border border-slate-200 object-cover bg-white"
                        />
                      ) : (
                        <div className="flex h-28 w-24 shrink-0 flex-col items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400">
                          <Camera className="h-6 w-6" />
                          <span className="mt-1 text-[10px] font-semibold">
                            Foto Siswa
                          </span>
                        </div>
                      )}
                      <div className="flex-1 space-y-2">
                        <p className="text-xs text-slate-600">
                          Pilih foto calon siswa dari galeri HP atau komputer
                          (format JPG/PNG, otomatis dikompresi).
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <label
                            ref={photoUploadLabelRef}
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                (
                                  e.currentTarget.querySelector(
                                    'input[type="file"]'
                                  ) as HTMLInputElement | null
                                )?.click();
                              }
                            }}
                            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-[#153c78] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0f2d5c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#153c78]"
                          >
                            <Camera className="h-4 w-4" />
                            {studentPhoto ? "Ganti Foto Siswa" : "Pilih Foto Siswa"}
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) =>
                                handlePhotoChange(e.target.files?.[0])
                              }
                              className="hidden"
                            />
                          </label>
                          {studentPhoto && (
                            <button
                              type="button"
                              onClick={() => setStudentPhoto("")}
                              className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Hapus
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bagian 2: Data Orangtua/Wali (highlight kuning sesuai gambar) */}
              <div className="border-t border-slate-100 pt-6">
                <div className="mb-4">
                  <span className="inline-block bg-amber-300 px-3 py-1 text-sm font-extrabold text-slate-900">
                    Data Orangtua/Wali
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Nama Ortu/Wali *
                    </label>
                    <input
                      type="text"
                      required
                      value={parentName}
                      onChange={(e) => setParentName(e.target.value)}
                      placeholder="Nama lengkap Ayah / Ibu / Wali"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#0097b2] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      No. Telp/WA Ortu/Wali *
                    </label>
                    <input
                      type="text"
                      required
                      value={parentPhone}
                      onChange={(e) => setParentPhone(e.target.value)}
                      placeholder="0812..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#0097b2] focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row">
                <p className="text-xs text-slate-500">
                  Data Anda aman dan hanya digunakan untuk administrasi Club
                  Renang Tirta Sani Gemilang.
                </p>
                <button
                  type="submit"
                  disabled={submitting || isAgeBlocked || isLocationFull}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#153c78] to-[#0097b2] px-8 py-3 text-sm font-extrabold text-white shadow-md hover:opacity-95 disabled:opacity-60 cursor-pointer sm:w-auto"
                >
                  <Send className="h-4 w-4" />
                  {submitting ? "Mengirim..." : "Kirim Formulir Pendaftaran"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <RegistrationAlertDialog
        alert={alertModal}
        downloading={downloading}
        submitting={submitting}
        adminWa={waAdmin}
        paymentInfo={paymentInfo}
        onClose={handleCloseAlert}
        onConfirmSubmit={executeSubmitRegistration}
        onDownload={handleDownloadRegistration}
        onPrint={handlePrintFromAlert}
      />
    </section>
  );
}
