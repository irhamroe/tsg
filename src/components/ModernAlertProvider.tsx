import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Trash2,
  X,
} from "lucide-react";

export type AlertTone = "success" | "error" | "warning" | "info";

export interface ToastInput {
  type: "ok" | "err" | AlertTone;
  title?: string;
  text: string;
  durationMs?: number;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "warning" | "primary";
}

interface ToastItem {
  id: number;
  tone: AlertTone;
  title: string;
  text: string;
  durationMs: number;
}

interface ConfirmRequest extends ConfirmOptions {
  resolve: (confirmed: boolean) => void;
}

interface AppAlertContextValue {
  setToast: (toast: ToastInput | null) => void;
  showAlert: (
    tone: AlertTone,
    text: string,
    title?: string,
    durationMs?: number
  ) => void;
  confirmDialog: (options: ConfirmOptions) => Promise<boolean>;
}

const AppAlertContext = createContext<AppAlertContextValue | null>(null);

function normalizeTone(t: ToastInput["type"]): AlertTone {
  if (t === "ok") return "success";
  if (t === "err") return "error";
  return t;
}

const TONE_META: Record<
  AlertTone,
  {
    defaultTitle: string;
    barClass: string;
    iconBgClass: string;
    titleClass: string;
    Icon: typeof CheckCircle2;
  }
> = {
  success: {
    defaultTitle: "Berhasil",
    barClass: "bg-emerald-700",
    iconBgClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    titleClass: "text-emerald-900",
    Icon: CheckCircle2,
  },
  error: {
    defaultTitle: "Terjadi Kesalahan",
    barClass: "bg-rose-700",
    iconBgClass: "bg-rose-50 text-rose-800 border-rose-200",
    titleClass: "text-rose-900",
    Icon: AlertCircle,
  },
  warning: {
    defaultTitle: "Perhatian",
    barClass: "bg-amber-600",
    iconBgClass: "bg-amber-50 text-amber-800 border-amber-200",
    titleClass: "text-amber-900",
    Icon: AlertTriangle,
  },
  info: {
    defaultTitle: "Informasi",
    barClass: "bg-blue-700",
    iconBgClass: "bg-blue-50 text-blue-800 border-blue-200",
    titleClass: "text-blue-900",
    Icon: Info,
  },
};

function ToastCard({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: number) => void;
}) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || item.durationMs <= 0) return;
    const timer = window.setTimeout(() => onDismiss(item.id), item.durationMs);
    return () => window.clearTimeout(timer);
  }, [item.id, item.durationMs, paused, onDismiss]);

  const meta = TONE_META[item.tone];
  const Icon = meta.Icon;

  return (
    <div
      role={item.tone === "error" || item.tone === "warning" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="tsg-dialog-enter pointer-events-auto relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10"
    >
      <div className={`h-1 w-full ${meta.barClass}`} />
      <div className="flex items-start gap-3 p-4">
        <span
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${meta.iconBgClass}`}
        >
          <Icon className="h-4.5 w-4.5" aria-hidden="true" />
        </span>

        <div className="min-w-0 flex-1 pt-0.5">
          <p className={`text-xs font-extrabold uppercase tracking-wide ${meta.titleClass}`}>
            {item.title}
          </p>
          <p className="mt-0.5 text-sm font-medium leading-snug text-slate-700">
            {item.text}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onDismiss(item.id)}
          aria-label="Tutup notifikasi"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function InlineAlert({
  variant = "error",
  title,
  message,
  className = "",
}: {
  variant?: AlertTone;
  title?: string;
  message: string;
  className?: string;
}) {
  const meta = TONE_META[variant];
  const Icon = meta.Icon;

  const containerCls: Record<AlertTone, string> = {
    success: "border-emerald-200 bg-emerald-50 text-emerald-900",
    error: "border-rose-200 bg-rose-50 text-rose-900",
    warning: "border-amber-200 bg-amber-50 text-amber-900",
    info: "border-blue-200 bg-blue-50 text-blue-900",
  };

  return (
    <div
      role={variant === "error" || variant === "warning" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm ${containerCls[variant]} ${className}`}
    >
      <Icon className="mt-0.5 h-4.5 w-4.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="text-xs font-extrabold uppercase tracking-wide">{title}</p>}
        <p className="font-semibold leading-snug">{message}</p>
      </div>
    </div>
  );
}

export function AppAlertProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmReq, setConfirmReq] = useState<ConfirmRequest | null>(null);
  const nextIdRef = useRef(1);
  const modalRef = useRef<HTMLDivElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showAlert = useCallback(
    (
      tone: AlertTone,
      text: string,
      title?: string,
      durationMs = 4500
    ) => {
      if (!text.trim()) return;
      const id = nextIdRef.current++;
      const resolvedTitle = title || TONE_META[tone].defaultTitle;
      setToasts((prev) => [
        ...prev.slice(-3),
        { id, tone, title: resolvedTitle, text, durationMs },
      ]);
    },
    []
  );

  const setToast = useCallback(
    (input: ToastInput | null) => {
      if (!input) return;
      showAlert(
        normalizeTone(input.type),
        input.text,
        input.title,
        input.durationMs
      );
    },
    [showAlert]
  );

  const confirmDialog = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setConfirmReq({ ...options, resolve });
    });
  }, []);

  const settleConfirm = useCallback(
    (answer: boolean) => {
      setConfirmReq((current) => {
        if (current) current.resolve(answer);
        return null;
      });
    },
    []
  );

  useEffect(() => {
    if (!confirmReq) return;

    prevFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const modalEl = modalRef.current;
    if (modalEl) {
      const cancelBtn = modalEl.querySelector<HTMLElement>("[data-confirm-cancel]");
      cancelBtn?.focus();
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        settleConfirm(false);
        return;
      }
      if (e.key !== "Tab" || !modalRef.current) return;
      const focusable = modalRef.current.querySelectorAll<HTMLElement>(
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

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      const prev = prevFocusRef.current;
      if (prev && typeof prev.focus === "function" && document.contains(prev)) {
        prev.focus();
      }
    };
  }, [confirmReq, settleConfirm]);

  const confirmVariant = confirmReq?.variant || "danger";
  const confirmMeta =
    confirmVariant === "danger"
      ? {
          barClass: "bg-rose-700",
          badgeClass: "border-rose-200 bg-rose-50 text-rose-800",
          badgeLabel: "Konfirmasi Hapus",
          btnClass:
            "bg-rose-700 text-white hover:bg-rose-800 focus-visible:outline-rose-700",
          Icon: Trash2,
        }
      : confirmVariant === "warning"
      ? {
          barClass: "bg-amber-600",
          badgeClass: "border-amber-200 bg-amber-50 text-amber-900",
          badgeLabel: "Konfirmasi Perubahan",
          btnClass:
            "bg-amber-700 text-white hover:bg-amber-800 focus-visible:outline-amber-700",
          Icon: AlertTriangle,
        }
      : {
          barClass: "bg-[#2e5bff]",
          badgeClass: "border-[#2e5bff]/30 bg-[#eef2ff] text-[#2e5bff]",
          badgeLabel: "Konfirmasi",
          btnClass:
            "bg-[#2e5bff] text-[#fcfcfd] hover:bg-[#1f4ae6] focus-visible:outline-[#2e5bff]",
          Icon: Info,
        };

  const ConfirmIcon = confirmMeta.Icon;

  return (
    <AppAlertContext.Provider value={{ setToast, showAlert, confirmDialog }}>
      {children}

      {/* Floating Modern Toast Stack */}
      <div
        aria-live="polite"
        aria-label="Notifikasi sistem"
        className="no-print pointer-events-none fixed top-4 right-4 z-[70] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      >
        {toasts.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={dismissToast} />
        ))}
      </div>

      {/* Modern Confirmation Alert Modal */}
      {confirmReq && (
        <div
          className="no-print fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) settleConfirm(false);
          }}
        >
          <div
            ref={modalRef}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="tsg-confirm-title"
            aria-describedby="tsg-confirm-desc"
            className="tsg-dialog-enter w-full max-w-md overflow-hidden rounded-lg border border-[#e0e0df] bg-white shadow-xl"
          >
            <div className={`h-1.5 w-full ${confirmMeta.barClass}`} />

            <div className="p-6">
              <div className="flex items-start justify-between gap-3">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${confirmMeta.badgeClass}`}
                >
                  <ConfirmIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{confirmMeta.badgeLabel}</span>
                </span>
                <button
                  type="button"
                  onClick={() => settleConfirm(false)}
                  aria-label="Tutup dialog konfirmasi"
                  className="inline-flex h-10 w-10 -mr-2 -mt-2 items-center justify-center rounded-full text-[#606060] transition-colors hover:bg-[#f7f6f6] hover:text-[#201f20] focus-visible:outline-2 focus-visible:outline-[#2e5bff] cursor-pointer"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <h2
                id="tsg-confirm-title"
                className="mt-4 text-lg font-medium text-[#201f20]"
              >
                {confirmReq.title}
              </h2>
              <p
                id="tsg-confirm-desc"
                className="mt-2 text-sm leading-relaxed text-[#494949]"
              >
                {confirmReq.message}
              </p>

              <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  data-confirm-cancel
                  onClick={() => settleConfirm(false)}
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#e0e0df] bg-[#f7f6f6] px-5 py-2 text-xs font-semibold text-[#201f20] transition-colors hover:bg-[#ececeb] focus-visible:outline-2 focus-visible:outline-[#2e5bff] cursor-pointer"
                >
                  {confirmReq.cancelLabel || "Batal"}
                </button>
                <button
                  type="button"
                  onClick={() => settleConfirm(true)}
                  className={`inline-flex min-h-11 items-center justify-center rounded-full px-5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer ${confirmMeta.btnClass}`}
                >
                  {confirmReq.confirmLabel || "Ya, Lanjutkan"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppAlertContext.Provider>
  );
}

export function useAppAlert(): AppAlertContextValue {
  const ctx = useContext(AppAlertContext);
  if (!ctx) {
    throw new Error("useAppAlert must be used inside AppAlertProvider");
  }
  return ctx;
}
