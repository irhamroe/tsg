import { useState, type FormEvent, type ReactNode } from "react";
import {
  Award,
  Calendar,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  FileText,
  Globe,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Newspaper,
  Trophy,
  UserCheck,
  Users,
  Waves,
  X,
} from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import type { User } from "../types";
import { BrandLogo } from "./BrandLogo";

export type NavPage =
  | "dashboard"
  | "cms"
  | "news"
  | "registrations"
  | "schedules"
  | "student-attendance"
  | "coach-attendance"
  | "spp"
  | "reports"
  | "competitions"
  | "students"
  | "coaches"
  | "classes"
  | "parent-portal";

interface LayoutProps {
  user: User;
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  onViewWebsite: () => void;
  onLogout: () => void;
  children: ReactNode;
}

export function Layout({
  user,
  activePage,
  onNavigate,
  onViewWebsite,
  onLogout,
  children,
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    if (newPw.length < 6) {
      setPwMsg({ type: "err", text: "Password baru minimal 6 karakter." });
      return;
    }
    if (newPw !== confirmPw) {
      setPwMsg({ type: "err", text: "Konfirmasi password baru tidak cocok." });
      return;
    }
    setPwSaving(true);
    try {
      await apiFetch("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          current_password: curPw,
          new_password: newPw,
        }),
      });
      setPwMsg({ type: "ok", text: "Password berhasil diperbarui!" });
      setCurPw("");
      setNewPw("");
      setConfirmPw("");
    } catch (err) {
      setPwMsg({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal mengganti password.",
      });
    } finally {
      setPwSaving(false);
    }
  }

  const navItems: Array<{
    id: NavPage;
    label: string;
    icon: typeof LayoutDashboard;
    roles: Array<User["role"]>;
  }> = [
    {
      id: "parent-portal",
      label: "Portal Orang Tua",
      icon: LayoutDashboard,
      roles: ["parent"],
    },
    {
      id: "dashboard",
      label: "Dashboard",
      icon: LayoutDashboard,
      roles: ["admin", "coach"],
    },
    {
      id: "cms",
      label: "Kelola Website (CMS)",
      icon: Globe,
      roles: ["admin"],
    },
    {
      id: "news",
      label: "Berita & Artikel",
      icon: Newspaper,
      roles: ["admin"],
    },
    {
      id: "registrations",
      label: "Pendaftaran Online",
      icon: ClipboardList,
      roles: ["admin"],
    },
    {
      id: "schedules",
      label: "Jadwal Latihan",
      icon: Calendar,
      roles: ["admin", "coach"],
    },
    {
      id: "student-attendance",
      label: "Absensi Siswa",
      icon: CalendarCheck,
      roles: ["admin", "coach"],
    },
    {
      id: "coach-attendance",
      label: "Absensi Pelatih",
      icon: UserCheck,
      roles: ["admin", "coach"],
    },
    {
      id: "spp",
      label: "Pembayaran SPP",
      icon: CreditCard,
      roles: ["admin"],
    },
    {
      id: "reports",
      label: "Rapor Digital",
      icon: FileText,
      roles: ["admin", "coach"],
    },
    {
      id: "competitions",
      label: "Kejuaraan & Grafik",
      icon: Trophy,
      roles: ["admin", "coach"],
    },
    {
      id: "students",
      label: "Data Siswa & Cuti",
      icon: Users,
      roles: ["admin", "coach"],
    },
    {
      id: "coaches",
      label: "Data Pelatih",
      icon: Award,
      roles: ["admin"],
    },
    {
      id: "classes",
      label: "Kelas & Tarif",
      icon: Waves,
      roles: ["admin"],
    },
  ];

  const visibleNav = navItems.filter((item) => item.roles.includes(user.role));

  const roleLabel =
    user.role === "admin"
      ? "Admin"
      : user.role === "coach"
      ? "Pelatih"
      : "Orang Tua";

  const handleSelect = (page: NavPage) => {
    onNavigate(page);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      {/* Brand */}
      <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-5">
        <BrandLogo size="md" onDark />
        <div className="min-w-0">
          <p className="font-brand truncate text-xs font-extrabold uppercase text-white">
            TIRTA SANI GEMILANG
          </p>
          <p className="font-brand-sub text-[9px] font-semibold uppercase text-cyan-300">
            SWIMMING CLUB
          </p>
        </div>
      </div>

      {/* Nav Links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition cursor-pointer ${
                active
                  ? "bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-400/30"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Icon className="h-4.5 w-4.5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* User Info & Actions */}
      <div className="border-t border-slate-800 p-4 space-y-2">
        <div className="rounded-xl bg-slate-800/70 px-3.5 py-2.5">
          <p className="truncate text-sm font-bold text-white">{user.name}</p>
          <div className="mt-0.5 flex items-center gap-2">
            <span className="inline-block rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
              {roleLabel}
            </span>
            <span className="truncate text-xs text-slate-400">
              @{user.username}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setPwMsg(null);
            setPwOpen(true);
            setMobileOpen(false);
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white transition cursor-pointer"
        >
          <KeyRound className="h-4 w-4" />
          Ganti Password
        </button>

        <button
          type="button"
          onClick={onViewWebsite}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 transition cursor-pointer"
        >
          <Globe className="h-4 w-4" />
          Lihat Website Publik
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-rose-500/15 hover:border-rose-500/40 hover:text-rose-300 transition cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Keluar Aplikasi
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-sm lg:hidden">
        <div className="flex items-center gap-2.5">
          <BrandLogo size="sm" />
          <div>
            <p className="font-brand text-xs font-extrabold uppercase text-[#153c78]">
              TIRTA SANI GEMILANG
            </p>
            <p className="text-[11px] text-slate-500">
              {roleLabel} • {user.name}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 cursor-pointer"
          aria-label="Buka Menu"
        >
          <Menu className="h-5 w-5" />
        </button>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              aria-label="Tutup Menu"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      <main className="flex-1 lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>

      {/* Modal Ganti Password */}
      {pwOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Ganti Password Akun
              </h3>
              <button
                type="button"
                onClick={() => setPwOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleChangePassword} className="mt-4 space-y-3.5">
              {pwMsg && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                    pwMsg.type === "ok"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-200 bg-rose-50 text-rose-700"
                  }`}
                >
                  {pwMsg.text}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Password Lama
                </label>
                <input
                  type="password"
                  required
                  value={curPw}
                  onChange={(e) => setCurPw(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Password Baru (min. 6 karakter)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Ulangi Password Baru
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={pwSaving}
                  className="rounded-xl bg-cyan-600 px-4 py-2 text-sm font-bold text-white hover:bg-cyan-700 disabled:opacity-60 cursor-pointer"
                >
                  {pwSaving ? "Menyimpan..." : "Simpan Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
