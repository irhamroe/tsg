import { useEffect, useState } from "react";
import {
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Droplets,
  Instagram,
  LineChart,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Newspaper,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { RegistrationFormSection } from "../components/RegistrationFormSection";
import { apiFetch } from "../lib/api";
import {
  formatDateIndo,
  formatRupiah,
  formatSwimTime,
  normalizeWaPhone,
} from "../lib/format";
import type { NewsItem, PublicSiteData } from "../types";

interface CompanyProfilePageProps {
  initialSection?: "beranda" | "pendaftaran";
}

export function CompanyProfilePage({
  initialSection = "beranda",
}: CompanyProfilePageProps) {
  const [data, setData] = useState<PublicSiteData | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [activeTab, setActiveTab] = useState<"beranda" | "pendaftaran">(
    initialSection
  );
  const [schedTab, setSchedTab] = useState<"all" | "pemula" | "prestasi">("all");
  const [activeNews, setActiveNews] = useState<NewsItem | null>(null);

  const refreshSite = () => {
    apiFetch<PublicSiteData>("/api/public/site")
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    refreshSite();
  }, []);

  useEffect(() => {
    const onPop = () => {
      const isReg =
        window.location.pathname.replace(/\/+$/, "").toLowerCase() ===
        "/pendaftaran";
      setActiveTab(isReg ? "pendaftaran" : "beranda");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function openRegistrationPage() {
    setActiveTab("pendaftaran");
    setMobileMenu(false);
    if (window.location.pathname !== "/pendaftaran") {
      window.history.pushState({}, "", "/pendaftaran");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openBerandaSection(anchorId?: string) {
    setActiveTab("beranda");
    setMobileMenu(false);
    if (window.location.pathname !== "/") {
      window.history.pushState({}, "", "/");
    }
    if (anchorId) {
      setTimeout(() => {
        const el = document.getElementById(anchorId);
        if (el) el.scrollIntoView({ behavior: "smooth" });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  if (loading || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-sky-50 text-[#153c78]">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-[#0097b2] border-t-transparent" />
          <p className="font-brand mt-3 text-xs font-bold uppercase">
            Memuat TIRTA SANI GEMILANG...
          </p>
        </div>
      </div>
    );
  }

  const s = data.settings;
  const brandName = (s.club_name || "TIRTA SANI GEMILANG").replace(
    /^club\s+renang\s+/i,
    ""
  );
  const missions = (s.mission || "")
    .split("|")
    .map((m) => m.trim())
    .filter(Boolean);
  const waPhone = normalizeWaPhone(s.whatsapp_number || "6281234567890");
  const waLink = `https://wa.me/${waPhone}?text=${encodeURIComponent(
    "Halo Admin Tirta Sani Gemilang, saya ingin bertanya tentang program & pendaftaran latihan renang."
  )}`;

  const filteredSchedules = data.schedules.filter((sc) => {
    if (schedTab === "all") return true;
    return sc.class_category === schedTab;
  });

  const programColors = [
    {
      badge: "bg-sky-100 text-sky-800",
      border: "border-sky-200 hover:border-sky-400",
      accent: "from-sky-500 to-cyan-500",
    },
    {
      badge: "bg-teal-100 text-teal-800",
      border: "border-teal-200 hover:border-teal-400",
      accent: "from-teal-500 to-emerald-500",
    },
    {
      badge: "bg-blue-100 text-blue-900",
      border: "border-blue-200 hover:border-blue-500",
      accent: "from-[#153c78] to-blue-600",
    },
    {
      badge: "bg-amber-100 text-amber-800",
      border: "border-amber-200 hover:border-amber-400",
      accent: "from-amber-500 to-orange-500",
    },
  ];

  const isRegistrationOpen = s.registration_open !== "0";
  const showAnnouncement = s.announcement_banner_enabled !== "0";
  const activeAnnouncementText = isRegistrationOpen
    ? s.announcement_banner
    : s.announcement_banner_closed ||
      "Pendaftaran Siswa Baru Saat Ini Belum Dibuka.";

  return (
    <div className="min-h-screen bg-white text-slate-800">
      {/* Top Announcement Ribbon */}
      {showAnnouncement && activeAnnouncementText && (
        <button
          type="button"
          onClick={openRegistrationPage}
          className={`block w-full px-4 py-2 text-center text-xs font-semibold transition cursor-pointer ${
            isRegistrationOpen
              ? "bg-[#153c78] text-sky-100 hover:bg-[#113163]"
              : "bg-slate-800 text-amber-200 hover:bg-slate-900"
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            {activeAnnouncementText}
          </span>
        </button>
      )}

      {/* Clean White Sticky Navbar (Studio Renang inspired) */}
      <header className="sticky top-0 z-40 border-b border-sky-100 bg-white/95 shadow-xs backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => openBerandaSection()}
            className="flex items-center gap-3 text-left cursor-pointer"
          >
            <BrandLogo size="md" />
            <div>
              <p className="font-brand text-sm font-extrabold uppercase text-[#153c78] sm:text-base leading-tight">
                {brandName}
              </p>
              <p className="font-brand-sub hidden text-[9px] font-bold uppercase text-slate-500 sm:block">
                SWIMMING CLUB
              </p>
            </div>
          </button>

          <nav className="hidden items-center gap-6 text-sm font-bold text-slate-600 lg:flex">
            <button
              type="button"
              onClick={() => openBerandaSection("keunggulan")}
              className="hover:text-[#0097b2] transition cursor-pointer"
            >
              Keunggulan
            </button>
            <button
              type="button"
              onClick={() => openBerandaSection("program")}
              className="hover:text-[#0097b2] transition cursor-pointer"
            >
              Program
            </button>
            <button
              type="button"
              onClick={() => openBerandaSection("jadwal")}
              className="hover:text-[#0097b2] transition cursor-pointer"
            >
              Jadwal
            </button>
            <button
              type="button"
              onClick={() => openBerandaSection("pelatih")}
              className="hover:text-[#0097b2] transition cursor-pointer"
            >
              Pelatih
            </button>
            <button
              type="button"
              onClick={() => openBerandaSection("berita")}
              className="hover:text-[#0097b2] transition cursor-pointer"
            >
              Berita
            </button>
            <button
              type="button"
              onClick={openRegistrationPage}
              className={`transition cursor-pointer ${
                activeTab === "pendaftaran"
                  ? "text-[#0097b2] underline decoration-2 underline-offset-4"
                  : "hover:text-[#0097b2]"
              }`}
            >
              Pendaftaran
            </button>
            <button
              type="button"
              onClick={() => openBerandaSection("kontak")}
              className="hover:text-[#0097b2] transition cursor-pointer"
            >
              Kontak
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openRegistrationPage}
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-900 shadow-xs hover:bg-amber-300 transition cursor-pointer"
            >
              Daftar Sekarang
            </button>
            <button
              type="button"
              onClick={() => setMobileMenu((v) => !v)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 lg:hidden cursor-pointer"
              aria-label="Menu"
            >
              {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenu && (
          <div className="border-t border-slate-100 bg-white px-4 py-3 space-y-1 lg:hidden">
            {[
              ["keunggulan", "Keunggulan"],
              ["program", "Program Renang"],
              ["jadwal", "Jadwal Latihan"],
              ["pelatih", "Tim Pelatih"],
              ["berita", "Berita Terbaru"],
              ["pendaftaran", "Pendaftaran"],
              ["kontak", "Kontak & Lokasi"],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() =>
                  id === "pendaftaran"
                    ? openRegistrationPage()
                    : openBerandaSection(id)
                }
                className="block w-full text-left rounded-xl px-3 py-2 text-sm font-bold text-slate-700 hover:bg-sky-50 hover:text-[#153c78] cursor-pointer"
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </header>

      {activeTab === "pendaftaran" ? (
        <div>
          <div className="bg-sky-50/70 border-b border-sky-100">
            <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
              <button
                type="button"
                onClick={() => openBerandaSection()}
                className="text-xs font-extrabold text-[#153c78] hover:text-[#0097b2] cursor-pointer"
              >
                ← Kembali ke Beranda
              </button>
              <span className="text-xs font-semibold text-slate-500">
                Menu Pendaftaran Siswa Baru
              </span>
            </div>
          </div>
          <RegistrationFormSection
            settings={s}
            classes={data.classes}
            locations={data.registration_locations || []}
            onSubmitted={refreshSite}
          />
        </div>
      ) : (
        <>

      {/* Bright Aquatic Hero Section with Wave Divider */}
      <section
        id="beranda"
        className="relative overflow-hidden bg-gradient-to-br from-[#0e3a75] via-[#0b6b99] to-[#00a8c6] text-white"
      >
        {/* Background Photo Overlay */}
        <div
          className="absolute inset-0 bg-cover bg-center opacity-20 mix-blend-luminosity"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1530549387789-4c1017266635?auto=format&fit=crop&w=1600&q=80')",
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 pb-24 pt-16 sm:px-6 lg:px-8 lg:pb-32 lg:pt-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300 backdrop-blur-xs">
                #SkillForLife • {s.tagline || "Club Renang Tirta Sani Gemilang"}
              </span>
              <h1 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
                {s.hero_title}
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-sky-50/90 sm:text-lg">
                {s.hero_subtitle}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href="#program"
                  className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-7 py-3.5 text-sm font-extrabold text-slate-900 shadow-lg shadow-amber-500/30 hover:bg-amber-300 transition"
                >
                  Lihat Program Kelas
                  <ArrowRight className="h-4 w-4" />
                </a>
                <button
                  type="button"
                  onClick={openRegistrationPage}
                  className="inline-flex items-center gap-2 rounded-full border-2 border-white/40 bg-white/10 px-6 py-3 text-sm font-bold text-white backdrop-blur-xs hover:bg-white/20 transition cursor-pointer"
                >
                  Formulir Pendaftaran
                </button>
              </div>

              {/* Compact Trust Stats */}
              <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  { val: `${data.stats.total_students}+`, label: "Siswa Aktif" },
                  { val: `${data.stats.total_coaches}`, label: "Pelatih Ahli" },
                  { val: `${data.stats.total_classes}`, label: "Program Kelas" },
                  { val: `${data.stats.total_achievements}+`, label: "Prestasi Atlet" },
                ].map((st) => (
                  <div
                    key={st.label}
                    className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur-xs border border-white/15"
                  >
                    <p className="text-2xl font-extrabold text-white">{st.val}</p>
                    <p className="text-[11px] font-medium text-sky-100">{st.label}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Visual Card */}
            <div className="hidden lg:col-span-5 lg:block">
              <div className="relative rounded-3xl bg-white/10 p-3 backdrop-blur-sm border border-white/20 shadow-2xl">
                <img
                  src="https://images.unsplash.com/photo-1576610616656-d3aa5d1f4534?auto=format&fit=crop&w=900&q=80"
                  alt="Latihan Renang Tirta Sani Gemilang"
                  className="aspect-[4/3] w-full rounded-2xl object-cover"
                />
                <div className="mt-3 flex items-center justify-between rounded-2xl bg-white px-4 py-3 text-slate-800 shadow-md">
                  <div className="flex items-center gap-3">
                    <BrandLogo size="sm" />
                    <div>
                      <p className="font-brand text-xs font-extrabold text-[#153c78]">
                        TIRTA SANI GEMILANG
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Kelas Pemula • Kelas Prestasi
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={openRegistrationPage}
                    className="rounded-full bg-sky-100 px-3 py-1.5 text-xs font-bold text-[#153c78] hover:bg-sky-200 cursor-pointer"
                  >
                    Daftar →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Smooth Wave SVG Divider */}
        <svg
          viewBox="0 0 1440 90"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="absolute bottom-0 left-0 w-full h-12 sm:h-16"
          preserveAspectRatio="none"
        >
          <path
            d="M0 40C240 95 480 0 720 45C960 90 1200 10 1440 50V90H0V40Z"
            fill="#ffffff"
          />
        </svg>
      </section>

      {/* Keunggulan / Why Choose Us (Studio Renang style 4-pillar feature grid) */}
      <section
        id="keunggulan"
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
      >
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-block rounded-full bg-sky-100 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#0097b2]">
            Kenapa Memilih Kami
          </span>
          <h2 className="mt-3 text-2xl font-extrabold text-[#153c78] sm:text-4xl">
            Pembinaan Renang Aman, Terarah & Modern
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            {s.about_description}
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Droplets,
              color: "bg-sky-100 text-sky-700",
              title: "Kolam Bersih & Standar",
              desc: s.pool_location || "Kolam 25m & 50m dengan kualitas air terjaga untuk kenyamanan belajar.",
            },
            {
              icon: ShieldCheck,
              color: "bg-teal-100 text-teal-700",
              title: "Pelatih Berpengalaman",
              desc: "Didampingi pelatih sabar, komunikatif, dan berpengalaman melatih anak pemula hingga atlet.",
            },
            {
              icon: Award,
              color: "bg-amber-100 text-amber-700",
              title: "Kurikulum & Rapor Digital",
              desc: "Evaluasi berkala akhir periode dengan rapor kenaikan level & rekomendasi kelas prestasi.",
            },
            {
              icon: LineChart,
              color: "bg-blue-100 text-[#153c78]",
              title: "Grafik Performa & Portal",
              desc: "Orang tua dapat memantau jadwal, kehadiran, tagihan SPP, dan grafik waktu atlet secara langsung.",
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-3xl border border-slate-100 bg-white p-6 shadow-sm hover:shadow-md hover:border-sky-200 transition"
              >
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl ${feat.color}`}
                >
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-base font-extrabold text-[#153c78]">
                  {feat.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {feat.desc}
                </p>
              </div>
            );
          })}
        </div>

        {/* Visi & Misi Strip */}
        <div className="mt-12 grid grid-cols-1 gap-6 rounded-3xl bg-sky-50/80 p-6 sm:p-8 lg:grid-cols-12 border border-sky-100">
          <div className="lg:col-span-5">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#0097b2]">
              Visi Club
            </p>
            <h3 className="mt-2 text-lg font-extrabold text-[#153c78]">
              {s.about_title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {s.vision}
            </p>
          </div>
          <div className="lg:col-span-7">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#0097b2]">
              Misi & Komitmen Kami
            </p>
            <ul className="mt-3 space-y-2.5">
              {missions.map((m, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2.5 text-sm text-slate-700"
                >
                  <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#0097b2]" />
                  <span>{m}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Program Kelas Berjenjang (Studio Renang tiered program style) */}
      <section id="program" className="bg-gradient-to-b from-sky-50/70 to-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-block rounded-full bg-amber-100 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-800">
              Program Pembelajaran
            </span>
            <h2 className="mt-3 text-2xl font-extrabold text-[#153c78] sm:text-4xl">
              Pilih Jenjang Kelas Sesuai Kebutuhan Anak
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Mulai dari pengenalan air bagi pemula (3x per minggu) hingga
              pembinaan atlet kejuaraan tingkat daerah & nasional.
            </p>
          </div>

          <div className="mx-auto mt-12 grid max-w-4xl grid-cols-1 gap-6 md:grid-cols-2">
            {data.classes.map((cls, idx) => {
              const theme = programColors[idx % programColors.length];
              return (
                <div
                  key={cls.id}
                  className={`flex flex-col justify-between overflow-hidden rounded-3xl border bg-white shadow-sm transition hover:shadow-lg ${theme.border}`}
                >
                  <div>
                    <div className={`h-2 w-full bg-gradient-to-r ${theme.accent}`} />
                    <div className="p-6">
                      <span
                        className={`inline-block rounded-full px-3 py-1 text-[11px] font-extrabold uppercase ${theme.badge}`}
                      >
                        {cls.sessions_per_week}x Pertemuan / Minggu
                      </span>
                      <h3 className="mt-3 text-xl font-extrabold text-[#153c78]">
                        Kelas {cls.name}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">
                        {cls.description}
                      </p>
                    </div>
                  </div>
                  <div className="border-t border-slate-100 bg-slate-50/70 p-6">
                    <p className="text-2xl font-extrabold text-[#153c78]">
                      {formatRupiah(cls.monthly_fee)}
                      <span className="text-xs font-semibold text-slate-500">
                        {" "}
                        /bulan
                      </span>
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Kebijakan charge cuti: {formatRupiah(cls.leave_fee)}/bln
                    </p>
                    <a
                      href={waLink}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#153c78] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#0097b2] transition"
                    >
                      Daftar Kelas {cls.name}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Jadwal Latihan & Tim Pelatih */}
      <section id="jadwal" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="inline-block rounded-full bg-sky-100 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#0097b2]">
              Jadwal Latihan
            </span>
            <h2 className="mt-2 text-2xl font-extrabold text-[#153c78] sm:text-3xl">
              Jadwal Terpisah Kelas Pemula & Prestasi
            </h2>
          </div>
          <div className="inline-flex rounded-full border border-sky-200 bg-sky-50/70 p-1">
            {[
              ["all", "Semua Kelas"],
              ["pemula", "Kelas Pemula"],
              ["prestasi", "Kelas Prestasi"],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() =>
                  setSchedTab(val as "all" | "pemula" | "prestasi")
                }
                className={`rounded-full px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                  schedTab === val
                    ? "bg-[#153c78] text-white shadow-xs"
                    : "text-slate-600 hover:text-[#153c78]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredSchedules.map((sc) => (
            <div
              key={sc.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-sky-300 transition"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-xs font-extrabold text-[#0097b2]">
                  <Calendar className="h-3.5 w-3.5" />
                  {sc.day_of_week}
                </span>
                <span className="rounded-full bg-[#153c78]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#153c78]">
                  {sc.class_name}
                </span>
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-base font-extrabold text-slate-900">
                <Clock className="h-4 w-4 text-[#0097b2]" />
                {sc.start_time} - {sc.end_time} WIB
              </p>
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-600">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {sc.location}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Pelatih: <strong>{sc.coach_name || "Tim Pelatih TSG"}</strong>
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Tim Pelatih */}
      <section id="pelatih" className="bg-sky-50/60 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-block rounded-full bg-white px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#0097b2] shadow-xs">
              Tim Kepelatihan
            </span>
            <h2 className="mt-3 text-2xl font-extrabold text-[#153c78] sm:text-3xl">
              Pelatih Profesional & Bersertifikat
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {data.coaches.map((c) => (
              <div
                key={c.id}
                className="flex items-start gap-4 rounded-3xl border border-sky-100 bg-white p-6 shadow-xs"
              >
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#153c78] to-[#00a8c6] text-xl font-extrabold text-white shadow-sm">
                  {c.name.slice(0, 1)}
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#153c78]">
                    {c.name}
                  </h3>
                  <p className="mt-0.5 text-xs font-bold text-[#0097b2]">
                    Pelatih Kelas {c.assigned_class_name || "Umum"}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    {c.specialty}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Berita & Artikel Terbaru (NEW!) */}
      <section id="berita" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <span className="inline-block rounded-full bg-amber-100 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-800">
              Berita & Informasi
            </span>
            <h2 className="mt-2 text-2xl font-extrabold text-[#153c78] sm:text-3xl">
              Berita Terbaru Tirta Sani Gemilang
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Kabar kejuaraan, tips edukasi renang anak, dan pengumuman resmi
              club.
            </p>
          </div>
        </div>

        {!data.news || data.news.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-slate-200 bg-slate-50 p-10 text-center text-sm text-slate-500">
            Belum ada berita yang dipublikasikan.
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {data.news.map((item) => (
              <article
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs transition hover:shadow-lg hover:border-sky-300"
              >
                <div className="aspect-video overflow-hidden bg-sky-50 relative">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-sky-200">
                      <Newspaper className="h-12 w-12" />
                    </div>
                  )}
                  <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1 text-[11px] font-extrabold text-[#153c78] shadow-xs">
                    {item.category}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <p className="text-xs font-semibold text-slate-400">
                      {formatDateIndo(item.published_date)} • {item.author_name}
                    </p>
                    <h3 className="mt-2 line-clamp-2 text-lg font-extrabold text-[#153c78] group-hover:text-[#0097b2] transition">
                      {item.title}
                    </h3>
                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-600">
                      {item.excerpt}
                    </p>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setActiveNews(item)}
                      className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0097b2] hover:text-[#153c78] cursor-pointer"
                    >
                      Baca Selengkapnya
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Prestasi Atlet & Galeri */}
      <section className="bg-slate-50 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-block rounded-full bg-sky-100 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#0097b2]">
              Prestasi & Galeri
            </span>
            <h2 className="mt-3 text-2xl font-extrabold text-[#153c78] sm:text-3xl">
              Pencapaian Atlet & Dokumentasi Kolam
            </h2>
          </div>

          {data.achievements.length > 0 && (
            <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {data.achievements.map((a) => (
                <div
                  key={a.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-800">
                      <Trophy className="h-3.5 w-3.5" />
                      {a.placement || "Finisher"}
                    </span>
                    <span className="text-xs text-slate-400">
                      {formatDateIndo(a.competition_date)}
                    </span>
                  </div>
                  <h3 className="mt-3 font-extrabold text-[#153c78]">
                    {a.student_name}
                  </h3>
                  <p className="text-xs font-semibold text-[#0097b2]">
                    {a.distance_m}m {a.stroke} ({a.pool_length_m}m) —{" "}
                    <strong>{formatSwimTime(a.time_seconds)}</strong>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {a.competition_name}
                  </p>
                </div>
              ))}
            </div>
          )}

          {data.gallery.length > 0 && (
            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              {data.gallery.map((g) => (
                <div
                  key={g.id}
                  className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs"
                >
                  <div className="aspect-video overflow-hidden bg-slate-100">
                    <img
                      src={g.image_url}
                      alt={g.title}
                      className="h-full w-full object-cover hover:scale-105 transition duration-300"
                    />
                  </div>
                  <div className="p-4">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0097b2]">
                      {g.category}
                    </span>
                    <h4 className="mt-1 font-bold text-[#153c78]">{g.title}</h4>
                    <p className="mt-1 text-xs text-slate-500">{g.caption}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* CTA Banner */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-between gap-6 rounded-3xl bg-gradient-to-r from-[#153c78] via-[#0b6b99] to-[#00a8c6] p-8 text-center text-white shadow-xl sm:flex-row sm:p-12 sm:text-left">
          <div className="max-w-xl">
            <h2 className="text-2xl font-extrabold sm:text-3xl">
              Siap Bergabung Bersama Tirta Sani Gemilang?
            </h2>
            <p className="mt-2 text-sm text-sky-100">
              Konsultasikan pilihan Kelas Pemula atau Kelas Prestasi untuk
              putra-putri Anda bersama admin kami hari ini.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <a
              href={waLink}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-6 py-3.5 text-sm font-extrabold text-slate-900 shadow-md hover:bg-amber-300 transition"
            >
              <MessageCircle className="h-4.5 w-4.5" />
              Chat WhatsApp Admin
            </a>
            <button
              type="button"
              onClick={openRegistrationPage}
              className="inline-flex items-center gap-2 rounded-full border-2 border-white/40 bg-white/10 px-6 py-3 text-sm font-bold text-white hover:bg-white/20 transition cursor-pointer"
            >
              Isi Formulir Pendaftaran
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
      </>
      )}

      {/* Footer */}
      <footer id="kontak" className="bg-[#0d2750] py-14 text-sky-100">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            <div>
              <div className="flex items-center gap-3 text-white">
                <BrandLogo size="md" onDark />
                <div>
                  <span className="font-brand block text-sm font-extrabold uppercase text-white">
                    {brandName}
                  </span>
                  <span className="font-brand-sub block text-[9px] font-semibold uppercase text-cyan-300">
                    SWIMMING CLUB
                  </span>
                </div>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-sky-200/80">
                {s.tagline}
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <p className="font-bold uppercase tracking-wider text-white">
                Lokasi & Kontak Resmi
              </p>
              <p className="flex items-start gap-2">
                <MapPin className="h-4 w-4 text-amber-300 shrink-0" />
                <span>{s.address}</span>
              </p>
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-amber-300 shrink-0" />
                <span>{s.email}</span>
              </p>
              <p className="flex items-center gap-2">
                <Instagram className="h-4 w-4 text-amber-300 shrink-0" />
                <span>{s.instagram}</span>
              </p>
            </div>

            <div className="flex flex-col items-start gap-3">
              <p className="text-xs font-bold uppercase tracking-wider text-white">
                Akses Cepat
              </p>
              <a
                href={waLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-400"
              >
                <MessageCircle className="h-4 w-4" />
                Hubungi WhatsApp
              </a>
              <button
                type="button"
                onClick={openRegistrationPage}
                className="inline-flex items-center gap-2 rounded-full border border-sky-400/40 px-5 py-2.5 text-xs font-bold text-sky-200 hover:bg-white/10 cursor-pointer"
              >
                <ArrowRight className="h-4 w-4" />
                Formulir Pendaftaran
              </button>
            </div>
          </div>

          <div className="mt-10 border-t border-white/10 pt-6 text-center text-xs text-sky-200/60">
            © {new Date().getFullYear()} {s.club_name || "Tirta Sani Gemilang"}.
            Seluruh hak cipta dilindungi.
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp Button (Studio Renang style) */}
      <a
        href={waLink}
        target="_blank"
        rel="noreferrer"
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-emerald-500 px-4 py-3 text-xs font-extrabold text-white shadow-xl shadow-emerald-600/30 hover:bg-emerald-600 transition"
        aria-label="Chat WhatsApp Tirta Sani Gemilang"
      >
        <MessageCircle className="h-5 w-5" />
        <span className="hidden sm:inline">Chat Admin</span>
      </a>

      {/* Modal Baca Berita Lengkap */}
      {activeNews && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
            <div className="relative">
              {activeNews.image_url && (
                <img
                  src={activeNews.image_url}
                  alt={activeNews.title}
                  className="aspect-video w-full object-cover"
                />
              )}
              <button
                type="button"
                onClick={() => setActiveNews(null)}
                className="absolute right-4 top-4 rounded-full bg-white/95 p-2 text-slate-700 shadow-md hover:bg-white cursor-pointer"
                aria-label="Tutup"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-sky-100 px-3 py-1 font-extrabold text-[#153c78]">
                  {activeNews.category}
                </span>
                <span className="text-slate-400">
                  {formatDateIndo(activeNews.published_date)} •{" "}
                  {activeNews.author_name}
                </span>
              </div>

              <h2 className="mt-3 text-2xl font-extrabold text-[#153c78]">
                {activeNews.title}
              </h2>

              <div className="mt-5 space-y-4 text-sm leading-relaxed text-slate-700 whitespace-pre-line">
                {activeNews.content}
              </div>

              <div className="mt-8 flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setActiveNews(null)}
                  className="rounded-full bg-[#153c78] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#0097b2] cursor-pointer"
                >
                  Tutup Artikel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
