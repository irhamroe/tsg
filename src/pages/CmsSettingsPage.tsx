import { useEffect, useState, type FormEvent } from "react";
import { Globe, ImagePlus, Save, Trash2 } from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import { compressImageFile } from "../lib/image";
import type { GalleryItem } from "../types";

export function CmsSettingsPage({
  onPreviewWebsite,
}: {
  onPreviewWebsite: () => void;
}) {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Add Gallery state
  const [galTitle, setGalTitle] = useState("");
  const [galCategory, setGalCategory] = useState("kegiatan");
  const [galCaption, setGalCaption] = useState("");
  const [galImageUrl, setGalImageUrl] = useState("");
  const [addingGal, setAddingGal] = useState(false);

  async function loadCms() {
    setLoading(true);
    try {
      const [sRes, gRes] = await Promise.all([
        apiFetch<{ settings: Record<string, string> }>("/api/cms/settings"),
        apiFetch<{ gallery: GalleryItem[] }>("/api/cms/gallery"),
      ]);
      setSettings(sRes.settings);
      setGallery(gRes.gallery);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCms();
  }, []);

  function updateField(key: string, val: string) {
    setSettings((prev) => ({ ...prev, [key]: val }));
  }

  async function saveSettings(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      const res = await apiFetch<{ settings: Record<string, string> }>(
        "/api/cms/settings",
        {
          method: "PUT",
          body: JSON.stringify(settings),
        }
      );
      setSettings(res.settings);
      setToast({
        type: "ok",
        text: "Konten Website Company Profile berhasil diperbarui.",
      });
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menyimpan CMS.",
      });
    } finally {
      setSaving(false);
    }
  }

  function handleFileUpload(file: File | undefined) {
    if (!file) return;
    compressImageFile(file, 1200, 0.8)
      .then((compressed) => setGalImageUrl(compressed))
      .catch(() => setToast({ type: "err", text: "Gagal memproses foto." }));
  }

  async function addGalleryItem(e: FormEvent) {
    e.preventDefault();
    if (!galTitle.trim() || !galImageUrl.trim()) return;
    setAddingGal(true);
    setToast(null);
    try {
      await apiFetch("/api/cms/gallery", {
        method: "POST",
        body: JSON.stringify({
          title: galTitle,
          category: galCategory,
          caption: galCaption,
          image_url: galImageUrl,
        }),
      });
      setGalTitle("");
      setGalCaption("");
      setGalImageUrl("");
      setToast({ type: "ok", text: "Foto galeri berhasil ditambahkan." });
      await loadCms();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menambah galeri.",
      });
    } finally {
      setAddingGal(false);
    }
  }

  async function deleteGalleryItem(id: number) {
    if (!window.confirm("Hapus foto ini dari galeri website?")) return;
    await apiFetch(`/api/cms/gallery/${id}`, { method: "DELETE" });
    setToast({ type: "ok", text: "Foto galeri dihapus." });
    await loadCms();
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Memuat pengaturan konten website...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Kelola Konten Website (CMS)
          </h1>
          <p className="text-sm text-slate-500">
            Ubah teks halaman depan, profil club, visi-misi, kontak, dan galeri
            Company Profile Tirta Sani Gemilang secara dinamis.
          </p>
        </div>
        <button
          type="button"
          onClick={onPreviewWebsite}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-2.5 text-sm font-bold text-cyan-800 hover:bg-cyan-100 cursor-pointer"
        >
          <Globe className="h-4 w-4" />
          Lihat Website Publik
        </button>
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

      {/* Form Konten Utama */}
      <form
        onSubmit={saveSettings}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
      >
        <h2 className="text-base font-bold text-slate-900">
          Identitas, Hero & Profil Club
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Nama Club
            </label>
            <input
              type="text"
              value={settings.club_name || ""}
              onChange={(e) => updateField("club_name", e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Tagline Singkat
            </label>
            <input
              type="text"
              value={settings.tagline || ""}
              onChange={(e) => updateField("tagline", e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-600">
            Banner Pengumuman Atas (Saat Pendaftaran Dibuka — juga dapat dikontrol di menu Pendaftaran Online)
          </label>
          <input
            type="text"
            value={settings.announcement_banner || ""}
            onChange={(e) => updateField("announcement_banner", e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Judul Utama (Hero Title)
            </label>
            <input
              type="text"
              value={settings.hero_title || ""}
              onChange={(e) => updateField("hero_title", e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Teks Tombol CTA Utama
            </label>
            <input
              type="text"
              value={settings.hero_cta_text || ""}
              onChange={(e) => updateField("hero_cta_text", e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-600">
            Deskripsi Hero
          </label>
          <textarea
            rows={2}
            value={settings.hero_subtitle || ""}
            onChange={(e) => updateField("hero_subtitle", e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Judul Tentang Kami
            </label>
            <input
              type="text"
              value={settings.about_title || ""}
              onChange={(e) => updateField("about_title", e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Lokasi Kolam Latihan
            </label>
            <input
              type="text"
              value={settings.pool_location || ""}
              onChange={(e) => updateField("pool_location", e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-600">
            Deskripsi Tentang Kami
          </label>
          <textarea
            rows={3}
            value={settings.about_description || ""}
            onChange={(e) => updateField("about_description", e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Visi Club
            </label>
            <textarea
              rows={2}
              value={settings.vision || ""}
              onChange={(e) => updateField("vision", e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Misi Club (pisahkan tiap poin dengan tanda |)
            </label>
            <textarea
              rows={2}
              value={settings.mission || ""}
              onChange={(e) => updateField("mission", e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Alamat Lengkap
            </label>
            <input
              type="text"
              value={settings.address || ""}
              onChange={(e) => updateField("address", e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              No. WhatsApp (628...)
            </label>
            <input
              type="text"
              value={settings.whatsapp_number || ""}
              onChange={(e) => updateField("whatsapp_number", e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Email & Instagram
            </label>
            <input
              type="text"
              value={settings.email || ""}
              onChange={(e) => updateField("email", e.target.value)}
              placeholder="Email"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-cyan-700 disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving ? "Menyimpan..." : "Simpan Perubahan Website"}
          </button>
        </div>
      </form>

      {/* Galeri Website */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
        <h2 className="text-base font-bold text-slate-900">
          Galeri Dokumentasi & Fasilitas Website
        </h2>

        <form
          onSubmit={addGalleryItem}
          className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <input
            type="text"
            required
            value={galTitle}
            onChange={(e) => setGalTitle(e.target.value)}
            placeholder="Judul dokumentasi..."
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
          />
          <select
            value={galCategory}
            onChange={(e) => setGalCategory(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
          >
            <option value="kegiatan">Kegiatan Latihan</option>
            <option value="kejuaraan">Kejuaraan</option>
            <option value="fasilitas">Fasilitas Kolam</option>
          </select>
          <input
            type="text"
            value={galCaption}
            onChange={(e) => setGalCaption(e.target.value)}
            placeholder="Keterangan singkat..."
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
          />
          <div className="flex items-center gap-2">
            <label className="flex-1 cursor-pointer rounded-xl border border-dashed border-cyan-400 bg-white px-3 py-2 text-center text-xs font-bold text-cyan-700 hover:bg-cyan-50">
              {galImageUrl ? "Foto Dipilih ✓" : "Upload Foto"}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleFileUpload(e.target.files?.[0])}
                className="hidden"
              />
            </label>
            <button
              type="submit"
              disabled={addingGal || !galImageUrl}
              className="inline-flex items-center gap-1 rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-cyan-700 disabled:opacity-50 cursor-pointer"
            >
              <ImagePlus className="h-4 w-4" />
              Tambah
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {gallery.map((g) => (
            <div
              key={g.id}
              className="overflow-hidden rounded-xl border border-slate-200"
            >
              <div className="aspect-video bg-slate-100">
                <img
                  src={g.image_url}
                  alt={g.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex items-start justify-between gap-2 p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {g.title}
                  </p>
                  <p className="text-xs text-slate-500">{g.caption}</p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteGalleryItem(g.id)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  title="Hapus Foto"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
