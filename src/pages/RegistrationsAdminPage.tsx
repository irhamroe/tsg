import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Eye,
  ImagePlus,
  MapPin,
  MessageCircle,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { useAppAlert } from "../components/ModernAlertProvider";
import {
  RegistrationPaymentInfo,
  parsePaymentAccountsFromSettings,
  parseRupiahSetting,
} from "../components/RegistrationAlertDialog";
import { apiFetch, ApiError } from "../lib/api";
import { formatDateIndo, formatRupiah, normalizeWaPhone } from "../lib/format";
import { compressImageFile } from "../lib/image";
import type {
  RegistrationBankAccount,
  RegistrationItem,
  RegistrationLocation,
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
  section,
}: {
  section: "list" | "settings";
}) {
  const { setToast, confirmDialog } = useAppAlert();
  const tab = section;
  const [items, setItems] = useState<RegistrationItem[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [classes, setClasses] = useState<SwimClass[]>([]);
  const [locations, setLocations] = useState<RegistrationLocation[]>([]);
  const [locDrafts, setLocDrafts] = useState<
    Record<number, { name: string; address: string; quota: string; active: boolean }>
  >({});
  const [newLocName, setNewLocName] = useState("");
  const [newLocAddress, setNewLocAddress] = useState("");
  const [newLocQuota, setNewLocQuota] = useState("30");
  const [savingLocId, setSavingLocId] = useState<number | "new" | null>(null);
  const [settings, setSettings] = useState<RegistrationSettings>({
    registration_open: "1",
    registration_min_age: "15",
    registration_max_age: "",
    announcement_banner_enabled: "1",
    announcement_banner: "",
    announcement_banner_closed: "",
    registration_title: "Formulir Pendaftaran",
    registration_subtitle: "",
    registration_shirt_sizes: "",
    registration_success_message: "",
    registration_closed_message: "",
    registration_payment_instruction:
      "Silahkan melakukan pembayaran biaya pendaftaran ke :",
    registration_payment_bank_name: "Bank BNI",
    registration_payment_bank_logo: "/logo-bni.png",
    registration_payment_account_number: "0584903201",
    registration_payment_account_holder: "Ahmad Muhajir",
    registration_payment_accounts: JSON.stringify([
      {
        bank_name: "Bank BNI",
        bank_logo: "/logo-bni.png",
        account_number: "0584903201",
        account_holder: "Ahmad Muhajir",
      },
    ]),
    registration_payment_fee_amount: "150000",
    registration_payment_shirt_fee: "0",
    registration_payment_whatsapp: "",
  });
  const [paymentAccounts, setPaymentAccounts] = useState<
    RegistrationBankAccount[]
  >([
    {
      bank_name: "Bank BNI",
      bank_logo: "/logo-bni.png",
      account_number: "0584903201",
      account_holder: "Ahmad Muhajir",
    },
  ]);

  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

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
          locations: RegistrationLocation[];
        }>(`/api/registrations?${qs.toString()}`),
        apiFetch<{ classes: SwimClass[] }>("/api/classes"),
      ]);
      setItems(rRes.registrations);
      setSummary(rRes.summary);
      setSettings(rRes.settings);
      setPaymentAccounts(parsePaymentAccountsFromSettings(rRes.settings));
      setLocations(rRes.locations || []);
      const drafts: Record<
        number,
        { name: string; address: string; quota: string; active: boolean }
      > = {};
      for (const l of rRes.locations || []) {
        drafts[l.id] = {
          name: l.name,
          address: l.address || "",
          quota: l.quota === null || l.quota === undefined ? "" : String(l.quota),
          active: l.active === 1,
        };
      }
      setLocDrafts(drafts);
      setClasses(cRes.classes);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function updatePaymentAccountsList(next: RegistrationBankAccount[]) {
    setPaymentAccounts(next);
    const first = next[0];
    setSettings((prev) => ({
      ...prev,
      registration_payment_accounts: JSON.stringify(next),
      registration_payment_bank_name: first ? first.bank_name : "",
      registration_payment_bank_logo: first ? first.bank_logo : "",
      registration_payment_account_number: first ? first.account_number : "",
      registration_payment_account_holder: first ? first.account_holder : "",
    }));
  }

  async function saveSettings(e: FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setToast(null);
    try {
      const first = paymentAccounts[0];
      const payload: RegistrationSettings = {
        ...settings,
        registration_payment_accounts: JSON.stringify(paymentAccounts),
        registration_payment_bank_name: first ? first.bank_name : "",
        registration_payment_bank_logo: first ? first.bank_logo : "",
        registration_payment_account_number: first ? first.account_number : "",
        registration_payment_account_holder: first ? first.account_holder : "",
      };
      await apiFetch("/api/registrations/settings", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      setSettings(payload);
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

  async function handleBankLogoUpload(
    index: number,
    file: File | undefined
  ) {
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 480, 0.9, true);
      updatePaymentAccountsList(
        paymentAccounts.map((acc, idx) =>
          idx === index ? { ...acc, bank_logo: dataUrl } : acc
        )
      );
      setToast({
        type: "ok",
        text: "Logo bank berhasil dipilih. Klik Simpan Pengaturan untuk menerapkan.",
      });
    } catch {
      setToast({
        type: "err",
        text: "Gagal memproses file logo bank.",
      });
    }
  }

  async function saveLocationQuota(locId: number) {
    const d = locDrafts[locId];
    if (!d) return;
    setSavingLocId(locId);
    setToast(null);
    try {
      await apiFetch(`/api/registrations/locations/${locId}`, {
        method: "PUT",
        body: JSON.stringify({
          name: d.name,
          address: d.address,
          quota: d.quota.trim() === "" ? null : Number(d.quota),
          active: d.active,
        }),
      });
      setToast({
        type: "ok",
        text: `Kuota lokasi "${d.name}" berhasil diperbarui.`,
      });
      await loadAll();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menyimpan lokasi.",
      });
    } finally {
      setSavingLocId(null);
    }
  }

  async function addLocation(e: FormEvent) {
    e.preventDefault();
    if (!newLocName.trim()) return;
    setSavingLocId("new");
    setToast(null);
    try {
      await apiFetch("/api/registrations/locations", {
        method: "POST",
        body: JSON.stringify({
          name: newLocName,
          address: newLocAddress,
          quota: newLocQuota.trim() === "" ? null : Number(newLocQuota),
        }),
      });
      setNewLocName("");
      setNewLocAddress("");
      setNewLocQuota("30");
      setToast({ type: "ok", text: "Lokasi latihan baru ditambahkan." });
      await loadAll();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menambah lokasi.",
      });
    } finally {
      setSavingLocId(null);
    }
  }

  async function deleteLocation(loc: RegistrationLocation) {
    const confirmed = await confirmDialog({
      title: "Hapus Lokasi Latihan",
      message: `Hapus lokasi latihan "${loc.name}"?`,
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!confirmed) return;
    await apiFetch(`/api/registrations/locations/${loc.id}`, {
      method: "DELETE",
    });
    setToast({ type: "ok", text: `Lokasi "${loc.name}" dihapus.` });
    await loadAll();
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
      const res = await apiFetch<{
        nis: string;
        username?: string;
        account_created?: boolean;
      }>(`/api/registrations/${approveItem.id}/approve`, {
        method: "POST",
        body: JSON.stringify({
          class_id: Number(approveClassId),
          level_name: approveLevel,
        }),
      });
      setApproveItem(null);
      setToast({
        type: "ok",
        text: res.username
          ? `${approveItem.full_name} resmi diterima! NIA: ${res.nis} • Login Portal: ${res.username} (Password default: 123456)`
          : `${approveItem.full_name} resmi diterima dan masuk ke Data Atlet dengan NIA ${res.nis}!`,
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
    const confirmed = await confirmDialog({
      title: "Hapus Data Pendaftar",
      message: `Hapus data pendaftaran ${item.full_name}? Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!confirmed) return;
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
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">
          {tab === "settings" ? "Kelola Pendaftaran" : "Pendaftar"}
        </h1>
        <p className="text-sm text-slate-500">
          {tab === "settings"
            ? "Atur status buka/tutup pendaftaran, batas usia, kuota lokasi latihan, pengumuman, dan konten formulir."
            : "Lihat formulir calon atlet dari website publik, cetak atau unduh berkas, dan terima menjadi atlet aktif."}
        </p>
      </div>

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
      </div>

      {tab === "list" ? (
        <>
          {summary && (
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
              {[
                {
                  label: "Total Pendaftar",
                  val: summary.total,
                  gradient: "from-blue-600 to-blue-700",
                  subText: "text-blue-100",
                  Icon: Users,
                },
                {
                  label: "Baru Masuk",
                  val: summary.baru,
                  gradient: "from-sky-700 to-blue-700",
                  subText: "text-sky-100",
                  Icon: ClipboardList,
                },
                {
                  label: "Diproses",
                  val: summary.diproses,
                  gradient: "from-orange-700 to-amber-700",
                  subText: "text-amber-100",
                  Icon: Clock,
                },
                {
                  label: "Diterima",
                  val: summary.diterima,
                  gradient: "from-emerald-700 to-emerald-800",
                  subText: "text-emerald-100",
                  Icon: CheckCircle2,
                },
                {
                  label: "Ditolak",
                  val: summary.ditolak,
                  gradient: "from-rose-700 to-rose-800",
                  subText: "text-rose-100",
                  Icon: XCircle,
                },
              ].map(({ label, val, gradient, subText, Icon }) => (
                <div
                  key={label}
                  className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${gradient} p-4 text-white shadow-xs`}
                >
                  <Icon
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-3 -bottom-3 h-20 w-20 text-white/10"
                  />
                  <div className="relative flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider ${subText}`}
                    >
                      {label}
                    </span>
                    <div className="rounded-xl border border-white/20 bg-white/15 p-1.5">
                      <Icon className="h-4 w-4 text-white" aria-hidden="true" />
                    </div>
                  </div>
                  <p className="relative mt-2.5 text-2xl font-extrabold">
                    {val}
                  </p>
                </div>
              ))}
            </div>
          )}

          {locations.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {locations.map((loc) => {
                const isFull =
                  loc.remaining_quota !== null && loc.remaining_quota <= 0;
                return (
                  <div
                    key={loc.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs"
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                        <MapPin className="h-4 w-4 text-cyan-600 shrink-0" />
                        <span className="truncate">{loc.name}</span>
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {loc.address || "-"}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                          isFull
                            ? "bg-rose-50 text-rose-700"
                            : "bg-cyan-50 text-cyan-800"
                        }`}
                      >
                        {loc.quota === null
                          ? `${loc.registered_count} / ∞`
                          : `${loc.registered_count} / ${loc.quota} Kuota`}
                      </span>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {loc.quota === null
                          ? "Tanpa batas"
                          : isFull
                          ? "Kuota penuh"
                          : `Sisa ${loc.remaining_quota}`}
                      </p>
                    </div>
                  </div>
                );
              })}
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
                        <div className="flex items-center gap-2.5">
                          {item.student_photo && (
                            <img
                              src={item.student_photo}
                              alt={item.full_name}
                              className="h-10 w-9 shrink-0 rounded-lg border border-slate-200 object-cover"
                            />
                          )}
                          <div>
                            <p className="font-bold text-slate-900">
                              {item.full_name}{" "}
                              {item.nickname ? `(${item.nickname})` : ""}
                            </p>
                            <p className="text-xs text-slate-500">
                              {item.gender === "L" ? "Putra" : "Putri"} • Minat:{" "}
                              <strong>{item.desired_class_name || "Umum"}</strong>
                              {item.training_location
                                ? ` • Lokasi: ${item.training_location}`
                                : ""}
                            </p>
                          </div>
                        </div>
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
                        {item.login_username && (
                          <p className="font-mono text-[10px] text-slate-500">
                            Login: {item.login_username}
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
        <div className="space-y-6">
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

          <div className="space-y-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Rincian Biaya & Rekening Pembayaran (Opsional)
                  </h3>
                  <p className="text-xs text-slate-600">
                    Rincian biaya ditampilkan saat konfirmasi pengiriman dan setelah
                    formulir terkirim. Jumlah rekening bank bersifat opsional (0, 1,
                    atau lebih).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  updatePaymentAccountsList([
                    ...paymentAccounts,
                    {
                      bank_name: "",
                      bank_logo: "",
                      account_number: "",
                      account_holder: "",
                    },
                  ])
                }
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#153c78] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0f2d5c]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Tambah Rekening Bank
              </button>
            </div>

            {/* Rincian Biaya */}
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Biaya Pendaftaran (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={settings.registration_payment_fee_amount}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      registration_payment_fee_amount: e.target.value,
                    })
                  }
                  placeholder="150000"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-sm font-bold outline-none focus:border-cyan-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Kaos Club (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={settings.registration_payment_shirt_fee}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      registration_payment_shirt_fee: e.target.value,
                    })
                  }
                  placeholder="0"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-sm font-bold outline-none focus:border-cyan-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Iuran Bulan Pertama (Otomatis)
                </label>
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs text-slate-700">
                  <p className="font-bold text-[#153c78]">
                    Mengikuti tarif kelas yang dipilih:
                  </p>
                  <p className="mt-0.5 leading-snug text-slate-600">
                    {classes.length > 0
                      ? classes
                          .map((c) => `${c.name}: ${formatRupiah(c.monthly_fee)}`)
                          .join(" | ")
                      : "Sesuai Master Data -> Kelas dan Tarif"}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Teks Pengantar Pembayaran
                </label>
                <input
                  type="text"
                  value={settings.registration_payment_instruction}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      registration_payment_instruction: e.target.value,
                    })
                  }
                  placeholder="Silahkan melakukan pembayaran biaya pendaftaran ke :"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  No. WhatsApp Penerima Bukti (Opsional)
                </label>
                <input
                  type="text"
                  value={settings.registration_payment_whatsapp}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      registration_payment_whatsapp: e.target.value,
                    })
                  }
                  placeholder="Kosong = pakai WA Website"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {/* Daftar Rekening Bank (0, 1, 2, ...) */}
            {paymentAccounts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-4 text-center text-xs text-slate-600">
                Belum ada nomor rekening yang dicantumkan (opsional). Hanya rincian
                biaya pendaftaran yang akan tampil ke calon pendaftar.
              </div>
            ) : (
              <div className="space-y-3">
                {paymentAccounts.map((acc, idx) => (
                  <div
                    key={idx}
                    className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <span className="text-xs font-extrabold uppercase tracking-wide text-[#153c78]">
                        Rekening Bank #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updatePaymentAccountsList(
                            paymentAccounts.filter((_, i) => i !== idx)
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Hapus Rekening
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Nama Bank
                        </label>
                        <input
                          type="text"
                          value={acc.bank_name}
                          onChange={(e) =>
                            updatePaymentAccountsList(
                              paymentAccounts.map((row, i) =>
                                i === idx
                                  ? { ...row, bank_name: e.target.value }
                                  : row
                              )
                            )
                          }
                          placeholder="Contoh: Bank BNI"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm outline-none focus:border-cyan-500 focus:bg-white"
                        />
                        <p className="mt-1 text-[11px] text-slate-500">
                          Ditampilkan jika logo kosong dan sebagai teks alternatif
                          logo.
                        </p>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Logo Bank
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100">
                            <ImagePlus
                              className="h-4 w-4 text-cyan-700"
                              aria-hidden="true"
                            />
                            <span>Upload Logo</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => {
                                handleBankLogoUpload(idx, e.target.files?.[0]);
                                e.target.value = "";
                              }}
                              className="hidden"
                            />
                          </label>
                          {acc.bank_logo && (
                            <button
                              type="button"
                              onClick={() =>
                                updatePaymentAccountsList(
                                  paymentAccounts.map((row, i) =>
                                    i === idx ? { ...row, bank_logo: "" } : row
                                  )
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              Pakai Teks Saja
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Nomor Rekening
                        </label>
                        <input
                          type="text"
                          value={acc.account_number}
                          onChange={(e) =>
                            updatePaymentAccountsList(
                              paymentAccounts.map((row, i) =>
                                i === idx
                                  ? { ...row, account_number: e.target.value }
                                  : row
                              )
                            )
                          }
                          placeholder="0584903201"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-sm font-bold outline-none focus:border-cyan-500 focus:bg-white"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Atas Nama Rekening
                        </label>
                        <input
                          type="text"
                          value={acc.account_holder}
                          onChange={(e) =>
                            updatePaymentAccountsList(
                              paymentAccounts.map((row, i) =>
                                i === idx
                                  ? { ...row, account_holder: e.target.value }
                                  : row
                              )
                            )
                          }
                          placeholder="Ahmad Muhajir"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm outline-none focus:border-cyan-500 focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div>
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Pratinjau di Halaman Pendaftar (Contoh Kelas{" "}
                {classes[0]?.name || "Pemula"})
              </p>
              <RegistrationPaymentInfo
                instruction={settings.registration_payment_instruction}
                accounts={paymentAccounts}
                registrationFee={parseRupiahSetting(
                  settings.registration_payment_fee_amount,
                  150000
                )}
                firstMonthFee={classes[0]?.monthly_fee ?? null}
                shirtFee={parseRupiahSetting(
                  settings.registration_payment_shirt_fee,
                  0
                )}
                className={classes[0]?.name ?? null}
              />
            </div>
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

        {/* Pengaturan Kuota Pendaftar per Lokasi Latihan */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Kuota Pendaftar per Lokasi Latihan
            </h2>
            <p className="text-xs text-slate-500">
              Atur batas maksimal pendaftar untuk masing-masing kolam latihan
              (kosongkan kolom kuota jika tanpa batas).
            </p>
          </div>

          <div className="space-y-3">
            {locations.map((loc) => {
              const d = locDrafts[loc.id] || {
                name: loc.name,
                address: loc.address,
                quota: loc.quota === null ? "" : String(loc.quota),
                active: loc.active === 1,
              };
              return (
                <div
                  key={loc.id}
                  className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:grid-cols-12 lg:items-end"
                >
                  <div className="lg:col-span-4">
                    <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                      Nama Lokasi Latihan
                    </label>
                    <input
                      type="text"
                      value={d.name}
                      onChange={(e) =>
                        setLocDrafts((prev) => ({
                          ...prev,
                          [loc.id]: { ...d, name: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div className="lg:col-span-4">
                    <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                      Alamat Lokasi
                    </label>
                    <input
                      type="text"
                      value={d.address}
                      onChange={(e) =>
                        setLocDrafts((prev) => ({
                          ...prev,
                          [loc.id]: { ...d, address: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                      Kuota (Terisi: {loc.registered_count})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={d.quota}
                      onChange={(e) =>
                        setLocDrafts((prev) => ({
                          ...prev,
                          [loc.id]: { ...d, quota: e.target.value },
                        }))
                      }
                      placeholder="Tanpa batas"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2 lg:col-span-2">
                    <button
                      type="button"
                      onClick={() => saveLocationQuota(loc.id)}
                      disabled={savingLocId === loc.id}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-cyan-600 px-3 py-2 text-xs font-bold text-white hover:bg-cyan-700 disabled:opacity-60 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingLocId === loc.id ? "..." : "Simpan"}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteLocation(loc)}
                      className="rounded-xl border border-slate-200 bg-white p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      title="Hapus Lokasi"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tambah Lokasi Baru */}
          <form
            onSubmit={addLocation}
            className="grid grid-cols-1 gap-3 rounded-xl border border-dashed border-cyan-300 bg-cyan-50/40 p-4 sm:grid-cols-12 sm:items-end"
          >
            <div className="sm:col-span-4">
              <label className="mb-1 block text-[11px] font-bold uppercase text-cyan-800">
                Tambah Lokasi Baru
              </label>
              <input
                type="text"
                required
                value={newLocName}
                onChange={(e) => setNewLocName(e.target.value)}
                placeholder="Nama kolam baru..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="mb-1 block text-[11px] font-bold uppercase text-cyan-800">
                Alamat
              </label>
              <input
                type="text"
                value={newLocAddress}
                onChange={(e) => setNewLocAddress(e.target.value)}
                placeholder="Alamat kolam..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-bold uppercase text-cyan-800">
                Kuota
              </label>
              <input
                type="number"
                min={0}
                value={newLocQuota}
                onChange={(e) => setNewLocQuota(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold outline-none focus:border-cyan-500"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={savingLocId === "new"}
                className="inline-flex w-full items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Tambah
              </button>
            </div>
          </form>
        </div>
        </div>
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

              <div className="mt-5 flex flex-col-reverse gap-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex-1">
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
                        "Lokasi Latihan",
                        detailItem.training_location || "-",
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

                {detailItem.student_photo && (
                  <div className="shrink-0 self-center sm:self-start">
                    <img
                      src={detailItem.student_photo}
                      alt="Foto Siswa"
                      className="h-36 w-28 rounded-xl border border-slate-300 object-cover shadow-xs"
                    />
                  </div>
                )}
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
              dimasukkan ke Data Atlet dengan NIA{" "}
              <strong className="font-mono text-slate-800">
                {approveItem.reg_no.replace(/^REG-?/i, "")}
              </strong>{" "}
              (dari nomor pendaftaran {approveItem.reg_no}).
            </p>
            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
              <p className="font-bold">Akun Login Portal Atlet (Otomatis):</p>
              <p className="mt-0.5">
                Username:{" "}
                <strong className="font-mono">
                  {approveItem.reg_no
                    .replace(/^REG-?/i, "")
                    .replace(/-/g, "")
                    .toLowerCase()}
                </strong>{" "}
                • Password default:{" "}
                <strong className="font-mono">123456</strong>
              </p>
            </div>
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
                  {approving ? "Memproses..." : "Terima & Buat NIA"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
