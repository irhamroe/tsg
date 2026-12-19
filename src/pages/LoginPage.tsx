import { useState, type FormEvent } from "react";
import { ArrowLeft, Lock, User as UserIcon } from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { InlineAlert } from "../components/ModernAlertProvider";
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
    <div className="tsg-portal relative flex min-h-screen items-center justify-center bg-[#f7f6f6] px-4 py-10">
      <div className="w-full max-w-md rounded-lg border border-[#e0e0df] bg-white p-7 sm:p-9">
        <button
          type="button"
          onClick={onBackToWebsite}
          className="mb-6 inline-flex items-center gap-1.5 rounded-full border border-[#e0e0df] bg-[#f7f6f6] px-3.5 py-1.5 text-xs font-medium text-[#494949] transition hover:bg-[#ececeb] hover:text-[#201f20] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Kembali ke Website
        </button>

        <div className="text-center">
          <div className="flex justify-center">
            <BrandLogo size="xl" className="border border-[#e0e0df]" />
          </div>
          <h1 className="font-brand mt-4 text-xl font-extrabold uppercase text-[#201f20]">
            TIRTA SANI GEMILANG
          </h1>
          <p className="font-brand-sub mt-0.5 text-[10px] font-bold uppercase text-[#606060]">
            SWIMMING CLUB
          </p>
          <span
            className={`mt-3 inline-block rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-wider ${
              isAdminPortal
                ? "border-[#2e5bff]/30 bg-[#eef2ff] text-[#2e5bff]"
                : "border-[#e0e0df] bg-[#f7f6f6] text-[#201f20]"
            }`}
          >
            {isAdminPortal ? "Portal Admin" : "Portal Atlet & Pelatih"}
          </span>
          <p className="mt-2.5 text-sm text-[#494949]">
            {isAdminPortal
              ? "Masuk khusus Admin Club Renang Tirta Sani Gemilang"
              : "Masuk sebagai Atlet / Orang Tua atau Pelatih"}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {error && <InlineAlert variant="error" message={error} />}

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#606060]">
              Username
            </label>
            <div className="relative">
              <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#606060]" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username"
                required
                autoFocus
                className="w-full rounded-lg border border-[#e0e0df] bg-[#f7f6f6] py-2.5 pl-10 pr-4 text-sm text-[#201f20] outline-none focus:border-[#2e5bff] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#606060]">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#606060]" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                required
                className="w-full rounded-lg border border-[#e0e0df] bg-[#f7f6f6] py-2.5 pl-10 pr-4 text-sm text-[#201f20] outline-none focus:border-[#2e5bff] focus:bg-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="min-h-11 w-full rounded-full bg-[#2e5bff] py-2.5 text-sm font-semibold text-[#fcfcfd] transition hover:bg-[#1f4ae6] disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2e5bff]"
          >
            {loading
              ? "Memproses..."
              : isAdminPortal
              ? "Masuk ke Panel Admin"
              : "Masuk ke Portal"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#606060]">
          {isAdminPortal
            ? "Gunakan akun Administrator Tirta Sani Gemilang yang terdaftar."
            : "Hubungi Admin Tirta Sani Gemilang apabila lupa username atau password akun Anda."}
        </p>
      </div>
    </div>
  );
}
