import { useEffect, useState } from "react";
import { Layout, type NavPage } from "./components/Layout";
import { apiFetch } from "./lib/api";
import type { User } from "./types";
import { CompanyProfilePage } from "./pages/CompanyProfilePage";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { CmsSettingsPage } from "./pages/CmsSettingsPage";
import { NewsAdminPage } from "./pages/NewsAdminPage";
import { RegistrationsAdminPage } from "./pages/RegistrationsAdminPage";
import { SchedulesPage } from "./pages/SchedulesPage";
import { StudentAttendancePage } from "./pages/StudentAttendancePage";
import { CoachAttendancePage } from "./pages/CoachAttendancePage";
import { SppPaymentPage } from "./pages/SppPaymentPage";
import { ReportsPage } from "./pages/ReportsPage";
import { CompetitionsPage } from "./pages/CompetitionsPage";
import { StudentsPage } from "./pages/StudentsPage";
import { CoachesPage } from "./pages/CoachesPage";
import { ClassesPage } from "./pages/ClassesPage";
import { ParentPortalPage } from "./pages/ParentPortalPage";
import { UsersAdminPage } from "./pages/UsersAdminPage";
import { CoachHonorPage } from "./pages/CoachHonorPage";

type AppView = "website" | "login" | "portal";

const PORTAL_PATH = "/portal-tsg";

function isPortalPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, "") || "/";
  return clean.toLowerCase() === PORTAL_PATH;
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [view, setView] = useState<AppView>(() =>
    isPortalPath(window.location.pathname) ? "login" : "website"
  );
  const [page, setPage] = useState<NavPage>("dashboard");

  function navigateView(nextView: AppView, urlPath?: string) {
    setView(nextView);
    if (urlPath && window.location.pathname !== urlPath) {
      window.history.pushState({}, "", urlPath);
    }
  }

  useEffect(() => {
    const onPopState = () => {
      if (isPortalPath(window.location.pathname)) {
        setView(user ? "portal" : "login");
      } else {
        setView("website");
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [user]);

  useEffect(() => {
    apiFetch<{ user: User }>("/api/auth/me")
      .then((res) => {
        setUser(res.user);
        if (res.user.role === "parent") setPage("parent-portal");
        if (isPortalPath(window.location.pathname)) {
          setView("portal");
        }
      })
      .catch(() => {
        setUser(null);
        if (isPortalPath(window.location.pathname)) {
          setView("login");
        }
      })
      .finally(() => setCheckingAuth(false));
  }, []);

  async function handleLogout() {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    setPage("dashboard");
    navigateView("login", PORTAL_PATH);
  }

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-cyan-600 border-t-transparent" />
          <p className="mt-3 text-sm font-medium text-slate-600">
            Memuat Tirta Sani Gemilang...
          </p>
        </div>
      </div>
    );
  }

  // 1. Public Company Profile Website (tanpa tombol login/portal)
  if (view === "website") {
    return (
      <CompanyProfilePage
        initialSection={
          window.location.pathname.replace(/\/+$/, "").toLowerCase() ===
          "/pendaftaran"
            ? "pendaftaran"
            : "beranda"
        }
      />
    );
  }

  // 2. Login Page (khusus /portal-tsg)
  if (view === "login" || !user) {
    return (
      <LoginPage
        onBackToWebsite={() => navigateView("website", "/")}
        onSuccess={(loggedInUser) => {
          setUser(loggedInUser);
          setPage(
            loggedInUser.role === "parent" ? "parent-portal" : "dashboard"
          );
          navigateView("portal", PORTAL_PATH);
        }}
      />
    );
  }

  // 3. Portal App (Admin / Pelatih / Orang Tua)
  let safePage: NavPage = page;
  if (user.role === "parent") {
    safePage = "parent-portal";
  } else if (
    user.role === "coach" &&
    (page === "cms" ||
      page === "news" ||
      page === "registrations" ||
      page === "spp" ||
      page === "coach-honor" ||
      page === "coaches" ||
      page === "users" ||
      page === "classes" ||
      page === "parent-portal")
  ) {
    safePage = "dashboard";
  }

  return (
    <Layout
      user={user}
      activePage={safePage}
      onNavigate={setPage}
      onViewWebsite={() => navigateView("website", "/")}
      onLogout={handleLogout}
    >
      {safePage === "parent-portal" && <ParentPortalPage />}
      {safePage === "dashboard" && (
        <DashboardPage user={user} onNavigate={setPage} />
      )}
      {safePage === "cms" && (
        <CmsSettingsPage onPreviewWebsite={() => navigateView("website", "/")} />
      )}
      {safePage === "news" && (
        <NewsAdminPage onPreviewWebsite={() => navigateView("website", "/")} />
      )}
      {safePage === "registrations" && (
        <RegistrationsAdminPage
          onPreviewWebsite={() => navigateView("website", "/")}
        />
      )}
      {safePage === "schedules" && <SchedulesPage user={user} />}
      {safePage === "student-attendance" && <StudentAttendancePage />}
      {safePage === "coach-attendance" && <CoachAttendancePage user={user} />}
      {safePage === "spp" && <SppPaymentPage />}
      {safePage === "coach-honor" && <CoachHonorPage />}
      {safePage === "reports" && <ReportsPage user={user} />}
      {safePage === "competitions" && <CompetitionsPage user={user} />}
      {safePage === "students" && <StudentsPage user={user} />}
      {safePage === "coaches" && <CoachesPage />}
      {safePage === "users" && <UsersAdminPage currentUser={user} />}
      {safePage === "classes" && <ClassesPage />}
    </Layout>
  );
}

export default App;
