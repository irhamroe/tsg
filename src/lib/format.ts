export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export function formatMonthIndo(ym: string): string {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [year, m] = ym.split("-");
  const idx = Number(m) - 1;
  return `${MONTH_NAMES[idx] || m} ${year}`;
}

export function formatDateIndo(ymd: string): string {
  if (!ymd) return "-";
  const clean = ymd.slice(0, 10);
  const parts = clean.split("-");
  if (parts.length !== 3) return ymd;
  const [y, m, d] = parts;
  const idx = Number(m) - 1;
  return `${Number(d)} ${MONTH_NAMES[idx] || m} ${y}`;
}

export function formatSwimTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "-";
  const mins = Math.floor(seconds / 60);
  const rem = seconds - mins * 60;
  if (mins > 0) {
    return `${mins}:${rem.toFixed(2).padStart(5, "0")}`;
  }
  return `${rem.toFixed(2)} dtk`;
}

export function normalizeWaPhone(phone: string): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("62")) return digits;
  return `62${digits}`;
}

export function todayYmd(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

export function currentYm(): string {
  return todayYmd().slice(0, 7);
}
