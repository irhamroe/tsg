import { useState, type FormEvent } from "react";
import { ArrowLeft, Lock, User as UserIcon } from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { apiFetch, ApiError } from "../lib/api";
import type { User } from "../types";

interface LoginPageProps {
  portalMode: "admin" | "member";
  onSuccess: (user: User) => void;
  onBackToWebsite: () => void;
}

export function LoginPage({
  portalMode,
  onSuccess,
  onBackToWebsite,
}: LoginPageProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const isAdminPortal = portalMode === "admin";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch<{ user: User }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password, portal: portalMode }),
      });
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal login.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-cyan-950 to-blue-950 px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/95 p-7 shadow-2xl backdrop-blur-md sm:p-9">
        <button
          type="button"
          onClick={onBackToWebsite}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-cyan-700 hover:text-cyan-800 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Kembali ke Website Company Profile
        </button>

        <div className="text-center">
          <div className="flex justify-center">
            <BrandLogo size="xl" className="shadow-md border border-slate-100" />
          </div>
          <h1 className="font-brand mt-4 text-xl font-extrabold uppercase text-[#153c78]">
            TIRTA SANI GEMILANG
          </h1>
          <p className="font-brand-sub mt-0.5 text-[10px] font-bold uppercase text-slate-500">
            SWIMMING CLUB
          </p>
          <span
            className={`mt-3 inline-block rounded-lg px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider ${
              isAdminPortal
                ? "bg-indigo-50 text-indigo-800 border border-indigo-200"
                : "bg-sky-50 text-sky-800 border border-sky-200"
            }`}
          >
            {isAdminPortal ? "Portal Admin" : "Portal Atlet & Pelatih"}
          </span>
          <p className="mt-2 text-sm text-slate-600">
            {isAdminPortal
              ? "Masuk khusus Admin Club Renang Tirta Sani Gemilang"
              : "Masuk sebagai Atlet / Orang Tua atau Pelatih"}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
              Username
            </label>
            <div className="relative">
              <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username"
                required
                autoFocus
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-gradient-to-r from-[#153c78] to-[#0097b2] py-2.5 text-sm font-bold text-white shadow-md shadow-cyan-600/25 hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            {loading
              ? "Memproses..."
              : isAdminPortal
              ? "Masuk ke Panel Admin"
              : "Masuk ke Portal"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-500">
          {isAdminPortal
            ? "Gunakan akun Administrator Tirta Sani Gemilang yang terdaftar."
            : "Hubungi Admin Tirta Sani Gemilang apabila lupa username atau password akun Anda."}
        </p>
      </div>
    </div>
  );
}
