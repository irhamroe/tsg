import { useState, type ReactNode } from "react";
import {
  Award,
  Calendar,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  FileText,
  Globe,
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
    </div>
  );
}
