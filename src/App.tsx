import { useEffect, useState } from "react";
import { Layout, type NavPage } from "./components/Layout";
import { AppAlertProvider } from "./components/ModernAlertProvider";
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
import { CoachProfilePage } from "./pages/CoachProfilePage";
import { ClassesPage } from "./pages/ClassesPage";
import { ParentPortalPage } from "./pages/ParentPortalPage";
import { UsersAdminPage } from "./pages/UsersAdminPage";
import { CoachHonorPage } from "./pages/CoachHonorPage";

type AppView = "website" | "login" | "portal";
type PortalScope = "admin" | "member";

const ADMIN_PORTAL_PATH = "/tsg-sc";
const MEMBER_PORTAL_PATH = "/portal-tsg";

function getPortalScope(pathname: string): PortalScope | null {
  const clean = (pathname.replace(/\/+$/, "") || "/").toLowerCase();
  if (clean === ADMIN_PORTAL_PATH) return "admin";
  if (clean === MEMBER_PORTAL_PATH) return "member";
  return null;
}

function isUserAllowedInScope(user: User | null, scope: PortalScope): boolean {
  if (!user) return false;
  return scope === "admin" ? user.role === "admin" : user.role !== "admin";
}

function AppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [portalScope, setPortalScope] = useState<PortalScope>(
    () => getPortalScope(window.location.pathname) || "member"
  );
  const [view, setView] = useState<AppView>(() =>
    getPortalScope(window.location.pathname) ? "login" : "website"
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
      const scope = getPortalScope(window.location.pathname);
      if (scope) {
        setPortalScope(scope);
        setView(isUserAllowedInScope(user, scope) ? "portal" : "login");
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
        else if (res.user.role === "coach") setPage("coach-attendance");
        const scope = getPortalScope(window.location.pathname);
        if (scope) {
          setPortalScope(scope);
          setView(isUserAllowedInScope(res.user, scope) ? "portal" : "login");
        }
      })
      .catch(() => {
        setUser(null);
        const scope = getPortalScope(window.location.pathname);
        if (scope) {
          setPortalScope(scope);
          setView("login");
        }
      })
      .finally(() => setCheckingAuth(false));
  }, []);

  async function handleLogout() {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    setPage("dashboard");
    const targetPath =
      portalScope === "admin" ? ADMIN_PORTAL_PATH : MEMBER_PORTAL_PATH;
    navigateView("login", targetPath);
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

  // 2. Login Page (/tsg-sc untuk Admin, /portal-tsg untuk Atlet & Pelatih)
  if (view === "login" || !isUserAllowedInScope(user, portalScope)) {
    const targetPath =
      portalScope === "admin" ? ADMIN_PORTAL_PATH : MEMBER_PORTAL_PATH;
    return (
      <LoginPage
        portalMode={portalScope}
        onBackToWebsite={() => navigateView("website", "/")}
        onSuccess={(loggedInUser) => {
          setUser(loggedInUser);
          setPage(
            loggedInUser.role === "parent"
              ? "parent-portal"
              : loggedInUser.role === "coach"
              ? "coach-attendance"
              : "dashboard"
          );
          navigateView("portal", targetPath);
        }}
      />
    );
  }

  if (!user) return null;

  // 3. Portal App (Admin / Pelatih / Orang Tua)
  let safePage: NavPage = page;
  if (user.role === "parent") {
    safePage = "parent-portal";
  } else if (
    user.role === "coach" &&
    (page === "dashboard" ||
      page === "cms" ||
      page === "news" ||
      page === "registrations-settings" ||
      page === "registrations-list" ||
      page === "spp" ||
      page === "coach-honor" ||
      page === "coaches" ||
      page === "users" ||
      page === "classes" ||
      page === "parent-portal")
  ) {
    safePage = "coach-attendance";
  }

  return (
    <Layout
      user={user}
      activePage={safePage}
      onNavigate={setPage}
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
      {(safePage === "registrations-settings" ||
        safePage === "registrations-list") && (
        <RegistrationsAdminPage
          section={
            safePage === "registrations-settings" ? "settings" : "list"
          }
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
      {safePage === "coach-profile" && (
        <CoachProfilePage
          user={user}
          onProfileSaved={(updatedName) =>
            setUser((prev) => (prev ? { ...prev, name: updatedName } : prev))
          }
        />
      )}
      {safePage === "users" && <UsersAdminPage currentUser={user} />}
      {safePage === "classes" && <ClassesPage />}
    </Layout>
  );
}

export function App() {
  return (
    <AppAlertProvider>
      <AppContent />
    </AppAlertProvider>
  );
}

export default App;
