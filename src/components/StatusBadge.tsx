import type { AttendanceStatus, SppStatus } from "../types";

export function AttendanceBadge({ status }: { status: AttendanceStatus | null }) {
  if (!status) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
        Belum Absen
      </span>
    );
  }
  const map: Record<AttendanceStatus, { label: string; cls: string }> = {
    hadir: { label: "Hadir", cls: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20" },
    izin: { label: "Izin", cls: "bg-sky-50 text-sky-700 ring-1 ring-sky-600/20" },
    sakit: { label: "Sakit", cls: "bg-amber-50 text-amber-700 ring-1 ring-amber-600/20" },
    alpha: { label: "Alpha", cls: "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20" },
  };
  const cfg = map[status];
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function SppBadge({ status }: { status: SppStatus }) {
  const map: Record<SppStatus, { label: string; cls: string }> = {
    lunas: { label: "Lunas", cls: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20" },
    sebagian: { label: "Sebagian", cls: "bg-amber-50 text-amber-700 ring-1 ring-amber-600/20" },
    belum_lunas: { label: "Belum Lunas", cls: "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20" },
  };
  const cfg = map[status];
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}
