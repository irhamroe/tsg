import { useEffect, useRef } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  Printer,
  X,
} from "lucide-react";
import type { RegistrationItem } from "../types";

export interface RegistrationAlertState {
  variant: "success" | "warning" | "error";
  title: string;
  message: string;
  actionLabel?: string;
  registration?: RegistrationItem;
  focusTarget?: "birthDate" | "location" | "photo";
}

interface RegistrationAlertDialogProps {
  alert: RegistrationAlertState | null;
  downloading?: boolean;
  onClose: () => void;
  onDownload?: (reg: RegistrationItem) => void;
  onPrint?: () => void;
}

export function RegistrationAlertDialog({
  alert,
  downloading = false,
  onClose,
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

  const isSuccess = alert.variant === "success";
  const isWarning = alert.variant === "warning";

  const statusMeta = isSuccess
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
        className="tsg-dialog-enter w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20 outline-none"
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

          {isSuccess && reg && (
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
          )}

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:justify-end">
            {isSuccess && reg ? (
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
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-900 transition-colors hover:bg-slate-100 active:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#153c78]"
                >
                  Tutup & Lihat Bukti
                </button>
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
