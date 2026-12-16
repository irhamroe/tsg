import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Globe, ImagePlus, Newspaper, Pencil, Plus, Trash2, X } from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import { compressImageFile } from "../lib/image";
import { formatDateIndo, todayYmd } from "../lib/format";
import type { NewsItem } from "../types";

export function NewsAdminPage({
  onPreviewWebsite,
}: {
  onPreviewWebsite: () => void;
}) {
  const [items, setItems] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<NewsItem | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Prestasi");
  const [publishedDate, setPublishedDate] = useState(todayYmd());
  const [authorName, setAuthorName] = useState("Admin Tirta Sani Gemilang");
  const [excerpt, setExcerpt] = useState("");
  const [content, setContent] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [published, setPublished] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadNews = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ news: NewsItem[] }>("/api/cms/news");
      setItems(res.news);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNews();
  }, [loadNews]);

  function openCreate() {
    setEditing(null);
    setTitle("");
    setCategory("Prestasi");
    setPublishedDate(todayYmd());
    setAuthorName("Admin Tirta Sani Gemilang");
    setExcerpt("");
    setContent("");
    setImageUrl("");
    setPublished(true);
    setModalOpen(true);
  }

  function openEdit(item: NewsItem) {
    setEditing(item);
    setTitle(item.title);
    setCategory(item.category || "Berita");
    setPublishedDate(item.published_date || todayYmd());
    setAuthorName(item.author_name || "Admin Tirta Sani Gemilang");
    setExcerpt(item.excerpt || "");
    setContent(item.content || "");
    setImageUrl(item.image_url || "");
    setPublished(item.published === 1);
    setModalOpen(true);
  }

  function handleCoverUpload(file: File | undefined) {
    if (!file) return;
    compressImageFile(file, 1200, 0.8)
      .then((compressed) => setImageUrl(compressed))
      .catch(() =>
        setToast({ type: "err", text: "Gagal memproses foto sampul." })
      );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      const payload = {
        title,
        category,
        published_date: publishedDate,
        author_name: authorName,
        excerpt,
        content,
        image_url: imageUrl,
        published,
      };
      if (editing) {
        await apiFetch(`/api/cms/news/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setToast({ type: "ok", text: "Berita berhasil diperbarui." });
      } else {
        await apiFetch("/api/cms/news", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setToast({ type: "ok", text: "Berita terbaru berhasil dipublikasikan." });
      }
      setModalOpen(false);
      await loadNews();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menyimpan berita.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: NewsItem) {
    if (!window.confirm(`Hapus berita "${item.title}"?`)) return;
    try {
      await apiFetch(`/api/cms/news/${item.id}`, { method: "DELETE" });
      setToast({ type: "ok", text: "Berita dihapus." });
      await loadNews();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal menghapus berita.",
      });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Berita & Artikel Terbaru
          </h1>
          <p className="text-sm text-slate-500">
            Tambah, edit, dan publikasikan berita club, prestasi lomba, edukasi
            renang, dan pengumuman di website publik.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onPreviewWebsite}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-2.5 text-sm font-bold text-cyan-800 hover:bg-cyan-100 cursor-pointer"
          >
            <Globe className="h-4 w-4" />
            Lihat di Website
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-cyan-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Tulis Berita Baru
          </button>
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

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Memuat daftar berita...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <Newspaper className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-2 text-sm text-slate-500">
            Belum ada berita. Klik tombol <strong>Tulis Berita Baru</strong>{" "}
            untuk membuat artikel pertama.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
            >
              <div className="aspect-video bg-slate-100 relative">
                {item.image_url ? (
                  <img
                    src={item.image_url}
                    alt={item.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-300">
                    <Newspaper className="h-10 w-10" />
                  </div>
                )}
                <span
                  className={`absolute right-3 top-3 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    item.published === 1
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-700 text-white"
                  }`}
                >
                  {item.published === 1 ? "Tayang" : "Draft"}
                </span>
              </div>

              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="rounded-full bg-cyan-50 px-2.5 py-0.5 font-bold text-cyan-700">
                      {item.category}
                    </span>
                    <span className="text-slate-400">
                      {formatDateIndo(item.published_date)}
                    </span>
                  </div>
                  <h3 className="mt-2.5 line-clamp-2 text-base font-extrabold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-600">
                    {item.excerpt}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="truncate text-[11px] font-medium text-slate-400">
                    {item.author_name}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      title="Hapus Berita"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Tulis / Edit Berita */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? "Edit Berita" : "Tulis Berita Terbaru"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Judul Berita *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Atlet Tirta Sani Gemilang Raih Medali Emas..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold outline-none focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Kategori
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  >
                    <option value="Prestasi">Prestasi</option>
                    <option value="Edukasi">Edukasi</option>
                    <option value="Pengumuman">Pengumuman</option>
                    <option value="Event">Event</option>
                    <option value="Berita">Berita</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Tanggal Terbit
                  </label>
                  <input
                    type="date"
                    value={publishedDate}
                    onChange={(e) => setPublishedDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Penulis
                  </label>
                  <input
                    type="text"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Foto Sampul Berita (Upload Foto atau Tempel URL)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://... atau upload file di samping"
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                  <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-cyan-400 bg-cyan-50 px-4 py-2 text-xs font-bold text-cyan-800 hover:bg-cyan-100">
                    <ImagePlus className="h-4 w-4" />
                    Upload Foto
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleCoverUpload(e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                </div>
                {imageUrl && (
                  <img
                    src={imageUrl}
                    alt="Preview sampul"
                    className="mt-2 h-32 w-full rounded-xl border border-slate-200 object-cover"
                  />
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Ringkasan Singkat (Opsional — otomatis diambil dari isi jika
                  kosong)
                </label>
                <input
                  type="text"
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  placeholder="Ringkasan 1-2 kalimat yang tampil di kartu berita..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Isi Berita Lengkap *
                </label>
                <textarea
                  rows={6}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Tulis isi artikel atau berita lengkap di sini..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm leading-relaxed outline-none focus:border-cyan-500"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-cyan-600"
                />
                Langsung tayangkan di Website Publik
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-cyan-600 px-5 py-2 text-sm font-bold text-white hover:bg-cyan-700 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? "Menyimpan..." : "Simpan Berita"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
