import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { hashPassword } from "./auth.js";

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
      assigned_class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      session_rate INTEGER NOT NULL DEFAULT 100000,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nis TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      gender TEXT NOT NULL CHECK(gender IN ('L', 'P')) DEFAULT 'L',
      birth_date TEXT NOT NULL DEFAULT '',
      parent_name TEXT NOT NULL DEFAULT '',
      parent_phone TEXT NOT NULL DEFAULT '',
      class_id INTEGER NOT NULL REFERENCES classes(id),
      learning_period TEXT NOT NULL DEFAULT 'Periode 2 / 2026',
      level_name TEXT NOT NULL DEFAULT 'Pemula 1',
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
      session_topic TEXT NOT NULL DEFAULT '',
      photo_data TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(coach_id, date)
    );

    CREATE TABLE IF NOT EXISTS spp_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_no TEXT UNIQUE NOT NULL,
      receipt_no TEXT UNIQUE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id),
      billing_month TEXT NOT NULL,
      bill_type TEXT NOT NULL DEFAULT 'reguler' CHECK(bill_type IN ('reguler', 'cuti')),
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
  addColumnIfMissing(db, "students", "membership_status", "TEXT NOT NULL DEFAULT 'aktif'");

  addColumnIfMissing(db, "coach_attendance", "class_id", "INTEGER");
  addColumnIfMissing(db, "coach_attendance", "location", "TEXT NOT NULL DEFAULT 'Kolam Renang Tirta Sani'");
  addColumnIfMissing(db, "coach_attendance", "photo_data", "TEXT NOT NULL DEFAULT ''");

  addColumnIfMissing(db, "spp_payments", "bill_type", "TEXT NOT NULL DEFAULT 'reguler'");
  addColumnIfMissing(db, "registrations", "has_swimming_course", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "registrations", "training_location", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "registrations", "student_photo", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "coaches", "session_rate", "INTEGER NOT NULL DEFAULT 100000");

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
}

function getTodayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getCurrentMonthStr(): string {
  return getTodayStr().slice(0, 7);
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

    const insertCoach = db.prepare(
      "INSERT INTO coaches (code, name, phone, specialty, assigned_class_id) VALUES (?, ?, ?, ?, ?)"
    );
    const coachBudi = Number(
      insertCoach.run(
        "PLT-001",
        "Budi Santoso, S.Pd",
        "081234567801",
        "Pembinaan Prestasi & Gaya Kupu-Kupu",
        cPrestasi
      ).lastInsertRowid
    );
    const coachSari = Number(
      insertCoach.run(
        "PLT-002",
        "Sari Wulandari",
        "081234567802",
        "Kelas Pemula & Pengenalan Air Anak",
        cPemula
      ).lastInsertRowid
    );
    const coachAndi = Number(
      insertCoach.run(
        "PLT-003",
        "Andi Pratama",
        "081234567803",
        "Kelas Pemula & Teknik Gaya Dada",
        cPemula
      ).lastInsertRowid
    );

    const insertUser = db.prepare(
      "INSERT INTO users (username, password_hash, role, name, coach_id, student_id) VALUES (?, ?, ?, ?, ?, ?)"
    );
    const adminId = Number(
      insertUser.run(
        "admin",
        hashPassword("admin123"),
        "admin",
        "Pengurus Tirta Sani Gemilang",
        null,
        null
      ).lastInsertRowid
    );
    insertUser.run("budi", hashPassword("pelatih123"), "coach", "Budi Santoso, S.Pd", coachBudi, null);
    insertUser.run("sari", hashPassword("pelatih123"), "coach", "Sari Wulandari", coachSari, null);
    insertUser.run("andi", hashPassword("pelatih123"), "coach", "Andi Pratama", coachAndi, null);

    const insertStudent = db.prepare(
      `INSERT INTO students
       (nis, name, gender, birth_date, parent_name, parent_phone, class_id, learning_period, level_name, membership_status, join_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const studentsData: Array<
      [string, string, "L" | "P", string, string, string, number, number, string, "aktif" | "cuti"]
    > = [
      ["TSG-2026-001", "Raka Mahendra", "L", "2015-04-12", "Hendra Wijaya", "081311223301", cPrestasi, 500000, "Prestasi Junior", "aktif"],
      ["TSG-2026-002", "Nabila Putri Azzahra", "P", "2016-08-21", "Ratna Dewi", "081311223302", cPrestasi, 500000, "Prestasi Junior", "aktif"],
      ["TSG-2026-003", "Dimas Aditya", "L", "2017-01-15", "Agus Salim", "081311223303", cPemula, 250000, "Pemula 3", "aktif"],
      ["TSG-2026-004", "Kayla Ramadhani", "P", "2017-09-03", "Siti Aminah", "081311223304", cPemula, 250000, "Pemula 2", "aktif"],
      ["TSG-2026-005", "Fajar Nugroho", "L", "2018-05-19", "Bambang Nugroho", "081311223305", cPemula, 250000, "Pemula 3", "aktif"],
      ["TSG-2026-006", "Alya Kartika", "P", "2019-02-11", "Dian Permata", "081311223306", cPemula, 250000, "Pemula 1", "aktif"],
      ["TSG-2026-007", "Zidan Alfarizi", "L", "2018-11-28", "Rizky Fauzan", "081311223307", cPemula, 250000, "Pemula 2", "cuti"],
      ["TSG-2026-008", "Clarissa Tan", "P", "2014-07-07", "Melani Tan", "081311223308", cPrestasi, 500000, "Prestasi Senior", "aktif"],
    ];

    const today = getTodayStr();
    const month = getCurrentMonthStr();
    const monthCompact = month.replace("-", "");

    const insertStudentAtt = db.prepare(
      "INSERT INTO student_attendance (student_id, class_id, date, status, notes, recorded_by) VALUES (?, ?, ?, ?, ?, ?)"
    );
    const insertSpp = db.prepare(
      `INSERT INTO spp_payments
       (invoice_no, receipt_no, student_id, class_id, billing_month, bill_type, amount, paid_amount, status, payment_method, paid_at, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    let firstStudentId = 0;
    studentsData.forEach(
      ([nis, name, gender, birthDate, parentName, parentPhone, classId, fee, levelName, memStatus], idx) => {
        const sid = Number(
          insertStudent.run(
            nis,
            name,
            gender,
            birthDate,
            parentName,
            parentPhone,
            classId,
            "Periode 2 / 2026",
            levelName,
            memStatus,
            `${month}-01`
          ).lastInsertRowid
        );
        if (idx === 0) firstStudentId = sid;

        if (idx < 6) {
          const statuses = ["hadir", "hadir", "hadir", "izin", "hadir", "sakit"] as const;
          insertStudentAtt.run(
            sid,
            classId,
            today,
            statuses[idx],
            statuses[idx] === "izin" ? "Acara keluarga" : statuses[idx] === "sakit" ? "Demam ringan" : "Latihan rutin",
            adminId
          );
        }

        const seq = String(idx + 1).padStart(4, "0");
        const invoiceNo = `INV-${monthCompact}-${seq}`;
        const isCuti = memStatus === "cuti";
        const billAmount = isCuti ? 50000 : fee;
        const billType = isCuti ? "cuti" : "reguler";

        if (idx < 4) {
          insertSpp.run(
            invoiceNo,
            `KW-${monthCompact}-${seq}`,
            sid,
            classId,
            month,
            billType,
            billAmount,
            billAmount,
            "lunas",
            idx % 2 === 0 ? "transfer" : "tunai",
            `${month}-05 10:15:00`,
            "Pembayaran SPP tepat waktu",
            adminId
          );
        } else if (idx === 4) {
          insertSpp.run(
            invoiceNo,
            null,
            sid,
            classId,
            month,
            billType,
            billAmount,
            150000,
            "sebagian",
            "tunai",
            `${month}-10 16:00:00`,
            "Cicilan tahap 1",
            adminId
          );
        } else {
          insertSpp.run(
            invoiceNo,
            null,
            sid,
            classId,
            month,
            billType,
            billAmount,
            0,
            "belum_lunas",
            "",
            "",
            isCuti ? "Tagihan Charge Cuti" : "",
            adminId
          );
        }
      }
    );

    if (firstStudentId > 0) {
      insertUser.run(
        "ortu_raka",
        hashPassword("ortu123"),
        "parent",
        "Hendra Wijaya (Wali Raka)",
        null,
        firstStudentId
      );
    }

    const insertCoachAtt = db.prepare(
      `INSERT INTO coach_attendance
       (coach_id, class_id, location, date, status, check_in_time, session_topic, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertCoachAtt.run(coachBudi, cPrestasi, "Kolam Renang Tirta Sani (50m)", today, "hadir", "15:15", "Drill kecepatan & start blok", "Hadir tepat waktu", adminId);
    insertCoachAtt.run(coachSari, cPemula, "Kolam Renang Tirta Sani (25m)", today, "hadir", "15:20", "Latihan pernapasan & kaki bebas", "Hadir tepat waktu", adminId);

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

function seedExtendedModules(db: DatabaseSync): void {
  // 1. Site Settings (CMS Company Profile)
  const settingsCnt = db
    .prepare("SELECT COUNT(*) as cnt FROM site_settings")
    .get() as { cnt: number };

  if (settingsCnt.cnt === 0) {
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
    registration_fee_info:
      "Biaya pendaftaran siswa baru Rp 150.000 (sudah termasuk kaos latihan resmi club).",
    registration_shirt_sizes:
      "XS Anak,S Anak,M Anak,L Anak,XL Anak,S Dewasa,M Dewasa,L Dewasa,XL Dewasa",
    registration_success_message:
      "Terima kasih! Formulir pendaftaran Anda telah kami terima. Admin Tirta Sani Gemilang akan segera menghubungi Anda melalui WhatsApp.",
    registration_closed_message:
      "Pendaftaran siswa baru saat ini belum dibuka. Silakan pantau pengumuman di website atau hubungi Admin melalui WhatsApp untuk informasi jadwal gelombang berikutnya.",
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

  // 3. Ensure Parent Demo Account exists (for migrated DBs)
  const parentUser = db
    .prepare("SELECT id FROM users WHERE role = 'parent' LIMIT 1")
    .get();
  if (!parentUser) {
    const firstStu = db
      .prepare("SELECT id, name, parent_name FROM students ORDER BY id ASC LIMIT 1")
      .get() as { id: number; name: string; parent_name: string } | undefined;
    if (firstStu) {
      db.prepare(
        `INSERT OR IGNORE INTO users (username, password_hash, role, name, coach_id, student_id)
         VALUES (?, ?, 'parent', ?, NULL, ?)`
      ).run(
        "ortu_raka",
        hashPassword("ortu123"),
        `${firstStu.parent_name || "Wali Siswa"} (Wali ${firstStu.name.split(" ")[0]})`,
        firstStu.id
      );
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

  // 5. Student Reports (Rapor Digital)
  const repCnt = db
    .prepare("SELECT COUNT(*) as cnt FROM student_reports")
    .get() as { cnt: number };
  if (repCnt.cnt === 0) {
    const stuRows = db
      .prepare("SELECT id, class_id, name FROM students ORDER BY id ASC LIMIT 6")
      .all() as Array<{ id: number; class_id: number; name: string }>;
    const coachRow = db.prepare("SELECT id FROM coaches LIMIT 1").get() as
      | { id: number }
      | undefined;

    const insRep = db.prepare(
      `INSERT INTO student_reports
       (student_id, class_id, coach_id, report_type, period, test_date, current_level, target_level,
        score_breathing, score_kick, score_stroke, score_endurance, score_discipline, result, coach_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    if (stuRows[0]) {
      insRep.run(
        stuRows[0].id,
        stuRows[0].class_id,
        coachRow?.id ?? null,
        "perpindahan_prestasi",
        "Periode 1 / 2026",
        "2026-06-20",
        "Pemula 3",
        "Prestasi Junior",
        92,
        90,
        89,
        91,
        95,
        "rekomendasi_prestasi",
        "Teknik gaya bebas dan dada sangat stabil, siap masuk program pembinaan atlet prestasi."
      );
    }
    if (stuRows[4]) {
      insRep.run(
        stuRows[4].id,
        stuRows[4].class_id,
        coachRow?.id ?? null,
        "kenaikan_level",
        "Periode 2 / 2026",
        "2026-11-15",
        "Pemula 2",
        "Pemula 3",
        85,
        84,
        82,
        80,
        90,
        "lulus",
        "Pernapasan samping sudah konsisten 25m tanpa berhenti. Naik ke Pemula 3."
      );
    }
  }

  // 6. Competitions & Performance Data (for Chart + Personal Best + Limit)
  const compCnt = db
    .prepare("SELECT COUNT(*) as cnt FROM competitions")
    .get() as { cnt: number };
  if (compCnt.cnt === 0) {
    const firstStu = db
      .prepare("SELECT id FROM students ORDER BY id ASC LIMIT 1")
      .get() as { id: number } | undefined;
    const secondStu = db
      .prepare("SELECT id FROM students ORDER BY id ASC LIMIT 1 OFFSET 1")
      .get() as { id: number } | undefined;

    if (firstStu) {
      const insComp = db.prepare(
        `INSERT INTO competitions
         (student_id, competition_name, competition_date, stroke, distance_m, pool_length_m, time_seconds, limit_seconds, placement, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      insComp.run(firstStu.id, "Kejuaraan Tirta Cup I", "2026-02-14", "Gaya Bebas", 50, 25, 36.85, 34.0, "Peringkat 4", "Start masih sedikit lambat");
      insComp.run(firstStu.id, "Malang Open Swimming", "2026-05-18", "Gaya Bebas", 50, 25, 35.42, 34.0, "Juara 3", "Perbaikan ritme napas");
      insComp.run(firstStu.id, "Kejurprov Jatim KU", "2026-08-22", "Gaya Bebas", 50, 25, 34.18, 34.0, "Juara 2", "Mendekati limit nasional");
      insComp.run(firstStu.id, "Piala Walikota Swim Fest", "2026-11-08", "Gaya Bebas", 50, 25, 33.25, 34.0, "Juara 1", "Personal Best! Tembus limit!");
      insComp.run(firstStu.id, "Kejurprov Jatim KU", "2026-08-22", "Gaya Dada", 50, 25, 43.6, 42.0, "Juara 3", "Tendangan whip kick makin kuat");
      insComp.run(firstStu.id, "Piala Walikota Swim Fest", "2026-11-08", "Gaya Dada", 50, 25, 41.85, 42.0, "Juara 2", "Personal Best 50m Gaya Dada");
    }
    if (secondStu) {
      db.prepare(
        `INSERT INTO competitions
         (student_id, competition_name, competition_date, stroke, distance_m, pool_length_m, time_seconds, limit_seconds, placement, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(secondStu.id, "Piala Walikota Swim Fest", "2026-11-08", "Gaya Bebas", 50, 25, 35.1, 35.5, "Juara 1", "Tembus limit KU Putri");
    }
  }
}
