import { useEffect, useState, type ReactNode } from "react";
import {
  Award,
  BookOpen,
  Calendar,
  CalendarCheck,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Coins,
  CreditCard,
  Database,
  FileText,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Newspaper,
  Settings,
  ShieldCheck,
  Trophy,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  Waves,
  X,
} from "lucide-react";
import type { User } from "../types";
import { BrandLogo } from "./BrandLogo";

export type NavPage =
  | "dashboard"
  | "cms"
  | "news"
  | "registrations-settings"
  | "registrations-list"
  | "schedules"
  | "student-attendance"
  | "coach-attendance"
  | "spp"
  | "coach-honor"
  | "reports"
  | "competitions"
  | "students"
  | "coaches"
  | "coach-profile"
  | "users"
  | "classes"
  | "parent-portal";

interface LayoutProps {
  user: User;
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  onLogout: () => void;
  children: ReactNode;
}

export function Layout({
  user,
  activePage,
  onNavigate,
  onLogout,
  children,
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  interface NavLeafItem {
    id: NavPage;
    label: string;
    icon: typeof LayoutDashboard;
    roles: Array<User["role"]>;
  }

  type NavEntry =
    | {
        kind: "item";
        id: NavPage;
        label: string;
        icon: typeof LayoutDashboard;
        iconColor: string;
        roles: Array<User["role"]>;
      }
    | {
        kind: "group";
        key: string;
        label: string;
        icon: typeof LayoutDashboard;
        iconColor: string;
        items: NavLeafItem[];
      };

  const navEntries: NavEntry[] = [
    {
      kind: "item",
      id: "parent-portal",
      label: "Portal Atlet & Ortu",
      icon: LayoutDashboard,
      iconColor: "text-blue-700",
      roles: ["parent"],
    },
    {
      kind: "item",
      id: "dashboard",
      label: "Dashboard",
      icon: LayoutDashboard,
      iconColor: "text-blue-700",
      roles: ["admin"],
    },
    {
      kind: "item",
      id: "coach-profile",
      label: "Profil Saya",
      icon: UserCog,
      iconColor: "text-indigo-700",
      roles: ["coach"],
    },
    {
      kind: "group",
      key: "website",
      label: "Website",
      icon: Globe,
      iconColor: "text-sky-700",
      items: [
        {
          id: "cms",
          label: "Kelola Website",
          icon: Globe,
          roles: ["admin"],
        },
        {
          id: "news",
          label: "Berita & Artikel",
          icon: Newspaper,
          roles: ["admin"],
        },
      ],
    },
    {
      kind: "group",
      key: "pendaftaran",
      label: "Pendaftaran Atlet",
      icon: ClipboardList,
      iconColor: "text-amber-700",
      items: [
        {
          id: "registrations-settings",
          label: "Kelola Pendaftaran",
          icon: Settings,
          roles: ["admin"],
        },
        {
          id: "registrations-list",
          label: "Pendaftar",
          icon: ClipboardList,
          roles: ["admin"],
        },
      ],
    },
    {
      kind: "group",
      key: "absensi",
      label: "Absensi",
      icon: ClipboardCheck,
      iconColor: "text-emerald-700",
      items: [
        {
          id: "student-attendance",
          label: "Absensi Atlet",
          icon: CalendarCheck,
          roles: ["admin", "coach"],
        },
        {
          id: "coach-attendance",
          label: "Absensi Pelatih",
          icon: UserCheck,
          roles: ["admin", "coach"],
        },
      ],
    },
    {
      kind: "group",
      key: "akademik",
      label: "Akademik",
      icon: BookOpen,
      iconColor: "text-indigo-700",
      items: [
        {
          id: "reports",
          label: "Rapor Atlet",
          icon: FileText,
          roles: ["admin", "coach"],
        },
        {
          id: "competitions",
          label: "Kejuaraan",
          icon: Trophy,
          roles: ["admin", "coach"],
        },
      ],
    },
    {
      kind: "group",
      key: "keuangan",
      label: "Keuangan",
      icon: Wallet,
      iconColor: "text-orange-700",
      items: [
        {
          id: "spp",
          label: "Pembayaran SPP",
          icon: CreditCard,
          roles: ["admin"],
        },
        {
          id: "coach-honor",
          label: "Honor Pelatih",
          icon: Coins,
          roles: ["admin"],
        },
      ],
    },
    {
      kind: "group",
      key: "master-data",
      label: "Master Data",
      icon: Database,
      iconColor: "text-violet-700",
      items: [
        {
          id: "students",
          label: "Data Atlet",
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
          id: "schedules",
          label: "Jadwal Latihan",
          icon: Calendar,
          roles: ["admin", "coach"],
        },
        {
          id: "classes",
          label: "Kelas dan Tarif",
          icon: Waves,
          roles: ["admin"],
        },
        {
          id: "users",
          label: "Manajemen Pengguna",
          icon: ShieldCheck,
          roles: ["admin"],
        },
      ],
    },
  ];

  const visibleNav = navEntries
    .map((entry) => {
      if (entry.kind === "item") {
        return entry.roles.includes(user.role) ? entry : null;
      }
      const allowedItems = entry.items.filter((sub) =>
        sub.roles.includes(user.role)
      );
      return allowedItems.length > 0 ? { ...entry, items: allowedItems } : null;
    })
    .filter((x): x is NavEntry => x !== null);

  const activeGroup = visibleNav.find(
    (e): e is Extract<NavEntry, { kind: "group" }> =>
      e.kind === "group" && e.items.some((sub) => sub.id === activePage)
  );
  const activeGroupKey = activeGroup?.key ?? null;

  const [openGroupKey, setOpenGroupKey] = useState<string | null>(
    () => activeGroupKey
  );

  useEffect(() => {
    setOpenGroupKey(activeGroupKey);
  }, [activeGroupKey]);

  const toggleGroup = (key: string) => {
    setOpenGroupKey((prev) => (prev === key ? null : key));
  };

  const roleLabel =
    user.role === "admin"
      ? "Admin"
      : user.role === "coach"
      ? "Pelatih"
      : "Atlet / Ortu";

  const handleSelect = (page: NavPage) => {
    onNavigate(page);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-slate-200 bg-white text-slate-800">
      {/* Brand */}
      <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
        <BrandLogo size="md" />
        <div className="min-w-0">
          <p className="font-brand truncate text-xs font-extrabold uppercase text-[#153c78]">
            TIRTA SANI GEMILANG
          </p>
          <p className="font-brand-sub text-[9px] font-bold uppercase text-blue-700">
            SWIMMING CLUB
          </p>
        </div>
      </div>

      {/* Nav Links */}
      <nav aria-label="Menu Admin" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleNav.map((entry) => {
          if (entry.kind === "item") {
            const Icon = entry.icon;
            const active = activePage === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => handleSelect(entry.id)}
                className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  active
                    ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200"
                    : "text-slate-700 hover:bg-slate-100/80 hover:text-slate-900"
                }`}
              >
                <Icon
                  className={`h-4.5 w-4.5 shrink-0 ${
                    active ? "text-blue-700" : entry.iconColor
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{entry.label}</span>
              </button>
            );
          }

          const GroupIcon = entry.icon;
          const hasActiveChild = entry.items.some((sub) => sub.id === activePage);
          const isOpen = openGroupKey === entry.key;
          const submenuId = `tsg-submenu-${entry.key}`;

          return (
            <div key={entry.key} className="space-y-1">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={submenuId}
                onClick={() => toggleGroup(entry.key)}
                className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  hasActiveChild
                    ? "bg-slate-100 text-blue-700"
                    : "text-slate-700 hover:bg-slate-100/80 hover:text-slate-900"
                }`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <GroupIcon
                    className={`h-4.5 w-4.5 shrink-0 ${
                      hasActiveChild ? "text-blue-700" : entry.iconColor
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{entry.label}</span>
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150 motion-reduce:transition-none ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {isOpen && (
                <ul
                  id={submenuId}
                  className="ml-4 space-y-1 border-l border-slate-200 pl-2.5"
                >
                  {entry.items.map((sub) => {
                    const SubIcon = sub.icon;
                    const active = activePage === sub.id;
                    return (
                      <li key={sub.id}>
                        <button
                          type="button"
                          onClick={() => handleSelect(sub.id)}
                          className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 ${
                            active
                              ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200"
                              : "text-slate-700 hover:bg-slate-100/80 hover:text-slate-900"
                          }`}
                        >
                          <SubIcon
                            className={`h-4 w-4 shrink-0 ${
                              active ? "text-blue-700" : entry.iconColor
                            }`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{sub.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      {/* Login Status + Logout */}
      <div className="border-t border-slate-100 p-3.5">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
          <div className="min-w-0">
            <span className="inline-block rounded-md bg-blue-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-blue-800">
              {roleLabel}
            </span>
            <p className="mt-1 truncate text-xs font-semibold text-slate-700">
              @{user.username}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Keluar Aplikasi"
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Keluar</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="tsg-portal-ui min-h-screen bg-[#f4f7fb] text-slate-900 lg:flex">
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
            <p className="text-[11px] font-medium text-slate-600">
              {roleLabel} • @{user.username}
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
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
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
