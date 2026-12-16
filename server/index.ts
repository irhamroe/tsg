import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";

// Load .env automatically on Node 22+/24 if present
const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile(envPath);
  } catch {
    // ignore malformed or already loaded env
  }
}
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

export function createApp() {
  getDb();

  const app = express();
  app.set("trust proxy", 1);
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
  app.use("/api/dashboard", dashboardRouter);

  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const distDir = path.resolve(currentDir, "..", "dist");
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error("[Server Error]", err);
      res.status(500).json({ error: "Terjadi kesalahan pada server." });
    }
  );

  return app;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3001;
  const host = process.env.HOST || "0.0.0.0";
  const app = createApp();
  app.listen(port, host, () => {
    console.log(
      `Server Club Renang Tirta Sani Gemilang berjalan di http://${host}:${port}`
    );
  });
}
