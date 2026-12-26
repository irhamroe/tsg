import "./env.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { getDb } from "./db.js";
import authRouter from "./routes/auth.js";
import classesRouter from "./routes/classes.js";
import studentsRouter from "./routes/students.js";
import coachesRouter from "./routes/coaches.js";
import attendanceRouter from "./routes/attendance.js";
import sppRouter from "./routes/spp.js";
import dashboardRouter from "./routes/dashboard.js";
import publicRouter from "./routes/public.js";
import registrationsRouter from "./routes/registrations.js";
import schedulesRouter from "./routes/schedules.js";
import reportsRouter from "./routes/reports.js";
import competitionsRouter from "./routes/competitions.js";
import parentRouter from "./routes/parent.js";
import usersRouter from "./routes/users.js";
import honorRouter from "./routes/honor.js";

function errorHandler(
  err: Error,
  _req: express.Request,
  res: express.Response,
  _next: express.NextFunction
) {
  console.error("[Server Error]", err);
  res.status(500).json({ error: "Terjadi kesalahan pada server." });
}

export function createApp(options?: {
  skipStatic?: boolean;
  skipErrorHandler?: boolean;
}) {
  getDb();

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader(
      "Permissions-Policy",
      "camera=(self), microphone=(), geolocation=()"
    );
    next();
  });
  app.use(express.json({ limit: "10mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, app: "Tirta Sani Gemilang" });
  });

  app.use("/api", publicRouter);
  app.use("/api", registrationsRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/classes", classesRouter);
  app.use("/api/students", studentsRouter);
  app.use("/api/coaches", coachesRouter);
  app.use("/api/schedules", schedulesRouter);
  app.use("/api/attendance", attendanceRouter);
  app.use("/api/spp", sppRouter);
  app.use("/api/reports", reportsRouter);
  app.use("/api/competitions", competitionsRouter);
  app.use("/api/parent", parentRouter);
  app.use("/api/users", usersRouter);
  app.use("/api/honor", honorRouter);
  app.use("/api/dashboard", dashboardRouter);

  if (!options?.skipStatic) {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const distDir = path.resolve(currentDir, "..", "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get(/^(?!\/api).*/, (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  if (!options?.skipErrorHandler) {
    app.use(errorHandler);
  }

  return app;
}

const isTestRun = process.env.TSG_NO_AUTOSTART === "1";
const isPm2 = process.env.pm_id !== undefined;
const currentFile = fileURLToPath(import.meta.url);
const isDirectRun =
  !isTestRun &&
  (isPm2 ||
    (Boolean(process.argv[1]) &&
      path.resolve(process.argv[1]) === currentFile));

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || "0.0.0.0";
  const isDev =
    process.env.NODE_ENV !== "production" &&
    !currentFile.includes(`${path.sep}dist-server${path.sep}`);

  const start = async () => {
    if (isDev) {
      const app = createApp({ skipStatic: true, skipErrorHandler: true });
      const { createServer: createViteServer } = await import("vite");
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false },
        appType: "spa",
      });
      app.use(vite.middlewares);
      app.use(errorHandler);
      app.listen(port, host, () => {
        console.log(
          `Server Club Renang Tirta Sani Gemilang (dev) berjalan di http://${host}:${port}`
        );
      });
    } else {
      const app = createApp();
      app.listen(port, host, () => {
        console.log(
          `Server Club Renang Tirta Sani Gemilang berjalan di http://${host}:${port}`
        );
      });
    }
  };

  start().catch((err) => {
    console.error("[Startup Error]", err);
    process.exit(1);
  });
}
