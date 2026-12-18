import { Router } from "express";
import { requireAuth, requireRole } from "../auth.js";
import { getDb } from "../db.js";

const router = Router();

function getSettingsMap(): Record<string, string> {
  const db = getDb();
  const rows = db
    .prepare("SELECT key, value FROM site_settings")
    .all() as Array<{ key: string; value: string }>;
  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return map;
}

// Public Company Profile Data (no auth required)
router.get("/public/site", (_req, res) => {
  const db = getDb();
  const settings = getSettingsMap();

  const classes = db
    .prepare(
      `SELECT id, name, category, description, schedule_info, sessions_per_week, monthly_fee, leave_fee
       FROM classes WHERE active = 1 ORDER BY monthly_fee ASC`
    )
    .all();

  const schedules = db
    .prepare(
      `SELECT sc.id, sc.class_id, cl.name as class_name, cl.category as class_category,
        sc.day_of_week, sc.start_time, sc.end_time, sc.location, sc.notes,
        co.name as coach_name
       FROM schedules sc
       JOIN classes cl ON cl.id = sc.class_id
       LEFT JOIN coaches co ON co.id = sc.coach_id
       WHERE sc.active = 1 AND cl.active = 1
       ORDER BY
         CASE sc.day_of_week
           WHEN 'Senin' THEN 1 WHEN 'Selasa' THEN 2 WHEN 'Rabu' THEN 3
           WHEN 'Kamis' THEN 4 WHEN 'Jumat' THEN 5 WHEN 'Sabtu' THEN 6 ELSE 7
         END, sc.start_time ASC`
    )
    .all();

  const coaches = db
    .prepare(
      `SELECT c.id, c.code, c.name, c.specialty, cl.name as assigned_class_name
       FROM coaches c
       LEFT JOIN classes cl ON cl.id = c.assigned_class_id
       WHERE c.active = 1
       ORDER BY c.id ASC`
    )
    .all();

  const gallery = db
    .prepare(
      `SELECT id, title, category, caption, image_url, created_at
       FROM site_gallery WHERE published = 1 ORDER BY id DESC`
    )
    .all();

  const news = db
    .prepare(
      `SELECT id, title, category, excerpt, content, image_url, author_name, published_date, created_at
       FROM site_news WHERE published = 1 ORDER BY published_date DESC, id DESC`
    )
    .all();

  const achievements = db
    .prepare(
      `SELECT cp.id, cp.competition_name, cp.competition_date, cp.stroke,
        cp.distance_m, cp.pool_length_m, cp.time_seconds, cp.placement,
        s.name as student_name, cl.name as class_name
       FROM competitions cp
       JOIN students s ON s.id = cp.student_id
       JOIN classes cl ON cl.id = s.class_id
       ORDER BY cp.competition_date DESC, cp.id DESC
       LIMIT 6`
    )
    .all();

  const stats = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM students WHERE active = 1) as total_students,
        (SELECT COUNT(*) FROM coaches WHERE active = 1) as total_coaches,
        (SELECT COUNT(*) FROM classes WHERE active = 1) as total_classes,
        (SELECT COUNT(*) FROM competitions) as total_achievements`
    )
    .get();

  const registrationLocations = db
    .prepare(
      `SELECT l.id, l.name, l.address, l.quota, l.active,
        (SELECT COUNT(*) FROM registrations r
         WHERE r.training_location = l.name AND r.status != 'ditolak') as registered_count
       FROM registration_locations l
       WHERE l.active = 1
       ORDER BY l.id ASC`
    )
    .all()
    .map((row: Record<string, unknown>) => {
      const quota = row.quota === null || row.quota === undefined ? null : Number(row.quota);
      const registered = Number(row.registered_count || 0);
      return {
        ...row,
        quota,
        registered_count: registered,
        remaining_quota: quota === null ? null : Math.max(0, quota - registered),
      };
    });

  res.json({
    settings,
    classes,
    schedules,
    coaches,
    gallery,
    news,
    achievements,
    stats,
    registration_locations: registrationLocations,
  });
});

// Admin CMS Endpoints
router.get("/cms/settings", requireAuth, requireRole("admin"), (_req, res) => {
  res.json({ settings: getSettingsMap() });
});

router.put("/cms/settings", requireAuth, requireRole("admin"), (req, res) => {
  const payload = req.body as Record<string, string>;
  if (!payload || typeof payload !== "object") {
    res.status(400).json({ error: "Payload pengaturan tidak valid." });
    return;
  }

  const db = getDb();
  const upsert = db.prepare(
    `INSERT INTO site_settings (key, value, updated_at)
     VALUES (?, ?, datetime('now', 'localtime'))
     ON CONFLICT(key) DO UPDATE SET
       value = excluded.value,
       updated_at = datetime('now', 'localtime')`
  );

  db.exec("BEGIN");
  try {
    for (const [k, v] of Object.entries(payload)) {
      if (typeof v === "string") {
        upsert.run(k, v.trim());
      }
    }
    db.exec("COMMIT");
    res.json({ ok: true, settings: getSettingsMap() });
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
});

router.get("/cms/gallery", requireAuth, requireRole("admin"), (_req, res) => {
  const db = getDb();
  const items = db
    .prepare("SELECT * FROM site_gallery ORDER BY id DESC")
    .all();
  res.json({ gallery: items });
});

router.post("/cms/gallery", requireAuth, requireRole("admin"), (req, res) => {
  const { title, category, caption, image_url, published } = req.body as {
    title?: string;
    category?: string;
    caption?: string;
    image_url?: string;
    published?: boolean | number;
  };
  if (!title?.trim() || !image_url?.trim()) {
    res.status(400).json({ error: "Judul dan gambar galeri wajib diisi." });
    return;
  }
  const db = getDb();
  const info = db
    .prepare(
      `INSERT INTO site_gallery (title, category, caption, image_url, published)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(
      title.trim(),
      (category || "kegiatan").trim(),
      (caption || "").trim(),
      image_url.trim(),
      published === false || published === 0 ? 0 : 1
    );
  const created = db
    .prepare("SELECT * FROM site_gallery WHERE id = ?")
    .get(Number(info.lastInsertRowid));
  res.status(201).json({ item: created });
});

router.delete("/cms/gallery/:id", requireAuth, requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const info = db.prepare("DELETE FROM site_gallery WHERE id = ?").run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: "Item galeri tidak ditemukan." });
    return;
  }
  res.json({ ok: true });
});

// Admin CMS News (Berita & Artikel)
router.get("/cms/news", requireAuth, requireRole("admin"), (_req, res) => {
  const db = getDb();
  const items = db
    .prepare("SELECT * FROM site_news ORDER BY published_date DESC, id DESC")
    .all();
  res.json({ news: items });
});

router.post("/cms/news", requireAuth, requireRole("admin"), (req, res) => {
  const {
    title,
    category,
    excerpt,
    content,
    image_url,
    author_name,
    published_date,
    published,
  } = req.body as {
    title?: string;
    category?: string;
    excerpt?: string;
    content?: string;
    image_url?: string;
    author_name?: string;
    published_date?: string;
    published?: boolean | number;
  };

  if (!title?.trim() || !content?.trim()) {
    res.status(400).json({ error: "Judul dan isi berita wajib diisi." });
    return;
  }

  const db = getDb();
  const finalExcerpt =
    excerpt?.trim() ||
    content.trim().replace(/\s+/g, " ").slice(0, 160) +
      (content.trim().length > 160 ? "..." : "");
  const finalDate =
    published_date?.trim() || new Date().toISOString().slice(0, 10);

  const info = db
    .prepare(
      `INSERT INTO site_news
       (title, category, excerpt, content, image_url, author_name, published_date, published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      title.trim(),
      (category || "Berita").trim(),
      finalExcerpt,
      content.trim(),
      (image_url || "").trim(),
      (author_name || req.user?.name || "Admin Tirta Sani Gemilang").trim(),
      finalDate,
      published === false || published === 0 ? 0 : 1
    );

  const created = db
    .prepare("SELECT * FROM site_news WHERE id = ?")
    .get(Number(info.lastInsertRowid));
  res.status(201).json({ item: created });
});

router.put("/cms/news/:id", requireAuth, requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const {
    title,
    category,
    excerpt,
    content,
    image_url,
    author_name,
    published_date,
    published,
  } = req.body as {
    title?: string;
    category?: string;
    excerpt?: string;
    content?: string;
    image_url?: string;
    author_name?: string;
    published_date?: string;
    published?: boolean | number;
  };

  if (!title?.trim() || !content?.trim()) {
    res.status(400).json({ error: "Judul dan isi berita wajib diisi." });
    return;
  }

  const db = getDb();
  const existing = db.prepare("SELECT id FROM site_news WHERE id = ?").get(id);
  if (!existing) {
    res.status(404).json({ error: "Berita tidak ditemukan." });
    return;
  }

  const finalExcerpt =
    excerpt?.trim() ||
    content.trim().replace(/\s+/g, " ").slice(0, 160) +
      (content.trim().length > 160 ? "..." : "");

  db.prepare(
    `UPDATE site_news
     SET title = ?, category = ?, excerpt = ?, content = ?, image_url = ?,
         author_name = ?, published_date = ?, published = ?
     WHERE id = ?`
  ).run(
    title.trim(),
    (category || "Berita").trim(),
    finalExcerpt,
    content.trim(),
    (image_url || "").trim(),
    (author_name || req.user?.name || "Admin Tirta Sani Gemilang").trim(),
    (published_date || new Date().toISOString().slice(0, 10)).trim(),
    published === false || published === 0 ? 0 : 1,
    id
  );

  const updated = db.prepare("SELECT * FROM site_news WHERE id = ?").get(id);
  res.json({ item: updated });
});

router.delete("/cms/news/:id", requireAuth, requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const info = db.prepare("DELETE FROM site_news WHERE id = ?").run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: "Berita tidak ditemukan." });
    return;
  }
  res.json({ ok: true });
});

export default router;
