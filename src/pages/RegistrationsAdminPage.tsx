import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Eye,
  Globe,
  MessageCircle,
  Printer,
  Save,
  Search,
  Settings,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { apiFetch, ApiError } from "../lib/api";
import { formatDateIndo, normalizeWaPhone } from "../lib/format";
import type {
  RegistrationItem,
  RegistrationSettings,
  RegistrationStatus,
  SwimClass,
} from "../types";

interface Summary {
  total: number;
  baru: number;
  diproses: number;
  diterima: number;
  ditolak: number;
}

export function RegistrationsAdminPage({
  onPreviewWebsite,
}: {
  onPreviewWebsite: () => void;
}) {
  const [tab, setTab] = useState<"list" | "settings">("list");
  const [items, setItems] = useState<RegistrationItem[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [classes, setClasses] = useState<SwimClass[]>([]);
  const [settings, setSettings] = useState<RegistrationSettings>({
    registration_open: "1",
    registration_min_age: "15",
    registration_max_age: "",
    announcement_banner_enabled: "1",
    announcement_banner: "",
    announcement_banner_closed: "",
    registration_title: "Formulir Pendaftaran",
    registration_subtitle: "",
    registration_fee_info: "",
    registration_shirt_sizes: "",
    registration_success_message: "",
    registration_closed_message: "",
  });

  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Detail / Print Modal
  const [detailItem, setDetailItem] = useState<RegistrationItem | null>(null);

  // Approve -> Convert to Student Modal
  const [approveItem, setApproveItem] = useState<RegistrationItem | null>(null);
  const [approveClassId, setApproveClassId] = useState<number>(0);
  const [approveLevel, setApproveLevel] = useState("Pemula 1");
  const [approving, setApproving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ status: statusFilter, q: search });
      const [rRes, cRes] = await Promise.all([
        apiFetch<{
          registrations: RegistrationItem[];
          summary: Summary;
          settings: RegistrationSettings;
        }>(`/api/registrations?${qs.toString()}`),
        apiFetch<{ classes: SwimClass[] }>("/api/classes"),
      ]);
      setItems(rRes.registrations);
      setSummary(rRes.summary);
      setSettings(rRes.settings);
      setClasses(cRes.classes);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function saveSettings(e: FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setToast(null);
    try {
      await apiFetch("/api/registrations/settings", {
        method: "PUT",
        body: JSON.stringify(settings),
      });
      setToast({
        type: "ok",
        text: "Pengaturan formulir pendaftaran berhasil disimpan.",
      });
    } catch (err) {
      setToast({
        type: "err",
        text:
          err instanceof ApiError ? err.message : "Gagal menyimpan pengaturan.",
      });
    } finally {
      setSavingSettings(false);
    }
  }

  async function updateStatus(
    item: RegistrationItem,
    status: RegistrationStatus
  ) {
    try {
      await apiFetch(`/api/registrations/${item.id}`, {
        method: "PUT",
        body: JSON.stringify({ status, admin_notes: item.admin_notes }),
      });
      setToast({
        type: "ok",
        text: `Status pendaftaran ${item.full_name} diubah menjadi ${status}.`,
      });
      await loadAll();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal mengubah status.",
      });
    }
  }

  async function handleApprove(e: FormEvent) {
    e.preventDefault();
    if (!approveItem) return;
    setApproving(true);
    setToast(null);
    try {
      const res = await apiFetch<{ nis: string }>(
        `/api/registrations/${approveItem.id}/approve`,
        {
          method: "POST",
          body: JSON.stringify({
            class_id: Number(approveClassId),
            level_name: approveLevel,
          }),
        }
      );
      setApproveItem(null);
      setToast({
        type: "ok",
        text: `${approveItem.full_name} resmi diterima dan masuk ke Data Siswa dengan NIS ${res.nis}!`,
      });
      await loadAll();
    } catch (err) {
      setToast({
        type: "err",
        text:
          err instanceof ApiError ? err.message : "Gagal menerima pendaftar.",
      });
    } finally {
      setApproving(false);
    }
  }

  async function handleDelete(item: RegistrationItem) {
    if (!window.confirm(`Hapus data pendaftaran ${item.full_name}?`)) return;
    await apiFetch(`/api/registrations/${item.id}`, { method: "DELETE" });
    setToast({ type: "ok", text: "Data pendaftaran dihapus." });
    await loadAll();
  }

  const badgeCls: Record<RegistrationStatus, string> = {
    baru: "bg-sky-50 text-sky-700 ring-1 ring-sky-600/20",
    diproses: "bg-amber-50 text-amber-700 ring-1 ring-amber-600/20",
    diterima: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20",
    ditolak: "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20",
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Pendaftaran Siswa Baru
          </h1>
          <p className="text-sm text-slate-500">
            Kelola formulir pendaftar dari website publik, terima menjadi siswa
            aktif, dan atur formulir pendaftaran.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onPreviewWebsite}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50 px-3.5 py-2 text-xs font-bold text-cyan-800 hover:bg-cyan-100 cursor-pointer"
          >
            <Globe className="h-4 w-4" />
            Lihat Form Publik
          </button>
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setTab("list")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                tab === "list"
                  ? "bg-cyan-600 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              Daftar Pendaftar
            </button>
            <button
              type="button"
              onClick={() => setTab("settings")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                tab === "settings"
                  ? "bg-cyan-600 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              Pengaturan Form
            </button>
          </div>
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            toast.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Status Banner Cepat Pendaftaran */}
      <div
        className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${
          settings.registration_open === "1"
            ? "border-emerald-200 bg-emerald-50/70"
            : "border-amber-200 bg-amber-50/80"
        }`}
      >
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
            Status Pendaftaran & Pengumuman Website:{" "}
            <span
              className={
                settings.registration_open === "1"
                  ? "text-emerald-700"
                  : "text-amber-800"
              }
            >
              {settings.registration_open === "1"
                ? "DIBUKA"
                : "DITUTUP (Pendaftaran Belum Dibuka)"}
            </span>
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            {settings.announcement_banner_enabled === "0"
              ? "Banner pengumuman atas saat ini disembunyikan."
              : settings.registration_open === "1"
              ? `Pengumuman aktif: "${settings.announcement_banner}"`
              : `Pengumuman aktif: "${settings.announcement_banner_closed}"`}
            {" • "}
            Batas Usia:{" "}
            <strong>
              {Number(settings.registration_min_age) > 0 &&
              Number(settings.registration_max_age) > 0
                ? `${settings.registration_min_age} – ${settings.registration_max_age} tahun`
                : Number(settings.registration_min_age) > 0
                ? `Minimal ${settings.registration_min_age} tahun`
                : Number(settings.registration_max_age) > 0
                ? `Maksimal ${settings.registration_max_age} tahun`
                : "Semua usia"}
            </strong>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTab("settings")}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-xs ring-1 ring-slate-200 hover:bg-slate-50 cursor-pointer"
        >
          <Settings className="h-3.5 w-3.5" />
          Atur Buka/Tutup & Pengumuman
        </button>
      </div>

      {tab === "list" ? (
        <>
          {summary && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                ["Total", summary.total, "text-slate-900"],
                ["Baru", summary.baru, "text-sky-700"],
                ["Diproses", summary.diproses, "text-amber-700"],
                ["Diterima", summary.diterima, "text-emerald-700"],
                ["Ditolak", summary.ditolak, "text-rose-700"],
              ].map(([label, val, cls]) => (
                <div
                  key={label as string}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <p className="text-xs font-bold uppercase text-slate-400">
                    {label as string}
                  </p>
                  <p className={`mt-1 text-2xl font-extrabold ${cls}`}>
                    {val as number}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-500">
                Filter Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
              >
                <option value="all">Semua Status</option>
                <option value="baru">Baru</option>
                <option value="diproses">Diproses</option>
                <option value="diterima">Diterima</option>
                <option value="ditolak">Ditolak</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-500">
                Cari Pendaftar
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Nama peserta, No. REG, sekolah, ortu..."
                  className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-cyan-500"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">No. Reg & Tgl</th>
                  <th className="px-4 py-3">Peserta</th>
                  <th className="px-4 py-3">Sekolah & Kaos</th>
                  <th className="px-4 py-3">Orang Tua / WA</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      Memuat daftar pendaftar...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      Belum ada formulir pendaftaran yang masuk.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-bold text-slate-800">
                          {item.reg_no}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {formatDateIndo(item.created_at)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">
                          {item.full_name}{" "}
                          {item.nickname ? `(${item.nickname})` : ""}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.gender === "L" ? "Putra" : "Putri"} • Minat:{" "}
                          <strong>{item.desired_class_name || "Umum"}</strong>
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <p>
                          {item.school_origin || "-"}{" "}
                          {item.school_grade ? `(${item.school_grade})` : ""}
                        </p>
                        <p className="text-slate-500">
                          Kaos: <strong>{item.shirt_size || "-"}</strong> •{" "}
                          Kursus:{" "}
                          <strong>{item.has_swimming_course || "-"}</strong>
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">
                          {item.parent_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.parent_phone}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${
                            badgeCls[item.status]
                          }`}
                        >
                          {item.status}
                        </span>
                        {item.converted_nis && (
                          <p className="mt-0.5 font-mono text-[10px] font-bold text-emerald-700">
                            {item.converted_nis}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailItem(item)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            title="Lihat / Cetak Formulir"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {!item.converted_student_id && (
                            <button
                              type="button"
                              onClick={() => {
                                setApproveItem(item);
                                setApproveClassId(
                                  item.desired_class_id || classes[0]?.id || 0
                                );
                                setApproveLevel("Pemula 1");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                              title="Terima & Jadikan Siswa Aktif"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              Terima
                            </button>
                          )}
                          <a
                            href={`https://wa.me/${normalizeWaPhone(
                              item.parent_phone
                            )}?text=${encodeURIComponent(
                              `Halo Bapak/Ibu ${item.parent_name}, kami dari Admin Club Renang Tirta Sani Gemilang menindaklanjuti pendaftaran ${item.full_name} (${item.reg_no}).`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                            title="Chat WhatsApp Ortu"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            title="Hapus"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        /* Tab Pengaturan Form Pendaftaran & Pengumuman */
        <form
          onSubmit={saveSettings}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Status Pendaftaran Online
                </p>
                <p className="text-xs text-slate-500">
                  Jika ditutup, website menampilkan pesan pendaftaran belum dibuka.
                </p>
              </div>
              <select
                value={settings.registration_open}
                onChange={(e) =>
                  setSettings({ ...settings, registration_open: e.target.value })
                }
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-bold text-slate-800"
              >
                <option value="1">DIBUKA (Form Aktif)</option>
                <option value="0">DITUTUP (Belum Dibuka)</option>
              </select>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Banner Pengumuman Atas Website
                </p>
                <p className="text-xs text-slate-500">
                  Kontrol apakah pita pengumuman paling atas ditampilkan.
                </p>
              </div>
              <select
                value={settings.announcement_banner_enabled}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    announcement_banner_enabled: e.target.value,
                  })
                }
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-bold text-slate-800"
              >
                <option value="1">Tampilkan Pengumuman</option>
                <option value="0">Sembunyikan Pengumuman</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Usia Minimal Pendaftar (Tahun — kosongkan/0 jika tanpa batas)
              </label>
              <input
                type="number"
                min={0}
                max={99}
                value={settings.registration_min_age}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    registration_min_age: e.target.value,
                  })
                }
                placeholder="Contoh: 15"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Usia Maksimal Pendaftar (Tahun — kosongkan/0 jika tanpa batas)
              </label>
              <input
                type="number"
                min={0}
                max={99}
                value={settings.registration_max_age}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    registration_max_age: e.target.value,
                  })
                }
                placeholder="Contoh: 25 (atau kosongkan)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Teks Pengumuman Saat Pendaftaran DIBUKA
              </label>
              <input
                type="text"
                value={settings.announcement_banner}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    announcement_banner: e.target.value,
                  })
                }
                placeholder="Pendaftaran Siswa Baru Periode 2026/2027 Dibuka!..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Teks Pengumuman Saat Pendaftaran DITUTUP
              </label>
              <input
                type="text"
                value={settings.announcement_banner_closed}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    announcement_banner_closed: e.target.value,
                  })
                }
                placeholder="Pendaftaran Siswa Baru Saat Ini Belum Dibuka..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Pesan di Halaman Form Saat Pendaftaran Ditutup
            </label>
            <textarea
              rows={2}
              value={settings.registration_closed_message}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  registration_closed_message: e.target.value,
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Judul Formulir
              </label>
              <input
                type="text"
                value={settings.registration_title}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    registration_title: e.target.value,
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Info Biaya Pendaftaran / Kaos
              </label>
              <input
                type="text"
                value={settings.registration_fee_info}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    registration_fee_info: e.target.value,
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Subjudul / Keterangan Singkat
            </label>
            <textarea
              rows={2}
              value={settings.registration_subtitle}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  registration_subtitle: e.target.value,
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Pilihan Ukuran Kaos (pisahkan dengan koma)
            </label>
            <input
              type="text"
              value={settings.registration_shirt_sizes}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  registration_shirt_sizes: e.target.value,
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Pesan Konfirmasi Setelah Mengirim Formulir
            </label>
            <textarea
              rows={2}
              value={settings.registration_success_message}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  registration_success_message: e.target.value,
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-cyan-700 disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {savingSettings ? "Menyimpan..." : "Simpan Pengaturan"}
            </button>
          </div>
        </form>
      )}

      {/* Modal Detail & Cetak Formulir (Mirip format gambar) */}
      {detailItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="no-print flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  Detail Formulir Pendaftaran
                </h3>
                <select
                  value={detailItem.status}
                  onChange={(e) => {
                    const st = e.target.value as RegistrationStatus;
                    updateStatus(detailItem, st);
                    setDetailItem({ ...detailItem, status: st });
                  }}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold"
                >
                  <option value="baru">Baru</option>
                  <option value="diproses">Diproses</option>
                  <option value="diterima">Diterima</option>
                  <option value="ditolak">Ditolak</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-cyan-700 cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  Cetak
                </button>
                <button
                  type="button"
                  onClick={() => setDetailItem(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div id="printable-receipt" className="p-6 sm:p-8 text-slate-800">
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
                  <p className="font-mono text-xs text-slate-500">
                    {detailItem.reg_no}
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <span className="inline-block bg-amber-300 px-2.5 py-0.5 text-xs font-extrabold text-slate-900">
                  Data Peserta
                </span>
                <dl className="mt-3 space-y-2 text-sm">
                  {[
                    ["Nama Lengkap", detailItem.full_name],
                    ["Nama Panggilan", detailItem.nickname || "-"],
                    [
                      "Jenis Kelamin",
                      detailItem.gender === "L" ? "Laki-laki" : "Perempuan",
                    ],
                    [
                      "Tempat, Tgl Lahir",
                      `${detailItem.birth_place || "-"}, ${
                        detailItem.birth_date
                          ? formatDateIndo(detailItem.birth_date)
                          : "-"
                      }`,
                    ],
                    ["Alamat Rumah", detailItem.address || "-"],
                    ["No. Tlp/WA", detailItem.phone || "-"],
                    ["Asal Sekolah", detailItem.school_origin || "-"],
                    ["Kelas", detailItem.school_grade || "-"],
                    ["Ukuran Kaos", detailItem.shirt_size || "-"],
                    [
                      "Sudah pernah kursus renang ?",
                      detailItem.has_swimming_course || "-",
                    ],
                    [
                      "Program Diminati",
                      detailItem.desired_class_name || "Konsultasi Pelatih",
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

              <div className="mt-6">
                <span className="inline-block bg-amber-300 px-2.5 py-0.5 text-xs font-extrabold text-slate-900">
                  Data Orangtua/Wali
                </span>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="grid grid-cols-3 border-b border-dashed border-slate-200 pb-1.5">
                    <dt className="font-medium text-slate-600">
                      Nama Ortu/Wali
                    </dt>
                    <dd className="col-span-2 font-semibold text-slate-900">
                      : {detailItem.parent_name}
                    </dd>
                  </div>
                  <div className="grid grid-cols-3 border-b border-dashed border-slate-200 pb-1.5">
                    <dt className="font-medium text-slate-600">No. Telp/WA</dt>
                    <dd className="col-span-2 font-semibold text-slate-900">
                      : {detailItem.parent_phone}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-10 flex justify-end text-xs text-slate-600">
                <div className="text-center">
                  <p>Orangtua/Wali</p>
                  <div className="mt-12 border-t border-slate-300 pt-1 font-bold text-slate-800">
                    {detailItem.parent_name}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Terima -> Jadikan Siswa Aktif */}
      {approveItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
              <h3 className="text-base font-bold text-slate-900">
                Terima & Jadikan Siswa Aktif
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Data <strong>{approveItem.full_name}</strong> akan langsung
              dimasukkan ke Data Siswa lengkap dengan NIS otomatis.
            </p>
            <form onSubmit={handleApprove} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Penempatan Kategori Kelas *
                </label>
                <select
                  required
                  value={approveClassId}
                  onChange={(e) => setApproveClassId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Level Awal
                </label>
                <input
                  type="text"
                  value={approveLevel}
                  onChange={(e) => setApproveLevel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApproveItem(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={approving}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  {approving ? "Memproses..." : "Terima & Buat NIS"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
