import { Printer, X } from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { formatDateIndo, formatMonthIndo, formatRupiah } from "../lib/format";
import type { SppPayment } from "../types";

interface ReceiptModalProps {
  payment: SppPayment | null;
  onClose: () => void;
}

export function ReceiptModal({ payment, onClose }: ReceiptModalProps) {
  if (!payment) return null;

  const remaining = Math.max(0, payment.amount - payment.paid_amount);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h3 className="text-base font-bold text-slate-900">
            Kuitansi Pembayaran SPP Digital
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-cyan-700 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Cetak Kuitansi
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              aria-label="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div id="printable-receipt" className="p-6 sm:p-8 text-slate-800">
          <div className="flex items-start justify-between border-b-2 border-cyan-600 pb-4">
            <div className="flex items-center gap-3">
              <BrandLogo size="lg" />
              <div>
                <h2 className="font-brand text-base font-extrabold uppercase text-[#153c78]">
                  TIRTA SANI GEMILANG
                </h2>
                <p className="font-brand-sub text-[9px] font-bold uppercase text-slate-500">
                  SWIMMING CLUB
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Bukti Resmi Pembayaran{" "}
                  {payment.bill_type === "cuti" ? "Charge Cuti" : "SPP Bulanan"}
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="inline-block rounded-md bg-cyan-50 px-2.5 py-1 text-xs font-bold text-cyan-800 border border-cyan-200">
                {payment.receipt_no || payment.invoice_no}
              </span>
              <p className="mt-1 text-[11px] text-slate-500">
                Tagihan: {payment.invoice_no}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-y-3 gap-x-4 text-sm">
            <div>
              <p className="text-xs text-slate-500">Nama Siswa</p>
              <p className="font-semibold text-slate-900">{payment.student_name}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">NIA (Nomor Induk Atlet)</p>
              <p className="font-semibold text-slate-900">{payment.nis}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Kategori Kelas</p>
              <p className="font-semibold text-slate-900">{payment.class_name}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Periode SPP</p>
              <p className="font-semibold text-slate-900">
                {formatMonthIndo(payment.billing_month)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Orang Tua / Wali</p>
              <p className="font-medium text-slate-800">{payment.parent_name || "-"}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Metode & Tanggal Bayar</p>
              <p className="font-medium text-slate-800 capitalize">
                {payment.payment_method || "-"} •{" "}
                {payment.paid_at ? formatDateIndo(payment.paid_at) : "-"}
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
            {(payment.discount_amount ?? 0) > 0 && (
              <>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600">
                    {payment.bill_type === "cuti"
                      ? "Tarif Dasar Charge Cuti"
                      : "Tarif Dasar SPP Bulanan"}
                  </span>
                  <span className="font-medium text-slate-700">
                    {formatRupiah(
                      payment.base_amount ||
                        payment.amount + (payment.discount_amount ?? 0)
                    )}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-sm">
                  <span className="text-slate-600">Diskon / Potongan SPP</span>
                  <span className="font-semibold text-amber-700">
                    - {formatRupiah(payment.discount_amount ?? 0)}
                  </span>
                </div>
              </>
            )}
            <div className={`flex items-center justify-between text-sm ${(payment.discount_amount ?? 0) > 0 ? "mt-2 border-t border-slate-200 pt-2" : ""}`}>
              <span className="text-slate-600">
                {(payment.discount_amount ?? 0) > 0
                  ? "Total Tagihan Setelah Diskon"
                  : payment.bill_type === "cuti"
                  ? "Tarif Charge Cuti"
                  : "Tarif SPP Bulanan"}
              </span>
              <span className="font-semibold text-slate-900">
                {formatRupiah(payment.amount)}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="text-slate-600">Jumlah Dibayarkan</span>
              <span className="text-base font-extrabold text-emerald-700">
                {formatRupiah(payment.paid_amount)}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2 text-sm">
              <span className="text-slate-600">Sisa Tagihan</span>
              <span
                className={`font-bold ${
                  remaining === 0 ? "text-emerald-700" : "text-rose-600"
                }`}
              >
                {remaining === 0 ? "Rp 0 (LUNAS)" : formatRupiah(remaining)}
              </span>
            </div>
          </div>

          {payment.notes && (
            <p className="mt-3 text-xs text-slate-500">
              Catatan: <span className="text-slate-700">{payment.notes}</span>
            </p>
          )}

          <div className="mt-8 flex items-end justify-between text-xs text-slate-500">
            <div>
              <p>Dicetak dari sistem Tirta Sani Gemilang</p>
              <p>
                Status:{" "}
                {payment.status === "lunas"
                  ? "LUNAS"
                  : payment.status === "sebagian"
                  ? "CICILAN / SEBAGIAN"
                  : "BELUM LUNAS"}
              </p>
            </div>
            <div className="text-center">
              <p>Pengurus / Admin</p>
              <div className="mt-10 border-t border-slate-300 pt-1 font-semibold text-slate-800">
                {payment.recorded_by_name || "Admin Tirta Sani Gemilang"}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
