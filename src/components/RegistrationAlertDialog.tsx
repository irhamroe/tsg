import { useEffect, useRef } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  MessageCircle,
  Pencil,
  Printer,
  Send,
  X,
} from "lucide-react";
import { formatRupiah } from "../lib/format";
import type { RegistrationBankAccount, RegistrationItem } from "../types";

export function parsePaymentAccountsFromSettings(settings: {
  registration_payment_accounts?: string;
  registration_payment_bank_name?: string;
  registration_payment_bank_logo?: string;
  registration_payment_account_number?: string;
  registration_payment_account_holder?: string;
}): RegistrationBankAccount[] {
  const rawJson = settings.registration_payment_accounts;
  if (rawJson !== undefined) {
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        return parsed
          .filter(
            (item): item is Partial<RegistrationBankAccount> =>
              Boolean(item) && typeof item === "object"
          )
          .map((item) => ({
            bank_name: String(item.bank_name || "").trim(),
            bank_logo: String(item.bank_logo || "").trim(),
            account_number: String(item.account_number || "").trim(),
            account_holder: String(item.account_holder || "").trim(),
          }))
          .filter(
            (acc) =>
              acc.bank_name ||
              acc.bank_logo ||
              acc.account_number ||
              acc.account_holder
          );
      }
    } catch {
      return [];
    }
  }

  const fallbackNum = (settings.registration_payment_account_number ?? "0584903201").trim();
  const fallbackName = (settings.registration_payment_bank_name ?? "Bank BNI").trim();
  const fallbackLogo = (settings.registration_payment_bank_logo ?? "/logo-bni.png").trim();
  const fallbackHolder = (settings.registration_payment_account_holder ?? "Ahmad Muhajir").trim();
  if (!fallbackNum && !fallbackName && !fallbackLogo && !fallbackHolder) {
    return [];
  }
  return [
    {
      bank_name: fallbackName,
      bank_logo: fallbackLogo,
      account_number: fallbackNum,
      account_holder: fallbackHolder,
    },
  ];
}

export function parseRupiahSetting(val: string | undefined, fallback = 0): number {
  if (val === undefined || val.trim() === "") return fallback;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.round(num);
}

export function buildRegistrationProofWaUrl(
  waAdmin: string,
  reg: RegistrationItem
): string {
  const cleanPhone = waAdmin.replace(/\D/g, "") || "6281234567890";
  const text = [
    "Halo Admin Tirta Sani Gemilang, saya sudah mengisi formulir pendaftaran online dan ingin mengirimkan bukti pembayaran biaya pendaftaran.",
    "",
    `No. Registrasi: ${reg.reg_no}`,
    `Nama Peserta: ${reg.full_name}`,
    `Lokasi Latihan: ${reg.training_location || "-"}`,
    `Program Kelas: ${reg.desired_class_name || "Konsultasi Pelatih"}`,
    `Orang Tua/Wali: ${reg.parent_name}`,
  ].join("\n");
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
}

export interface RegistrationFeeConfig {
  registrationFee?: number;
  firstMonthFee?: number | null;
  shirtFee?: number;
  className?: string | null;
}

export interface RegistrationPaymentConfig extends RegistrationFeeConfig {
  instruction?: string;
  accounts?: RegistrationBankAccount[];
}

export function RegistrationFeeBreakdown({
  registrationFee = 0,
  firstMonthFee = null,
  shirtFee = 0,
  className,
  wrapperClassName = "",
}: RegistrationFeeConfig & {
  wrapperClassName?: string;
}) {
  const safeRegFee = Math.max(0, registrationFee || 0);
  const safeShirtFee = Math.max(0, shirtFee || 0);
  const hasClassFee =
    typeof firstMonthFee === "number" && Number.isFinite(firstMonthFee);
  const safeFirstMonth = hasClassFee ? Math.max(0, firstMonthFee) : 0;
  const totalAmount = safeRegFee + safeFirstMonth + safeShirtFee;

  return (
    <div
      className={`rounded-xl border border-sky-200 bg-sky-50/75 p-4 text-left ${wrapperClassName}`}
    >
      <p className="text-xs font-extrabold uppercase tracking-wide text-[#153c78]">
        Rincian Biaya Pendaftaran
      </p>
      <dl className="mt-2.5 space-y-1.5 text-xs sm:text-sm">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-slate-700">Biaya Pendaftaran</dt>
          <dd className="font-bold text-slate-900">
            {formatRupiah(safeRegFee)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-slate-700">
            Iuran Bulan Pertama
            {className ? ` (Kelas ${className})` : ""}
          </dt>
          <dd className="font-bold text-slate-900">
            {hasClassFee
              ? formatRupiah(safeFirstMonth)
              : "Menunggu penentuan kelas"}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-slate-700">Kaos Club</dt>
          <dd className="font-bold text-slate-900">
            {formatRupiah(safeShirtFee)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-2 border-t border-sky-200 pt-2">
          <dt className="font-extrabold text-[#153c78]">Total Pembayaran</dt>
          <dd className="text-sm font-extrabold text-[#153c78] sm:text-base">
            {formatRupiah(totalAmount)}
            {!hasClassFee ? " + Iuran kelas" : ""}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export function RegistrationPaymentInfo({
  instruction = "Silahkan melakukan pembayaran biaya pendaftaran ke :",
  accounts = [
    {
      bank_name: "Bank BNI",
      bank_logo: "/logo-bni.png",
      account_number: "0584903201",
      account_holder: "Ahmad Muhajir",
    },
  ],
  registrationFee = 0,
  firstMonthFee = null,
  shirtFee = 0,
  className: selectedClassName,
  wrapperClassName = "",
}: RegistrationPaymentConfig & {
  wrapperClassName?: string;
}) {
  const cleanInstruction = instruction.trim();
  const validAccounts = accounts.filter(
    (acc) =>
      acc.bank_name.trim() ||
      acc.bank_logo.trim() ||
      acc.account_number.trim() ||
      acc.account_holder.trim()
  );

  return (
    <div className={`space-y-3 ${wrapperClassName}`}>
      <RegistrationFeeBreakdown
        registrationFee={registrationFee}
        firstMonthFee={firstMonthFee}
        shirtFee={shirtFee}
        className={selectedClassName}
      />

      {validAccounts.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/75 p-4 text-left">
          {cleanInstruction && (
            <p className="text-xs font-bold text-slate-800 sm:text-sm">
              {cleanInstruction}
            </p>
          )}
          <div className="mt-2.5 space-y-2.5">
            {validAccounts.map((acc, idx) => (
              <div
                key={`${acc.account_number}-${idx}`}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2.5"
              >
                {(acc.bank_logo.trim() ||
                  acc.bank_name.trim() ||
                  acc.account_number.trim()) && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    {acc.bank_logo.trim() ? (
                      <img
                        src={acc.bank_logo}
                        alt={acc.bank_name.trim() || "Logo Bank"}
                        className="h-5 w-auto max-w-[120px] object-contain"
                      />
                    ) : acc.bank_name.trim() ? (
                      <span className="text-sm font-extrabold text-[#153c78]">
                        {acc.bank_name.trim()}
                      </span>
                    ) : null}
                    {acc.account_number.trim() && (
                      <>
                        {(acc.bank_logo.trim() || acc.bank_name.trim()) && (
                          <span className="text-sm font-extrabold text-slate-700">
                            :
                          </span>
                        )}
                        <span className="font-mono text-base font-extrabold tracking-wider text-[#153c78]">
                          {acc.account_number.trim()}
                        </span>
                      </>
                    )}
                  </div>
                )}
                {acc.account_holder.trim() && (
                  <p className="mt-1.5 text-xs text-slate-700 sm:text-sm">
                    Atas Nama :{" "}
                    <span className="font-bold text-slate-900">
                      {acc.account_holder.trim()}
                    </span>
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export interface RegistrationConfirmSummary {
  fullName: string;
  birthDateLabel: string;
  trainingLocation: string;
  className: string;
  parentName: string;
  parentPhone: string;
}

export interface RegistrationAlertState {
  variant: "confirm" | "success" | "warning" | "error";
  title: string;
  message: string;
  actionLabel?: string;
  registration?: RegistrationItem;
  confirmSummary?: RegistrationConfirmSummary;
  feeBreakdown?: RegistrationFeeConfig;
  focusTarget?: "birthDate" | "location" | "photo";
}

interface RegistrationAlertDialogProps {
  alert: RegistrationAlertState | null;
  downloading?: boolean;
  submitting?: boolean;
  adminWa?: string;
  paymentInfo?: RegistrationPaymentConfig;
  onClose: () => void;
  onConfirmSubmit?: () => void;
  onDownload?: (reg: RegistrationItem) => void;
  onPrint?: () => void;
}

export function RegistrationAlertDialog({
  alert,
  downloading = false,
  submitting = false,
  adminWa = "6281234567890",
  paymentInfo,
  onClose,
  onConfirmSubmit,
  onDownload,
  onPrint,
}: RegistrationAlertDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!alert) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const dialogEl = dialogRef.current;
    if (dialogEl) {
      const focusable = dialogEl.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length > 0) {
        // Focus the primary action button rather than the top-right close button.
        const primary = dialogEl.querySelector<HTMLElement>(
          "[data-dialog-primary]"
        );
        (primary || focusable[0]).focus();
      } else {
        dialogEl.focus();
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;

      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
      const prev = previousFocusRef.current;
      if (prev && typeof prev.focus === "function" && document.contains(prev)) {
        prev.focus();
      }
    };
  }, [alert, onClose]);

  if (!alert) return null;

  const isConfirm = alert.variant === "confirm";
  const isSuccess = alert.variant === "success";
  const isWarning = alert.variant === "warning";

  const statusMeta = isConfirm
    ? {
        badgeBg: "bg-sky-50 border-sky-200 text-[#153c78]",
        barColor: "bg-[#153c78]",
        badgeLabel: "Konfirmasi Pengiriman",
        icon: <ClipboardCheck className="h-4 w-4 shrink-0" aria-hidden="true" />,
      }
    : isSuccess
    ? {
        badgeBg: "bg-emerald-50 border-emerald-200 text-emerald-800",
        barColor: "bg-[#153c78]",
        badgeLabel: "Pendaftaran Diterima",
        icon: <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />,
      }
    : isWarning
    ? {
        badgeBg: "bg-amber-50 border-amber-200 text-amber-800",
        barColor: "bg-amber-500",
        badgeLabel: "Perlu Diperbaiki",
        icon: <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />,
      }
    : {
        badgeBg: "bg-rose-50 border-rose-200 text-rose-800",
        barColor: "bg-rose-600",
        badgeLabel: "Pengiriman Gagal",
        icon: <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />,
      };

  const reg = alert.registration;
  const confirmSummary = alert.confirmSummary;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role={isSuccess ? "dialog" : "alertdialog"}
        aria-modal="true"
        aria-labelledby="tsg-reg-alert-title"
        aria-describedby="tsg-reg-alert-desc"
        tabIndex={-1}
        className="tsg-dialog-enter max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20 outline-none"
      >
        <div className={`h-1.5 w-full ${statusMeta.barColor}`} />

        <div className="p-6 sm:p-7">
          <div className="flex items-start justify-between gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${statusMeta.badgeBg}`}
            >
              {statusMeta.icon}
              <span>{statusMeta.badgeLabel}</span>
            </span>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pemberitahuan"
              className="inline-flex h-11 w-11 -mr-2 -mt-2 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 active:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#153c78]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <h3
            id="tsg-reg-alert-title"
            className="font-brand mt-4 text-xl font-extrabold text-[#153c78]"
          >
            {alert.title}
          </h3>

          <p
            id="tsg-reg-alert-desc"
            className="mt-2 text-sm leading-relaxed text-slate-600"
          >
            {alert.message}
          </p>

          {isConfirm && confirmSummary && (
            <div className="mt-5 space-y-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <dl className="space-y-2 text-xs sm:text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <dt className="text-slate-600">Nama Peserta</dt>
                    <dd className="font-bold text-slate-900">
                      {confirmSummary.fullName}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <dt className="text-slate-600">Tanggal Lahir</dt>
                    <dd className="font-semibold text-slate-900">
                      {confirmSummary.birthDateLabel}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <dt className="text-slate-600">Lokasi Latihan</dt>
                    <dd className="font-semibold text-slate-900">
                      {confirmSummary.trainingLocation || "-"}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <dt className="text-slate-600">Program Kelas</dt>
                    <dd className="font-semibold text-slate-900">
                      {confirmSummary.className}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <dt className="text-slate-600">Orang Tua / Wali</dt>
                    <dd className="font-semibold text-slate-900">
                      {confirmSummary.parentName} ({confirmSummary.parentPhone})
                    </dd>
                  </div>
                </dl>
              </div>

              {alert.feeBreakdown && (
                <RegistrationFeeBreakdown {...alert.feeBreakdown} />
              )}
            </div>
          )}

          {isSuccess && reg && (
            <>
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <dl className="space-y-2.5 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-2">
                    <dt className="text-xs font-bold uppercase tracking-wide text-slate-600">
                      No. Registrasi
                    </dt>
                    <dd className="font-mono text-sm font-extrabold text-[#153c78]">
                      {reg.reg_no}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <dt className="text-slate-600">Nama Peserta</dt>
                    <dd className="font-bold text-slate-900">{reg.full_name}</dd>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <dt className="text-slate-600">Lokasi Latihan</dt>
                    <dd className="font-semibold text-slate-900">
                      {reg.training_location || "-"}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <dt className="text-slate-600">Program Kelas</dt>
                    <dd className="font-semibold text-slate-900">
                      {reg.desired_class_name || "Konsultasi Pelatih"}
                    </dd>
                  </div>
                </dl>
              </div>

              <RegistrationPaymentInfo
                {...paymentInfo}
                {...(alert.feeBreakdown || {})}
                wrapperClassName="mt-4"
              />
            </>
          )}

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:justify-end">
            {isConfirm ? (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-extrabold text-slate-800 transition-colors hover:bg-slate-100 active:bg-slate-200 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#153c78]"
                >
                  <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Ubah</span>
                </button>
                <button
                  type="button"
                  data-dialog-primary
                  disabled={submitting}
                  onClick={onConfirmSubmit}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#153c78] px-6 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-[#0f2d5c] active:bg-[#0b2247] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#153c78]"
                >
                  <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{submitting ? "Mengirim..." : "Kirim"}</span>
                </button>
              </>
            ) : isSuccess && reg ? (
              <>
                <button
                  type="button"
                  data-dialog-primary
                  disabled={downloading}
                  onClick={() => onDownload?.(reg)}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#153c78] px-4 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-[#0f2d5c] active:bg-[#0b2247] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#153c78]"
                >
                  <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {downloading
                      ? "Menyiapkan PDF..."
                      : "Download Form Pendaftaran (PDF)"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onPrint}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-900 transition-colors hover:bg-amber-300 active:bg-amber-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#153c78]"
                >
                  <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Cetak Formulir</span>
                </button>
                <a
                  href={buildRegistrationProofWaUrl(adminWa, reg)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-emerald-800 active:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Kirim Bukti ke Admin</span>
                </a>
              </>
            ) : (
              <button
                type="button"
                data-dialog-primary
                onClick={onClose}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#153c78] px-5 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-[#0f2d5c] active:bg-[#0b2247] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#153c78] sm:w-auto"
              >
                {alert.actionLabel || "Mengerti"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
