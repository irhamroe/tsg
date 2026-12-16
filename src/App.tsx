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

type AppView = "website" | "login" | "portal";

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [view, setView] = useState<AppView>("website");
  const [page, setPage] = useState<NavPage>("dashboard");

  useEffect(() => {
    apiFetch<{ user: User }>("/api/auth/me")
      .then((res) => {
        setUser(res.user);
        if (res.user.role === "parent") setPage("parent-portal");
      })
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  async function handleLogout() {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    setPage("dashboard");
    setView("website");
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

  // 1. Public Company Profile Website
  if (view === "website") {
    return (
      <CompanyProfilePage
        user={user}
        onOpenPortal={() => {
          if (user) {
            setPage(user.role === "parent" ? "parent-portal" : "dashboard");
            setView("portal");
          } else {
            setView("login");
          }
        }}
      />
    );
  }

  // 2. Login Page
  if (view === "login" || !user) {
    return (
      <LoginPage
        onBackToWebsite={() => setView("website")}
        onSuccess={(loggedInUser) => {
          setUser(loggedInUser);
          setPage(
            loggedInUser.role === "parent" ? "parent-portal" : "dashboard"
          );
          setView("portal");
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
      page === "coaches" ||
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
      onViewWebsite={() => setView("website")}
      onLogout={handleLogout}
    >
      {safePage === "parent-portal" && <ParentPortalPage />}
      {safePage === "dashboard" && (
        <DashboardPage user={user} onNavigate={setPage} />
      )}
      {safePage === "cms" && (
        <CmsSettingsPage onPreviewWebsite={() => setView("website")} />
      )}
      {safePage === "news" && (
        <NewsAdminPage onPreviewWebsite={() => setView("website")} />
      )}
      {safePage === "registrations" && (
        <RegistrationsAdminPage onPreviewWebsite={() => setView("website")} />
      )}
      {safePage === "schedules" && <SchedulesPage user={user} />}
      {safePage === "student-attendance" && <StudentAttendancePage />}
      {safePage === "coach-attendance" && <CoachAttendancePage user={user} />}
      {safePage === "spp" && <SppPaymentPage />}
      {safePage === "reports" && <ReportsPage user={user} />}
      {safePage === "competitions" && <CompetitionsPage user={user} />}
      {safePage === "students" && <StudentsPage user={user} />}
      {safePage === "coaches" && <CoachesPage />}
      {safePage === "classes" && <ClassesPage />}
    </Layout>
  );
}

export default App;
