import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  FilePlus2,
  MessageCircle,
  Printer,
  RotateCcw,
  Search,
  Wallet,
  X,
} from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import {
  currentYm,
  formatMonthIndo,
  formatRupiah,
  normalizeWaPhone,
} from "../lib/format";
import type { SppPayment, SwimClass } from "../types";
import { SppBadge } from "../components/StatusBadge";
import { ReceiptModal } from "../components/ReceiptModal";
import { useAppAlert } from "../components/ModernAlertProvider";

interface SppSummary {
  total_bills: number;
  total_amount: number;
  total_paid: number;
  total_outstanding: number;
  lunas_count: number;
  sebagian_count: number;
  belum_lunas_count: number;
}

export function SppPaymentPage() {
  const { setToast, confirmDialog } = useAppAlert();
  const [month, setMonth] = useState(currentYm());
  const [statusFilter, setStatusFilter] = useState("all");
  const [classFilter, setClassFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [classes, setClasses] = useState<SwimClass[]>([]);
  const [payments, setPayments] = useState<SppPayment[]>([]);
  const [summary, setSummary] = useState<SppSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const [payModalItem, setPayModalItem] = useState<SppPayment | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("tunai");
  const [payNotes, setPayNotes] = useState("");
  const [submittingPay, setSubmittingPay] = useState(false);
  const [receiptItem, setReceiptItem] = useState<SppPayment | null>(null);

  useEffect(() => {
    apiFetch<{ classes: SwimClass[] }>("/api/classes")
      .then((res) => setClasses(res.classes))
      .catch(() => {});
  }, []);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        month,
        status: statusFilter,
        class_id: classFilter,
        q: search,
      });
      const res = await apiFetch<{
        summary: SppSummary;
        payments: SppPayment[];
      }>(`/api/spp?${qs.toString()}`);
      setPayments(res.payments);
      setSummary(res.summary);
    } finally {
      setLoading(false);
    }
  }, [month, statusFilter, classFilter, search]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  async function handleGenerateBills() {
    setGenerating(true);
    setToast(null);
    try {
      const res = await apiFetch<{
        created_count: number;
        skipped_count: number;
      }>("/api/spp/generate", {
        method: "POST",
        body: JSON.stringify({
          billing_month: month,
          class_id: classFilter === "all" ? "all" : Number(classFilter),
        }),
      });
      setToast({
        type: "ok",
        text: `Tagihan ${formatMonthIndo(month)}: ${res.created_count} tagihan baru dibuat (otomatis memperhitungkan Charge Cuti), ${res.skipped_count} sudah ada.`,
      });
      await loadPayments();
    } catch (err) {
      setToast({
        type: "err",
        text:
          err instanceof ApiError ? err.message : "Gagal membuat tagihan SPP.",
      });
    } finally {
      setGenerating(false);
    }
  }

  function openPayModal(item: SppPayment) {
    const remaining = Math.max(0, item.amount - item.paid_amount);
    setPayModalItem(item);
    setPayAmount(String(remaining));
    setPayMethod("tunai");
    setPayNotes(item.notes || "");
  }

  async function submitPayment(e: FormEvent) {
    e.preventDefault();
    if (!payModalItem) return;
    setSubmittingPay(true);
    setToast(null);
    try {
      const res = await apiFetch<{ payment: SppPayment }>(
        `/api/spp/${payModalItem.id}/pay`,
        {
          method: "POST",
          body: JSON.stringify({
            pay_amount: Number(payAmount),
            payment_method: payMethod,
            notes: payNotes,
          }),
        }
      );
      setPayModalItem(null);
      setToast({
        type: "ok",
        text: `Pembayaran SPP ${res.payment.student_name} dikonfirmasi & kuitansi digital siap.`,
      });
      setReceiptItem(res.payment);
      await loadPayments();
    } catch (err) {
      setToast({
        type: "err",
        text:
          err instanceof ApiError
            ? err.message
            : "Gagal mencatat pembayaran.",
      });
    } finally {
      setSubmittingPay(false);
    }
  }

  async function handleResetPayment(item: SppPayment) {
    const confirmed = await confirmDialog({
      title: "Reset Pembayaran SPP",
      message: `Batalkan dan reset status pembayaran SPP untuk ${item.student_name}?`,
      confirmLabel: "Ya, Reset",
      variant: "warning",
    });
    if (!confirmed) return;
    try {
      await apiFetch(`/api/spp/${item.id}/reset`, { method: "POST" });
      setToast({ type: "ok", text: "Pembayaran berhasil direset." });
      await loadPayments();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof ApiError ? err.message : "Gagal mereset tagihan.",
      });
    }
  }

  function buildWhatsAppUrl(item: SppPayment): string {
    const phone = normalizeWaPhone(item.parent_phone);
    const labelType = item.bill_type === "cuti" ? "Charge Cuti" : "SPP Bulanan";
    const msg =
      item.status === "lunas"
        ? `Halo Bapak/Ibu ${item.parent_name || "Wali"}, terima kasih telah melunasi ${labelType} Club Renang Tirta Sani Gemilang untuk ${item.student_name} (${item.class_name}) periode ${formatMonthIndo(item.billing_month)} sebesar ${formatRupiah(item.paid_amount)}. No. Kuitansi: ${item.receipt_no || item.invoice_no}.`
        : `Halo Bapak/Ibu ${item.parent_name || "Wali"}, mengingatkan tagihan ${labelType} Club Renang Tirta Sani Gemilang untuk ${item.student_name} (${item.class_name}) periode ${formatMonthIndo(item.billing_month)} sebesar ${formatRupiah(item.amount - item.paid_amount)} (No. Invoice: ${item.invoice_no}). Terima kasih.`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Manajemen Tagihan & Pembayaran SPP
          </h1>
          <p className="text-sm text-slate-500">
            Tagihan bulanan, pengelolaan charge cuti per kelas, kuitansi digital,
            dan pengiriman notifikasi WhatsApp.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGenerateBills}
          disabled={generating}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
        >
          <FilePlus2 className="h-4 w-4" />
          {generating
            ? "Membuat Tagihan..."
            : `Generate Tagihan ${formatMonthIndo(month)}`}
        </button>
      </div>

      {summary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 p-5 text-white shadow-xs">
            <Wallet
              aria-hidden="true"
              className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
            />
            <div className="relative flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
                Total Tagihan ({summary.total_bills} Atlet)
              </span>
              <div className="rounded-xl border border-white/20 bg-white/15 p-2">
                <Wallet className="h-4.5 w-4.5 text-white" aria-hidden="true" />
              </div>
            </div>
            <p className="relative mt-3 text-2xl font-extrabold">
              {formatRupiah(summary.total_amount)}
            </p>
            <p className="relative mt-1 text-xs font-medium text-blue-100">
              Periode {formatMonthIndo(month)}
            </p>
          </div>

          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-700 to-emerald-800 p-5 text-white shadow-xs">
            <Banknote
              aria-hidden="true"
              className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
            />
            <div className="relative flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                Pendapatan Terkumpul
              </span>
              <div className="rounded-xl border border-white/20 bg-white/15 p-2">
                <Banknote className="h-4.5 w-4.5 text-white" aria-hidden="true" />
              </div>
            </div>
            <p className="relative mt-3 text-2xl font-extrabold">
              {formatRupiah(summary.total_paid)}
            </p>
            <p className="relative mt-1 text-xs font-medium text-emerald-100">
              Sudah terbayar lunas & cicilan
            </p>
          </div>

          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-orange-700 to-amber-700 p-5 text-white shadow-xs">
            <AlertCircle
              aria-hidden="true"
              className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
            />
            <div className="relative flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-100">
                Sisa Tunggakan
              </span>
              <div className="rounded-xl border border-white/20 bg-white/15 p-2">
                <AlertCircle className="h-4.5 w-4.5 text-white" aria-hidden="true" />
              </div>
            </div>
            <p className="relative mt-3 text-2xl font-extrabold">
              {formatRupiah(summary.total_outstanding)}
            </p>
            <p className="relative mt-1 text-xs font-medium text-amber-100">
              Menunggu pelunasan tagihan
            </p>
          </div>

          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600 to-purple-700 p-5 text-white shadow-xs">
            <CheckCircle2
              aria-hidden="true"
              className="pointer-events-none absolute -right-3 -bottom-3 h-24 w-24 text-white/10"
            />
            <div className="relative flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-violet-100">
                Status Tagihan
              </span>
              <div className="rounded-xl border border-white/20 bg-white/15 p-2">
                <CheckCircle2 className="h-4.5 w-4.5 text-white" aria-hidden="true" />
              </div>
            </div>
            <p className="relative mt-3 text-2xl font-extrabold">
              {summary.lunas_count} Lunas
            </p>
            <p className="relative mt-1 text-xs font-medium text-violet-100">
              {summary.sebagian_count} Sebagian • {summary.belum_lunas_count} Belum Lunas
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-500">
            Periode Bulan
          </label>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-500">
            Status Pembayaran
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
          >
            <option value="all">Semua Status</option>
            <option value="belum_lunas">Belum Lunas</option>
            <option value="sebagian">Sebagian / Cicilan</option>
            <option value="lunas">Lunas</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-500">
            Kategori Kelas
          </label>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
          >
            <option value="all">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-500">
            Cari Siswa / Invoice
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nama, NIA, INV..."
              className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-cyan-500"
            />
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Invoice / Kuitansi</th>
              <th className="px-4 py-3">Siswa</th>
              <th className="px-4 py-3">Kelas & Jenis</th>
              <th className="px-4 py-3 text-right">Tagihan</th>
              <th className="px-4 py-3 text-right">Terbayar</th>
              <th className="px-4 py-3 text-center">Status</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-500">
                  Memuat data tagihan SPP...
                </td>
              </tr>
            ) : payments.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-500">
                  Belum ada tagihan SPP untuk periode {formatMonthIndo(month)}.
                </td>
              </tr>
            ) : (
              payments.map((item) => {
                const remaining = Math.max(0, item.amount - item.paid_amount);
                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs font-bold text-slate-800">
                        {item.invoice_no}
                      </p>
                      {item.receipt_no && (
                        <p className="font-mono text-[11px] text-emerald-700">
                          {item.receipt_no}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">
                        {item.student_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.nis} • Wali: {item.parent_name || "-"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-cyan-50 px-2 py-0.5 text-xs font-semibold text-cyan-700">
                        {item.class_name}
                      </span>
                      {item.bill_type === "cuti" && (
                        <span className="ml-1.5 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          Charge Cuti
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatRupiah(item.amount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <p className="font-bold text-emerald-700">
                        {formatRupiah(item.paid_amount)}
                      </p>
                      {remaining > 0 && item.paid_amount > 0 && (
                        <p className="text-[11px] text-rose-600">
                          Sisa {formatRupiah(remaining)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <SppBadge status={item.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {item.status !== "lunas" && (
                          <button
                            type="button"
                            onClick={() => openPayModal(item)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            <Banknote className="h-3.5 w-3.5" />
                            Konfirmasi
                          </button>
                        )}
                        {item.paid_amount > 0 && (
                          <button
                            type="button"
                            onClick={() => setReceiptItem(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            title="Cetak Kuitansi Digital"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Kuitansi
                          </button>
                        )}
                        {item.parent_phone && (
                          <a
                            href={buildWhatsAppUrl(item)}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                            title="Kirim Notifikasi / Kuitansi via WhatsApp"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </a>
                        )}
                        {item.paid_amount > 0 && (
                          <button
                            type="button"
                            onClick={() => handleResetPayment(item)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            title="Reset Pembayaran"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {payModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Konfirmasi Pembayaran SPP
              </h3>
              <button
                type="button"
                onClick={() => setPayModalItem(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={submitPayment} className="mt-4 space-y-4">
              <div className="rounded-xl bg-slate-50 p-3.5 text-sm">
                <p className="font-bold text-slate-900">
                  {payModalItem.student_name}
                </p>
                <p className="text-xs text-slate-500">
                  {payModalItem.class_name} •{" "}
                  {formatMonthIndo(payModalItem.billing_month)}
                </p>
                <div className="mt-2 flex justify-between text-xs">
                  <span>Sisa Tagihan:</span>
                  <span className="font-bold text-rose-600">
                    {formatRupiah(
                      Math.max(0, payModalItem.amount - payModalItem.paid_amount)
                    )}
                  </span>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Nominal Bayar (Rp)
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(
                    1,
                    payModalItem.amount - payModalItem.paid_amount
                  )}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Metode Pembayaran
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500"
                >
                  <option value="tunai">Tunai / Cash</option>
                  <option value="transfer">Transfer Bank</option>
                  <option value="qris">QRIS</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Misal: Transfer BCA a.n. Orang Tua"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayModalItem(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingPay}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {submittingPay ? "Memproses..." : "Konfirmasi & Kuitansi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ReceiptModal
        payment={receiptItem}
        onClose={() => setReceiptItem(null)}
      />
    </div>
  );
}
