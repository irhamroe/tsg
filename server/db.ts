import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { hashPassword } from "./auth.js";
import { EXCEL_ATHLETES, EXCEL_COACHES } from "./excelRosterData.js";

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dbPath =
    process.env.TSG_DB_PATH ||
    path.resolve(process.cwd(), "data", "tsg.db");

  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  initSchema(db);
  migrateLegacyTables(db);
  seedIfEmpty(db);
  seedExtendedModules(db);

  dbInstance = db;
  return db;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

export function normalizeLoginUsernameFromNis(nis: string): string {
  return nis
    .replace(/^REG-?/i, "")
    .replace(/-/g, "")
    .replace(/\s+/g, "")
    .trim()
    .toLowerCase();
}

export function ensureUniqueUsername(db: DatabaseSync, base: string): string {
  const cleanBase = base.trim().toLowerCase() || "atlet";
  const findUser = db.prepare("SELECT id FROM users WHERE username = ?");
  if (!findUser.get(cleanBase)) return cleanBase;
  let suffix = 2;
  while (findUser.get(`${cleanBase}${suffix}`)) {
    suffix += 1;
  }
  return `${cleanBase}${suffix}`;
}

export function createStudentLoginIfMissing(
  db: DatabaseSync,
  studentId: number,
  nis: string,
  name: string,
  defaultPassword = "123456"
): { username: string; created: boolean } {
  const existing = db
    .prepare(
      "SELECT username FROM users WHERE student_id = ? AND role = 'parent' LIMIT 1"
    )
    .get(studentId) as { username: string } | undefined;
  if (existing) {
    return { username: existing.username, created: false };
  }

  const baseUsername = normalizeLoginUsernameFromNis(nis) || `atlet${studentId}`;
  const username = ensureUniqueUsername(db, baseUsername);

  db.prepare(
    `INSERT INTO users (username, password_hash, role, name, coach_id, student_id, active)
     VALUES (?, ?, 'parent', ?, NULL, ?, 1)`
  ).run(username, hashPassword(defaultPassword), name.trim() || username, studentId);

  return { username, created: true };
}

export function backfillDecemberStudentLogins(db: DatabaseSync): number {
  const rows = db
    .prepare(
      `SELECT DISTINCT s.id AS student_id, s.nis, s.name, r.reg_no
       FROM students s
       LEFT JOIN registrations r ON r.converted_student_id = s.id
       WHERE NOT EXISTS (
         SELECT 1 FROM users u WHERE u.student_id = s.id AND u.role = 'parent'
       )
       AND (
         (
           r.id IS NOT NULL
           AND r.status = 'diterima'
           AND (
             strftime('%Y-%m', r.created_at) = '2026-12'
             OR strftime('%Y-%m', s.join_date) = '2026-12'
             OR UPPER(r.reg_no) LIKE 'REG-2612%'
             OR strftime('%Y-%m', r.created_at) = strftime('%Y', 'now', 'localtime') || '-12'
           )
         )
         OR (
           s.active = 1
           AND (
             strftime('%Y-%m', s.join_date) = '2026-12'
             OR strftime('%Y-%m', s.join_date) = strftime('%Y', 'now', 'localtime') || '-12'
           )
         )
       )`
    )
    .all() as Array<{
    student_id: number;
    nis: string;
    name: string;
    reg_no: string | null;
  }>;

  let createdCount = 0;
  for (const row of rows) {
    const sourceCode = (row.nis || row.reg_no || "").trim();
    const res = createStudentLoginIfMissing(
      db,
      row.student_id,
      sourceCode,
      row.name,
      "123456"
    );
    if (res.created) createdCount += 1;
  }
  return createdCount;
}

function hasColumn(db: DatabaseSync, table: string, col: string): boolean {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{
    name: string;
  }>;
  return rows.some((r) => r.name === col);
}

function addColumnIfMissing(
  db: DatabaseSync,
  table: string,
  col: string,
  definition: string
): void {
  if (!hasColumn(db, table, col)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${definition};`);
  }
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS site_gallery (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'kegiatan',
      caption TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS site_news (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Berita',
      excerpt TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      author_name TEXT NOT NULL DEFAULT 'Admin Tirta Sani Gemilang',
      published_date TEXT NOT NULL DEFAULT (date('now', 'localtime')),
      published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      category TEXT NOT NULL DEFAULT 'pemula',
      description TEXT NOT NULL DEFAULT '',
      schedule_info TEXT NOT NULL DEFAULT '',
      sessions_per_week INTEGER NOT NULL DEFAULT 3,
      monthly_fee INTEGER NOT NULL,
      leave_fee INTEGER NOT NULL DEFAULT 50000,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS coaches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      specialty TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT '',
      birth_place TEXT NOT NULL DEFAULT '',
      birth_date TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      assigned_class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      photo_data TEXT NOT NULL DEFAULT '',
      session_rate INTEGER NOT NULL DEFAULT 100000,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nis TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      nickname TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL CHECK(gender IN ('L', 'P')) DEFAULT 'L',
      birth_place TEXT NOT NULL DEFAULT '',
      birth_date TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      school_origin TEXT NOT NULL DEFAULT '',
      school_grade TEXT NOT NULL DEFAULT '',
      shirt_size TEXT NOT NULL DEFAULT '',
      has_swimming_course TEXT NOT NULL DEFAULT '',
      student_photo TEXT NOT NULL DEFAULT '',
      parent_name TEXT NOT NULL DEFAULT '',
      parent_phone TEXT NOT NULL DEFAULT '',
      class_id INTEGER NOT NULL REFERENCES classes(id),
      learning_period TEXT NOT NULL DEFAULT 'Periode 2 / 2026',
      level_name TEXT NOT NULL DEFAULT 'Pemula 1',
      training_location TEXT NOT NULL DEFAULT '',
      membership_status TEXT NOT NULL DEFAULT 'aktif' CHECK(membership_status IN ('aktif', 'cuti', 'nonaktif')),
      join_date TEXT NOT NULL DEFAULT (date('now', 'localtime')),
      active INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'coach', 'parent')),
      name TEXT NOT NULL,
      coach_id INTEGER REFERENCES coaches(id) ON DELETE SET NULL,
      student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      coach_id INTEGER REFERENCES coaches(id) ON DELETE SET NULL,
      day_of_week TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT 'Kolam Renang Tirta Sani',
      notes TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS student_leaves (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      start_month TEXT NOT NULL,
      end_month TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      leave_fee INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'aktif' CHECK(status IN ('aktif', 'selesai')),
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS student_class_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      from_class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      to_class_id INTEGER NOT NULL REFERENCES classes(id),
      from_level TEXT NOT NULL DEFAULT '',
      to_level TEXT NOT NULL DEFAULT '',
      effective_date TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS student_attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id),
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('hadir', 'izin', 'sakit', 'alpha')),
      notes TEXT NOT NULL DEFAULT '',
      recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(student_id, date)
    );

    CREATE TABLE IF NOT EXISTS coach_attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      coach_id INTEGER NOT NULL REFERENCES coaches(id) ON DELETE CASCADE,
      class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      location TEXT NOT NULL DEFAULT 'Kolam Renang Tirta Sani',
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('hadir', 'izin', 'sakit', 'alpha')),
      check_in_time TEXT NOT NULL DEFAULT '',
      check_out_time TEXT NOT NULL DEFAULT '',
      session_topic TEXT NOT NULL DEFAULT '',
      photo_data TEXT NOT NULL DEFAULT '',
      check_out_photo_data TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS spp_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_no TEXT UNIQUE NOT NULL,
      receipt_no TEXT UNIQUE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id),
      billing_month TEXT NOT NULL,
      bill_type TEXT NOT NULL DEFAULT 'reguler' CHECK(bill_type IN ('reguler', 'cuti')),
      base_amount INTEGER NOT NULL DEFAULT 0,
      discount_amount INTEGER NOT NULL DEFAULT 0,
      amount INTEGER NOT NULL,
      paid_amount INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('belum_lunas', 'sebagian', 'lunas')) DEFAULT 'belum_lunas',
      payment_method TEXT NOT NULL DEFAULT '',
      paid_at TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(student_id, billing_month)
    );

    CREATE TABLE IF NOT EXISTS student_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id),
      coach_id INTEGER REFERENCES coaches(id) ON DELETE SET NULL,
      report_type TEXT NOT NULL CHECK(report_type IN ('kenaikan_level', 'perpindahan_prestasi')),
      period TEXT NOT NULL,
      test_date TEXT NOT NULL,
      current_level TEXT NOT NULL DEFAULT '',
      target_level TEXT NOT NULL DEFAULT '',
      score_breathing INTEGER NOT NULL DEFAULT 0,
      score_kick INTEGER NOT NULL DEFAULT 0,
      score_stroke INTEGER NOT NULL DEFAULT 0,
      score_endurance INTEGER NOT NULL DEFAULT 0,
      score_discipline INTEGER NOT NULL DEFAULT 0,
      result TEXT NOT NULL CHECK(result IN ('lulus', 'belum_lulus', 'rekomendasi_prestasi')),
      coach_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS competitions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      competition_name TEXT NOT NULL,
      competition_date TEXT NOT NULL,
      stroke TEXT NOT NULL,
      distance_m INTEGER NOT NULL,
      pool_length_m INTEGER NOT NULL DEFAULT 25,
      time_seconds REAL NOT NULL,
      limit_seconds REAL,
      placement TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reg_no TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      nickname TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL CHECK(gender IN ('L', 'P')) DEFAULT 'L',
      birth_place TEXT NOT NULL DEFAULT '',
      birth_date TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      school_origin TEXT NOT NULL DEFAULT '',
      school_grade TEXT NOT NULL DEFAULT '',
      shirt_size TEXT NOT NULL DEFAULT '',
      has_swimming_course TEXT NOT NULL DEFAULT '',
      training_location TEXT NOT NULL DEFAULT '',
      student_photo TEXT NOT NULL DEFAULT '',
      desired_class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      parent_name TEXT NOT NULL,
      parent_phone TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'baru' CHECK(status IN ('baru', 'diproses', 'diterima', 'ditolak')),
      admin_notes TEXT NOT NULL DEFAULT '',
      converted_student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS registration_locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      quota INTEGER,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS coach_honorariums (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      coach_id INTEGER NOT NULL REFERENCES coaches(id) ON DELETE CASCADE,
      period_month TEXT NOT NULL,
      sessions_count INTEGER NOT NULL DEFAULT 0,
      rate_per_session INTEGER NOT NULL DEFAULT 100000,
      bonus INTEGER NOT NULL DEFAULT 0,
      kord_pemula INTEGER NOT NULL DEFAULT 0,
      kord_prestasi INTEGER NOT NULL DEFAULT 0,
      pendamping_fisik_prestasi INTEGER NOT NULL DEFAULT 0,
      konsumsi_sabtu_minggu INTEGER NOT NULL DEFAULT 0,
      deduction INTEGER NOT NULL DEFAULT 0,
      total_amount INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('draft', 'dibayar')) DEFAULT 'draft',
      paid_at TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(coach_id, period_month)
    );
  `);
}

function migrateLegacyTables(db: DatabaseSync): void {
  // Add new columns to existing databases created before v2
  addColumnIfMissing(db, "classes", "category", "TEXT NOT NULL DEFAULT 'pemula'");
  addColumnIfMissing(db, "classes", "sessions_per_week", "INTEGER NOT NULL DEFAULT 3");
  addColumnIfMissing(db, "classes", "leave_fee", "INTEGER NOT NULL DEFAULT 50000");

  addColumnIfMissing(db, "students", "learning_period", "TEXT NOT NULL DEFAULT 'Periode 2 / 2026'");
  addColumnIfMissing(db, "students", "level_name", "TEXT NOT NULL DEFAULT 'Pemula 1'");
  addColumnIfMissing(db, "students", "training_location", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "students", "nickname", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "students", "birth_place", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "students", "address", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "students", "school_origin", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "students", "school_grade", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "students", "shirt_size", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "students", "has_swimming_course", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "students", "student_photo", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "students", "membership_status", "TEXT NOT NULL DEFAULT 'aktif'");

  addColumnIfMissing(db, "coach_attendance", "class_id", "INTEGER");
  addColumnIfMissing(db, "coach_attendance", "location", "TEXT NOT NULL DEFAULT 'Kolam Renang Tirta Sani'");
  addColumnIfMissing(db, "coach_attendance", "photo_data", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "coach_attendance", "check_out_time", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "coach_attendance", "check_out_photo_data", "TEXT NOT NULL DEFAULT ''");

  addColumnIfMissing(db, "spp_payments", "bill_type", "TEXT NOT NULL DEFAULT 'reguler'");
  addColumnIfMissing(db, "spp_payments", "base_amount", "INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing(db, "spp_payments", "discount_amount", "INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing(db, "registrations", "has_swimming_course", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "registrations", "training_location", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "registrations", "student_photo", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "coaches", "session_rate", "INTEGER NOT NULL DEFAULT 100000");
  addColumnIfMissing(db, "coaches", "photo_data", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "coaches", "gender", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "coaches", "birth_place", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "coaches", "birth_date", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "coaches", "address", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "coach_honorariums", "kord_pemula", "INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing(db, "coach_honorariums", "kord_prestasi", "INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing(db, "coach_honorariums", "pendamping_fisik_prestasi", "INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing(db, "coach_honorariums", "konsumsi_sabtu_minggu", "INTEGER NOT NULL DEFAULT 0");

  // Rebuild users table if it lacks student_id or 'parent' role constraint
  const userSqlRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'")
    .get() as { sql?: string } | undefined;

  if (userSqlRow?.sql && (!userSqlRow.sql.includes("'parent'") || !hasColumn(db, "users", "student_id"))) {
    db.exec("PRAGMA foreign_keys = OFF;");
    db.exec("BEGIN");
    try {
      db.exec(`
        CREATE TABLE users_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('admin', 'coach', 'parent')),
          name TEXT NOT NULL,
          coach_id INTEGER REFERENCES coaches(id) ON DELETE SET NULL,
          student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
          active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );
        INSERT INTO users_new (id, username, password_hash, role, name, coach_id, active, created_at)
        SELECT id, username, password_hash, role, name, coach_id, active, created_at FROM users;
        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
      `);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    } finally {
      db.exec("PRAGMA foreign_keys = ON;");
    }
  }

  // Rebuild coach_attendance table to drop legacy UNIQUE(coach_id, date) constraint
  // so coaches can record multiple sessions in a single day across different locations.
  const coachAttSqlRow = db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE type='table' AND name='coach_attendance'"
    )
    .get() as { sql?: string } | undefined;

  if (
    coachAttSqlRow?.sql &&
    /UNIQUE\s*\(\s*coach_id\s*,\s*date\s*\)/i.test(coachAttSqlRow.sql)
  ) {
    db.exec("PRAGMA foreign_keys = OFF;");
    db.exec("BEGIN");
    try {
      db.exec(`
        CREATE TABLE coach_attendance_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          coach_id INTEGER NOT NULL REFERENCES coaches(id) ON DELETE CASCADE,
          class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
          location TEXT NOT NULL DEFAULT 'Kolam Renang Tirta Sani',
          date TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('hadir', 'izin', 'sakit', 'alpha')),
          check_in_time TEXT NOT NULL DEFAULT '',
          check_out_time TEXT NOT NULL DEFAULT '',
          session_topic TEXT NOT NULL DEFAULT '',
          photo_data TEXT NOT NULL DEFAULT '',
          check_out_photo_data TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
          updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );
        INSERT INTO coach_attendance_new (
          id, coach_id, class_id, location, date, status,
          check_in_time, check_out_time, session_topic,
          photo_data, check_out_photo_data, notes, recorded_by, updated_at
        )
        SELECT
          id, coach_id, class_id, location, date, status,
          check_in_time, check_out_time, session_topic,
          photo_data, check_out_photo_data, notes, recorded_by, updated_at
        FROM coach_attendance;
        DROP TABLE coach_attendance;
        ALTER TABLE coach_attendance_new RENAME TO coach_attendance;
        CREATE INDEX IF NOT EXISTS idx_coach_attendance_coach_date
          ON coach_attendance(coach_id, date);
      `);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    } finally {
      db.exec("PRAGMA foreign_keys = ON;");
    }
  }
}

function insertExcelRoster(
  db: DatabaseSync,
  cPemulaId: number,
  cPrestasiId: number
): void {
  const insertCoach = db.prepare(
    "INSERT INTO coaches (code, name, phone, specialty, assigned_class_id) VALUES (?, ?, '', ?, ?)"
  );
  const insertUser = db.prepare(
    "INSERT INTO users (username, password_hash, role, name, coach_id, student_id) VALUES (?, ?, ?, ?, ?, ?)"
  );
  const insertStudent = db.prepare(
    `INSERT INTO students
     (nis, name, gender, birth_date, parent_name, parent_phone, class_id,
      learning_period, level_name, training_location, membership_status, join_date)
     VALUES (?, ?, 'L', '', '', '', ?, 'Periode 2027', ?, ?, 'aktif', '2027-01-01')`
  );

  // Cache password hash per distinct seed password so batch seeding 188 accounts completes in <100ms.
  const hashCache = new Map<string, string>();
  const getSeedHash = (pw: string) => {
    let hashed = hashCache.get(pw);
    if (!hashed) {
      hashed = hashPassword(pw);
      hashCache.set(pw, hashed);
    }
    return hashed;
  };

  let firstCoachId: number | null = null;
  let secondCoachId: number | null = null;

  EXCEL_COACHES.forEach((c, idx) => {
    const isPrestasiCoach = idx < 4;
    const assignedClassId = isPrestasiCoach ? cPrestasiId : cPemulaId;
    const specialty = isPrestasiCoach
      ? "Pembinaan Kelas Prestasi"
      : "Pembinaan Kelas Pemula";
    const coachId = Number(
      insertCoach.run(c.code, c.name, specialty, assignedClassId)
        .lastInsertRowid
    );
    if (idx === 0) firstCoachId = coachId;
    if (idx === 1) secondCoachId = coachId;

    insertUser.run(
      c.username,
      getSeedHash(c.password),
      "coach",
      c.name,
      coachId,
      null
    );
  });

  EXCEL_ATHLETES.forEach((a, idx) => {
    const nis = `2027-${String(idx + 1).padStart(3, "0")}`;
    const classId = a.category === "prestasi" ? cPrestasiId : cPemulaId;
    const levelName = a.category === "prestasi" ? "Prestasi" : "Pemula";
    const sid = Number(
      insertStudent.run(
        nis,
        a.name,
        classId,
        levelName,
        a.training_location
      ).lastInsertRowid
    );

    insertUser.run(
      a.username,
      getSeedHash(a.password),
      "parent",
      a.name,
      null,
      sid
    );
  });

  if (firstCoachId) {
    db.prepare(
      "UPDATE schedules SET coach_id = ? WHERE class_id = ? AND coach_id IS NULL"
    ).run(firstCoachId, cPrestasiId);
    db.prepare(
      "UPDATE schedules SET coach_id = ? WHERE class_id = ? AND coach_id IS NULL"
    ).run(secondCoachId || firstCoachId, cPemulaId);
  }
}

function seedIfEmpty(db: DatabaseSync): void {
  const countRow = db.prepare("SELECT COUNT(*) as cnt FROM users").get() as {
    cnt: number;
  };
  if (countRow.cnt > 0) return;

  db.exec("BEGIN");
  try {
    const insertClass = db.prepare(
      "INSERT INTO classes (name, category, description, schedule_info, sessions_per_week, monthly_fee, leave_fee) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    const cPemula = Number(
      insertClass.run(
        "Pemula",
        "pemula",
        "Pengenalan air, pernapasan, dan teknik dasar renang (3x pertemuan per minggu) dengan evaluasi kenaikan level.",
        "Jumat, Sabtu & Minggu — Tlogomas & Tirta Buana Cakti",
        3,
        250000,
        50000
      ).lastInsertRowid
    );
    const cPrestasi = Number(
      insertClass.run(
        "Prestasi",
        "prestasi",
        "Pembinaan atlet kejuaraan daerah & nasional, latihan intensif start, flip turn, kecepatan, dan pemantauan limit waktu.",
        "Senin, Selasa, Kamis, Jumat, Sabtu & Minggu — Tirta Buana Cakti",
        6,
        500000,
        100000
      ).lastInsertRowid
    );

    db.prepare(
      "INSERT INTO users (username, password_hash, role, name, coach_id, student_id) VALUES (?, ?, 'admin', ?, NULL, NULL)"
    ).run("admin", hashPassword("admin123"), "Admin Tirta Sani Gemilang");

    insertExcelRoster(db, cPemula, cPrestasi);

    db.prepare(
      "INSERT OR REPLACE INTO site_settings (key, value) VALUES ('excel_roster_2027_v1', '1')"
    ).run();

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

function seedExtendedModules(db: DatabaseSync): void {
  // 1. Site Settings (CMS Company Profile)
  const hasClubName = db
    .prepare("SELECT value FROM site_settings WHERE key = 'club_name'")
    .get() as { value: string } | undefined;

  if (!hasClubName) {
    const defaults: Record<string, string> = {
      club_name: "Tirta Sani Gemilang",
      tagline: "Mencetak Perenang Tangguh, Berkarakter, dan Berprestasi",
      hero_title: "Wujudkan Potensi Renang Terbaik Bersama Tirta Sani Gemilang",
      hero_subtitle:
        "Program pembinaan renang terstruktur mulai dari kelas Pemula (3x/minggu) hingga pembinaan atlet Prestasi dengan sistem pemantauan kehadiran, rapor digital, dan grafik performa modern.",
      hero_cta_text: "",
      about_title: "Tentang Club Renang Tirta Sani Gemilang",
      about_description:
        "Tirta Sani Gemilang adalah klub renang pembinaan usia dini hingga atlet prestasi yang mengedepankan teknik renang yang benar, keamanan di air, kedisiplinan latihan, serta transparansi perkembangan atlet kepada orang tua.",
      vision:
        "Menjadi klub renang unggulan yang melahirkan atlet berprestasi di tingkat daerah dan nasional dengan karakter sportif.",
      mission:
        "Menyelenggarakan kurikulum latihan berjenjang dari pemula hingga prestasi|Menyediakan pelatih bersertifikat dan evaluasi berkala berbasis rapor digital|Membangun komunikasi transparan dengan orang tua melalui sistem informasi terpadu",
      address:
        "Kolam Renang Taman Rekreasi Tlogomas (Jl. Baiduri Pandan No.17, Tlogomas, Kota Malang) & Kolam Renang Tirta Buana Çakti (Pusdik Arhanud, Ds. Pendem, Kec. Junrejo, Kota Batu)",
      pool_location:
        "Kolam Renang Taman Rekreasi Tlogomas (Kota Malang) & Kolam Renang Tirta Buana Çakti (Pusdik Arhanud, Kota Batu)",
      whatsapp_number: "6281234567890",
      email: "admin@tirtasanigemilang.id",
      instagram: "@tirtasanigemilang.swim",
      announcement_banner:
        "Pendaftaran Siswa Baru Periode 2026/2027 Dibuka! Tersedia Kelas Pemula & Kelas Prestasi.",
    };
    const stmt = db.prepare(
      "INSERT OR IGNORE INTO site_settings (key, value) VALUES (?, ?)"
    );
    for (const [k, v] of Object.entries(defaults)) {
      stmt.run(k, v);
    }
  }

  // Update legacy default club_name if unchanged
  db.prepare(
    "UPDATE site_settings SET value = 'Tirta Sani Gemilang' WHERE key = 'club_name' AND value = 'Club Renang Tirta Sani Gemilang'"
  ).run();

  // 1b. Registration Form Settings (idempotent for existing DBs)
  const regDefaults: Record<string, string> = {
    registration_open: "1",
    registration_min_age: "15",
    registration_max_age: "",
    announcement_banner_enabled: "1",
    announcement_banner_closed:
      "Pendaftaran Siswa Baru Saat Ini Belum Dibuka. Nantikan informasi pembukaan periode berikutnya!",
    registration_title: "Formulir Pendaftaran",
    registration_subtitle:
      "Lengkapi data peserta dan orang tua/wali di bawah ini untuk bergabung dengan Club Renang Tirta Sani Gemilang.",
    registration_shirt_sizes:
      "XS Anak,S Anak,M Anak,L Anak,XL Anak,S Dewasa,M Dewasa,L Dewasa,XL Dewasa",
    registration_success_message:
      "Terima kasih! Formulir pendaftaran Anda telah kami terima. Admin Tirta Sani Gemilang akan segera menghubungi Anda melalui WhatsApp.",
    registration_closed_message:
      "Pendaftaran siswa baru saat ini belum dibuka. Silakan pantau pengumuman di website atau hubungi Admin melalui WhatsApp untuk informasi jadwal gelombang berikutnya.",
    registration_payment_instruction:
      "Silahkan melakukan pembayaran biaya pendaftaran ke :",
    registration_payment_bank_name: "Bank BNI",
    registration_payment_bank_logo: "/logo-bni.png",
    registration_payment_account_number: "0584903201",
    registration_payment_account_holder: "Ahmad Muhajir",
    registration_payment_accounts: JSON.stringify([
      {
        bank_name: "Bank BNI",
        bank_logo: "/logo-bni.png",
        account_number: "0584903201",
        account_holder: "Ahmad Muhajir",
      },
    ]),
    registration_payment_fee_amount: "150000",
    registration_payment_shirt_fee: "0",
    registration_payment_whatsapp: "",
  };
  const insRegSet = db.prepare(
    "INSERT OR IGNORE INTO site_settings (key, value) VALUES (?, ?)"
  );
  for (const [k, v] of Object.entries(regDefaults)) {
    insRegSet.run(k, v);
  }

  // 1c. Registration Locations & Quotas (seed default 2 pool locations if empty)
  const locCnt = db
    .prepare("SELECT COUNT(*) as cnt FROM registration_locations")
    .get() as { cnt: number };
  if (locCnt.cnt === 0) {
    const insLoc = db.prepare(
      "INSERT INTO registration_locations (name, address, quota, active) VALUES (?, ?, ?, 1)"
    );
    insLoc.run(
      "Kolam Renang Tlogomas",
      "Jl. Baiduri Pandan No.17, Tlogomas, Kota Malang",
      30
    );
    insLoc.run(
      "Kolam Renang Tirta Buana Cakti",
      "Pusdik Arhanud, Ds. Pendem, Kec. Junrejo, Kota Batu",
      30
    );
  }

  // 2. Site Gallery
  const galCnt = db
    .prepare("SELECT COUNT(*) as cnt FROM site_gallery")
    .get() as { cnt: number };
  if (galCnt.cnt === 0) {
    const insGal = db.prepare(
      "INSERT INTO site_gallery (title, category, caption, image_url) VALUES (?, ?, ?, ?)"
    );
    insGal.run(
      "Latihan Rutin Kelas Prestasi",
      "kegiatan",
      "Sesi drill kecepatan dan teknik flip turn bersama Coach Budi Santoso.",
      "https://images.unsplash.com/photo-1530549387789-4c1017266635?auto=format&fit=crop&w=900&q=80"
    );
    insGal.run(
      "Kejuaraan Renang Antar Perkumpulan Jatim",
      "kejuaraan",
      "Atlet Tirta Sani Gemilang berhasil membawa pulang 4 medali emas dan 3 perak.",
      "https://images.unsplash.com/photo-1519315901367-f34ff9154487?auto=format&fit=crop&w=900&q=80"
    );
    insGal.run(
      "Kelas Pemula & Pengenalan Air",
      "fasilitas",
      "Kolam latihan standar aman dan bersih khusus pembinaan teknik dasar anak.",
      "https://images.unsplash.com/photo-1576610616656-d3aa5d1f4534?auto=format&fit=crop&w=900&q=80"
    );
  }

  // 2b. Site News (Berita Terbaru)
  const newsCnt = db
    .prepare("SELECT COUNT(*) as cnt FROM site_news")
    .get() as { cnt: number };
  if (newsCnt.cnt === 0) {
    const insNews = db.prepare(
      `INSERT INTO site_news (title, category, excerpt, content, image_url, author_name, published_date, published)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
    );
    insNews.run(
      "Atlet Tirta Sani Gemilang Borong Medali di Piala Walikota Swim Fest 2026",
      "Prestasi",
      "Kontingen atlet muda Tirta Sani Gemilang berhasil meraih Juara 1 nomor 50m Gaya Bebas serta memecahkan Personal Best dan limit kejuaraan.",
      "Kabar membanggakan datang dari arena Piala Walikota Swim Fest 2026. Atlet binaan Club Renang Tirta Sani Gemilang tampil impresif di berbagai nomor perlombaan.\n\nRaka Mahendra berhasil meraih Juara 1 pada nomor 50m Gaya Bebas dengan catatan waktu 33,25 detik, melampaui standar limit 34,00 detik sekaligus mencatatkan Personal Best terbarunya. Sementara Nabila Putri Azzahra juga sukses mengamankan podium pertama di kategori putri.\n\nPelatih Kepala Budi Santoso, S.Pd menyampaikan bahwa capaian ini merupakan hasil konsistensi latihan 6 kali seminggu, disiplin kehadiran, serta evaluasi rutin berbasis grafik performa atlet.",
      "https://images.unsplash.com/photo-1519315901367-f34ff9154487?auto=format&fit=crop&w=900&q=80",
      "Pengurus Tirta Sani Gemilang",
      "2026-11-12"
    );
    insNews.run(
      "Tips Mengatasi Rasa Takut Air pada Anak Pemula Sebelum Masuk Kelas Renang",
      "Edukasi",
      "Pendekatan bertahap dan menyenangkan sangat penting agar anak merasa aman saat pertama kali belajar berenang di kolam.",
      "Banyak orang tua khawatir saat melihat anak masih takut masuk ke kolam renang. Padahal, rasa takut air adalah hal yang sangat wajar pada tahap awal pengenalan.\n\nDi kelas Pemula Tirta Sani Gemilang (3x pertemuan per minggu), pelatih kami menerapkan metode bertahap: dimulai dari adaptasi duduk di tepi kolam, meniup gelembung udara (bubbling), melatih tendangan kaki, hingga meluncur dengan penuh percaya diri.\n\nKunci utamanya adalah kesabaran, dukungan positif dari orang tua, dan suasana latihan yang ceria namun tetap disiplin mengutamakan water safety.",
      "https://images.unsplash.com/photo-1576610616656-d3aa5d1f4534?auto=format&fit=crop&w=900&q=80",
      "Coach Sari Wulandari",
      "2026-11-28"
    );
    insNews.run(
      "Jadwal Tes Kenaikan Level & Rapor Digital Periode Akhir Tahun 2026",
      "Pengumuman",
      "Seluruh siswa kelas Pemula dan Reguler akan mengikuti evaluasi kenaikan level akhir periode dengan rapor digital yang dapat dipantau orang tua.",
      "Diberitahukan kepada seluruh orang tua/wali siswa Club Renang Tirta Sani Gemilang bahwa Tes Kenaikan Level Akhir Periode 2026 akan dilaksanakan pada minggu ketiga bulan ini sesuai jadwal kelas masing-masing.\n\nPenilaian mencakup 5 aspek utama: teknik pernapasan, tendangan kaki (kick), koordinasi gaya (stroke), daya tahan, serta kedisiplinan latihan.\n\nHasil evaluasi dan rekomendasi kenaikan level atau perpindahan menuju kelas Prestasi akan langsung tersedia dalam bentuk Rapor Digital di Portal Orang Tua.",
      "https://images.unsplash.com/photo-1530549387789-4c1017266635?auto=format&fit=crop&w=900&q=80",
      "Admin Tirta Sani Gemilang",
      "2026-12-05"
    );
  }

  // 3. One-time migration: replace previous sample roster with official 2027 Excel roster
  const excelRosterMigrated = db
    .prepare("SELECT value FROM site_settings WHERE key = 'excel_roster_2027_v1'")
    .get() as { value: string } | undefined;

  if (!excelRosterMigrated) {
    const pemulaClass = db
      .prepare("SELECT id FROM classes WHERE LOWER(name) LIKE '%pemula%' LIMIT 1")
      .get() as { id: number } | undefined;
    const prestasiClass = db
      .prepare("SELECT id FROM classes WHERE LOWER(name) LIKE '%prestasi%' LIMIT 1")
      .get() as { id: number } | undefined;

    if (pemulaClass && prestasiClass) {
      db.exec("BEGIN");
      try {
        db.exec(`
          DELETE FROM competitions;
          DELETE FROM student_reports;
          DELETE FROM spp_payments;
          DELETE FROM student_attendance;
          DELETE FROM coach_attendance;
          DELETE FROM student_leaves;
          DELETE FROM student_class_history;
          DELETE FROM coach_honorariums;
          DELETE FROM users WHERE role IN ('coach', 'parent');
          DELETE FROM coaches;
          DELETE FROM students;
        `);

        insertExcelRoster(db, pemulaClass.id, prestasiClass.id);

        db.prepare(
          "INSERT OR REPLACE INTO site_settings (key, value) VALUES ('excel_roster_2027_v1', '1')"
        ).run();
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    }
  }

  // 4. Schedules (Resmi Tirta Sani Gemilang — 2 Lokasi Kolam)
  const schedMigrated = db
    .prepare("SELECT value FROM site_settings WHERE key = 'schedules_official_v1'")
    .get() as { value: string } | undefined;

  if (!schedMigrated) {
    const classes = db.prepare("SELECT id, name FROM classes").all() as Array<{
      id: number;
      name: string;
    }>;
    const coaches = db.prepare("SELECT id, name FROM coaches").all() as Array<{
      id: number;
      name: string;
    }>;
    const findClass = (n: string) =>
      classes.find((c) => c.name.toLowerCase().includes(n))?.id;
    const cPemula = findClass("pemula");
    const cPrestasi = findClass("prestasi");
    const coachPrestasi = coaches[0]?.id ?? null;
    const coachPemula = coaches[1]?.id ?? coachPrestasi;

    db.exec("BEGIN");
    try {
      db.exec("DELETE FROM schedules;");

      const insSched = db.prepare(
        `INSERT INTO schedules (class_id, coach_id, day_of_week, start_time, end_time, location, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );

      // KELAS PEMULA — Kolam Renang Tlogomas
      if (cPemula) {
        insSched.run(cPemula, coachPemula, "Jumat", "15:00", "17:00", "Kolam Renang Tlogomas", "Jl. Baiduri Pandan No.17, Tlogomas, Kota Malang");
        insSched.run(cPemula, coachPemula, "Sabtu", "15:00", "17:00", "Kolam Renang Tlogomas", "Jl. Baiduri Pandan No.17, Tlogomas, Kota Malang");
        insSched.run(cPemula, coachPemula, "Minggu", "07:30", "09:30", "Kolam Renang Tlogomas", "Jl. Baiduri Pandan No.17, Tlogomas, Kota Malang");

        // KELAS PEMULA — Kolam Renang Tirta Buana Cakti
        insSched.run(cPemula, coachPemula, "Jumat", "15:00", "17:00", "Kolam Renang Tirta Buana Cakti", "Pusdik Arhanud, Ds. Pendem, Kec. Junrejo, Kota Batu");
        insSched.run(cPemula, coachPemula, "Sabtu", "07:30", "09:30", "Kolam Renang Tirta Buana Cakti", "Pusdik Arhanud, Ds. Pendem, Kec. Junrejo, Kota Batu");
        insSched.run(cPemula, coachPemula, "Minggu", "07:30", "09:30", "Kolam Renang Tirta Buana Cakti", "Pusdik Arhanud, Ds. Pendem, Kec. Junrejo, Kota Batu");

        db.prepare("UPDATE classes SET schedule_info = ? WHERE id = ?").run(
          "Jumat, Sabtu & Minggu — Tlogomas & Tirta Buana Cakti",
          cPemula
        );
      }

      // KELAS PRESTASI — Kolam Renang Tirta Buana Cakti
      if (cPrestasi) {
        insSched.run(cPrestasi, coachPrestasi, "Senin", "16:00", "18:00", "Kolam Renang Tirta Buana Cakti", "Pusdik Arhanud, Ds. Pendem, Kec. Junrejo, Kota Batu");
        insSched.run(cPrestasi, coachPrestasi, "Selasa", "16:00", "18:00", "Kolam Renang Tirta Buana Cakti", "Pusdik Arhanud, Ds. Pendem, Kec. Junrejo, Kota Batu");
        insSched.run(cPrestasi, coachPrestasi, "Kamis", "16:00", "18:00", "Kolam Renang Tirta Buana Cakti", "Pusdik Arhanud, Ds. Pendem, Kec. Junrejo, Kota Batu");
        insSched.run(cPrestasi, coachPrestasi, "Jumat", "15:30", "17:30", "Kolam Renang Tirta Buana Cakti", "Pusdik Arhanud, Ds. Pendem, Kec. Junrejo, Kota Batu");
        insSched.run(cPrestasi, coachPrestasi, "Sabtu", "14:00", "17:30", "Kolam Renang Tirta Buana Cakti", "Pusdik Arhanud, Ds. Pendem, Kec. Junrejo, Kota Batu");
        insSched.run(cPrestasi, coachPrestasi, "Minggu", "14:00", "17:30", "Kolam Renang Tirta Buana Cakti", "Pusdik Arhanud, Ds. Pendem, Kec. Junrejo, Kota Batu");

        db.prepare("UPDATE classes SET schedule_info = ? WHERE id = ?").run(
          "Senin, Selasa, Kamis, Jumat, Sabtu & Minggu — Tirta Buana Cakti",
          cPrestasi
        );
      }

      // Update default pool_location & address if still using placeholder
      db.prepare(
        `UPDATE site_settings
         SET value = 'Kolam Renang Taman Rekreasi Tlogomas (Kota Malang) & Kolam Renang Tirta Buana Çakti (Pusdik Arhanud, Kota Batu)'
         WHERE key = 'pool_location' AND value LIKE '%Kolam Renang Tirta Sani%'`
      ).run();
      db.prepare(
        `UPDATE site_settings
         SET value = 'Kolam Renang Taman Rekreasi Tlogomas (Jl. Baiduri Pandan No.17, Tlogomas, Kota Malang) & Kolam Renang Tirta Buana Çakti (Pusdik Arhanud, Ds. Pendem, Kec. Junrejo, Kota Batu)'
         WHERE key = 'address' AND value LIKE '%Jl. Raya Tirta Sani%'`
      ).run();

      db.prepare(
        "INSERT OR REPLACE INTO site_settings (key, value) VALUES ('schedules_official_v1', '1')"
      ).run();

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }

  // 4b. Keep only 2 classes: Pemula & Prestasi (one-time migration for existing DBs)
  const twoClassesMigrated = db
    .prepare("SELECT value FROM site_settings WHERE key = 'classes_two_only_v1'")
    .get() as { value: string } | undefined;

  if (!twoClassesMigrated) {
    const pemulaRow = db
      .prepare("SELECT id FROM classes WHERE LOWER(name) LIKE '%pemula%' LIMIT 1")
      .get() as { id: number } | undefined;
    const prestasiRow = db
      .prepare("SELECT id FROM classes WHERE LOWER(name) LIKE '%prestasi%' LIMIT 1")
      .get() as { id: number } | undefined;

    if (pemulaRow && prestasiRow) {
      db.exec("BEGIN");
      try {
        const keepIds = `${pemulaRow.id},${prestasiRow.id}`;
        db.exec(`UPDATE students SET class_id = ${pemulaRow.id} WHERE class_id NOT IN (${keepIds});`);
        db.exec(`UPDATE coaches SET assigned_class_id = ${pemulaRow.id} WHERE assigned_class_id IS NOT NULL AND assigned_class_id NOT IN (${keepIds});`);
        db.exec(`UPDATE student_attendance SET class_id = ${pemulaRow.id} WHERE class_id NOT IN (${keepIds});`);
        db.exec(`UPDATE coach_attendance SET class_id = ${pemulaRow.id} WHERE class_id IS NOT NULL AND class_id NOT IN (${keepIds});`);
        db.exec(`UPDATE spp_payments SET class_id = ${pemulaRow.id} WHERE class_id NOT IN (${keepIds});`);
        db.exec(`UPDATE student_reports SET class_id = ${pemulaRow.id} WHERE class_id NOT IN (${keepIds});`);
        db.exec(`UPDATE student_class_history SET from_class_id = ${pemulaRow.id} WHERE from_class_id IS NOT NULL AND from_class_id NOT IN (${keepIds});`);
        db.exec(`UPDATE student_class_history SET to_class_id = ${pemulaRow.id} WHERE to_class_id NOT IN (${keepIds});`);
        db.exec(`UPDATE registrations SET desired_class_id = ${pemulaRow.id} WHERE desired_class_id IS NOT NULL AND desired_class_id NOT IN (${keepIds});`);
        db.exec(`DELETE FROM schedules WHERE class_id NOT IN (${keepIds});`);
        db.exec(`DELETE FROM classes WHERE id NOT IN (${keepIds});`);
        db.prepare(
          `UPDATE site_settings
           SET value = 'Pendaftaran Siswa Baru Periode 2026/2027 Dibuka! Tersedia Kelas Pemula & Kelas Prestasi.'
           WHERE key = 'announcement_banner' AND value LIKE '%Reguler%'`
        ).run();
        db.prepare(
          "INSERT OR REPLACE INTO site_settings (key, value) VALUES ('classes_two_only_v1', '1')"
        ).run();
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    }
  }

  // 4c. Remove 'TSG-' / 'REG-' prefix from existing student NIA values (one-time migration)
  const niaMigrated = db
    .prepare("SELECT value FROM site_settings WHERE key = 'nia_no_prefix_v1'")
    .get() as { value: string } | undefined;

  if (!niaMigrated) {
    const prefixedStudents = db
      .prepare(
        "SELECT id, nis FROM students WHERE UPPER(nis) LIKE 'TSG%' OR UPPER(nis) LIKE 'REG%'"
      )
      .all() as Array<{ id: number; nis: string }>;

    db.exec("BEGIN");
    try {
      const findCollision = db.prepare("SELECT id FROM students WHERE nis = ? AND id != ?");
      const updateNis = db.prepare("UPDATE students SET nis = ? WHERE id = ?");

      for (const row of prefixedStudents) {
        const cleaned = row.nis.replace(/^(TSG|REG)-?/i, "").trim();
        if (!cleaned || cleaned === row.nis) continue;
        const collision = findCollision.get(cleaned, row.id) as { id: number } | undefined;
        if (!collision) {
          updateNis.run(cleaned, row.id);
        }
      }

      db.prepare(
        "INSERT OR REPLACE INTO site_settings (key, value) VALUES ('nia_no_prefix_v1', '1')"
      ).run();
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }

  // 4d. Auto-create login accounts (username = NIA without '-', default password = '123456')
  // for students registered/joined in December 2026 (one-time migration)
  const decAutoLoginMigrated = db
    .prepare("SELECT value FROM site_settings WHERE key = 'auto_login_dec_2026_v1'")
    .get() as { value: string } | undefined;

  if (!decAutoLoginMigrated) {
    db.exec("BEGIN");
    try {
      backfillDecemberStudentLogins(db);
      db.prepare(
        "INSERT OR REPLACE INTO site_settings (key, value) VALUES ('auto_login_dec_2026_v1', '1')"
      ).run();
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }
}
