import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tsg-test-v2-"));
process.env.TSG_DB_PATH = path.join(tmpDir, "test.db");
process.env.TSG_DISABLE_CUTOFF = "1";
process.env.TSG_NO_AUTOSTART = "1";

const { createApp } = await import("../dist-server/index.js");
const { backfillDecemberStudentLogins, closeDb, getDb } = await import(
  "../dist-server/db.js"
);

let server;
let baseUrl = "";
let adminToken = "";
let coachToken = "";
let parentToken = "";

async function request(method, pathname, body, token) {
  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

before(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, () => resolve());
  });
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("Tirta Sani Gemilang v2 Full Platform API", () => {
  it("serves public company profile data without login", async () => {
    const pub = await request("GET", "/api/public/site");
    assert.equal(pub.status, 200);
    assert.ok(pub.data.settings.club_name.includes("Tirta Sani Gemilang"));
    assert.equal(pub.data.classes.length, 2);
    assert.ok(pub.data.schedules.length >= 3);
    assert.ok(pub.data.gallery.length >= 1);
  });

  it("supports login for Admin, Pelatih, and Orang Tua", async () => {
    const a = await request("POST", "/api/auth/login", {
      username: "admin",
      password: "admin123",
      portal: "admin",
    });
    assert.equal(a.status, 200);
    assert.equal(a.data.user.role, "admin");
    adminToken = a.data.token;

    // Admin cannot log in via /portal-tsg (member portal)
    const adminWrongPortal = await request("POST", "/api/auth/login", {
      username: "admin",
      password: "admin123",
      portal: "member",
    });
    assert.equal(adminWrongPortal.status, 403);

    const c = await request("POST", "/api/auth/login", {
      username: "muhajir01",
      password: "123456",
      portal: "member",
    });
    assert.equal(c.status, 200);
    assert.equal(c.data.user.role, "coach");
    coachToken = c.data.token;

    // Coach cannot log in via /tsg-sc (admin portal)
    const coachWrongPortal = await request("POST", "/api/auth/login", {
      username: "muhajir01",
      password: "123456",
      portal: "admin",
    });
    assert.equal(coachWrongPortal.status, 403);

    const p = await request("POST", "/api/auth/login", {
      username: "ahmad02",
      password: "123456",
      portal: "member",
    });
    assert.equal(p.status, 200);
    assert.equal(p.data.user.role, "parent");
    assert.ok(p.data.user.student_id > 0);
    parentToken = p.data.token;

    // Athlete/parent cannot log in via /tsg-sc (admin portal)
    const parentWrongPortal = await request("POST", "/api/auth/login", {
      username: "ahmad02",
      password: "123456",
      portal: "admin",
    });
    assert.equal(parentWrongPortal.status, 403);

    const coachesRes = await request("GET", "/api/coaches", null, adminToken);
    assert.equal(coachesRes.data.coaches.length, 13);

    const studentsRes = await request("GET", "/api/students", null, adminToken);
    assert.equal(studentsRes.data.students.length, 175);
    assert.ok(studentsRes.data.students.every((s) => !/^TSG/i.test(s.nis)));
    assert.equal(
      studentsRes.data.students.filter((s) => s.training_location === "Hotel Bwalk").length,
      19
    );
    assert.equal(
      studentsRes.data.students.filter((s) => s.training_location === "Tlogomas").length,
      23
    );
  });

  it("allows admin to edit CMS website content and reflects on public site", async () => {
    const upd = await request(
      "PUT",
      "/api/cms/settings",
      { hero_title: "Judul Baru Tirta Sani Gemilang 2026" },
      adminToken
    );
    assert.equal(upd.status, 200);

    const pub = await request("GET", "/api/public/site");
    assert.equal(
      pub.data.settings.hero_title,
      "Judul Baru Tirta Sani Gemilang 2026"
    );

    // Admin adds a news article and verifies it appears on public site
    const addNews = await request(
      "POST",
      "/api/cms/news",
      {
        title: "Pembukaan Kelas Baru Januari 2027",
        category: "Pengumuman",
        content: "Pendaftaran kelas pemula dan prestasi periode baru resmi dibuka.",
      },
      adminToken
    );
    assert.equal(addNews.status, 201);

    const pubAfterNews = await request("GET", "/api/public/site");
    assert.ok(
      pubAfterNews.data.news.some(
        (n) => n.title === "Pembukaan Kelas Baru Januari 2027"
      )
    );
  });

  it("handles student leave, leave charge SPP generation, and payment receipt", async () => {
    const stuRes = await request("GET", "/api/students", null, adminToken);
    const pemulaStu = stuRes.data.students.find((s) =>
      s.class_name.toLowerCase().includes("pemula")
    );
    assert.ok(pemulaStu);

    // Put student on leave
    const leaveRes = await request(
      "POST",
      `/api/students/${pemulaStu.id}/leave`,
      { start_month: "2027-02", end_month: "2027-02", reason: "Ujian" },
      adminToken
    );
    assert.equal(leaveRes.status, 201);

    // Generate SPP for 2027-02 -> student on leave should be billed leave_fee
    const genRes = await request(
      "POST",
      "/api/spp/generate",
      { billing_month: "2027-02" },
      adminToken
    );
    assert.equal(genRes.status, 200);

    const sppList = await request(
      "GET",
      "/api/spp?month=2027-02",
      null,
      adminToken
    );
    const leaveBill = sppList.data.payments.find(
      (x) => x.student_id === pemulaStu.id
    );
    assert.ok(leaveBill);
    assert.equal(leaveBill.bill_type, "cuti");
    assert.equal(leaveBill.amount, pemulaStu.leave_fee);

    // Pre-invoice preview & discount generation for 2027-03
    const previewRes = await request(
      "GET",
      "/api/spp/preview?month=2027-03",
      null,
      adminToken
    );
    assert.equal(previewRes.status, 200);
    const previewTarget = previewRes.data.items.find(
      (i) => i.student_id === pemulaStu.id
    );
    assert.ok(previewTarget);
    assert.equal(previewTarget.already_generated, false);
    assert.ok(previewTarget.base_amount >= 50000);

    const genDiscount = await request(
      "POST",
      "/api/spp/generate",
      {
        billing_month: "2027-03",
        items: [
          {
            student_id: pemulaStu.id,
            discount_amount: 15000,
            notes: "Beasiswa Atlet",
          },
        ],
      },
      adminToken
    );
    assert.equal(genDiscount.status, 200);
    assert.equal(genDiscount.data.created_count, 1);

    const sppDiscountList = await request(
      "GET",
      "/api/spp?month=2027-03",
      null,
      adminToken
    );
    const discountedBill = sppDiscountList.data.payments.find(
      (x) => x.student_id === pemulaStu.id
    );
    assert.ok(discountedBill);
    assert.equal(discountedBill.base_amount, previewTarget.base_amount);
    assert.equal(discountedBill.discount_amount, 15000);
    assert.equal(discountedBill.amount, previewTarget.base_amount - 15000);
    assert.match(discountedBill.notes, /Beasiswa Atlet/);

    // Adjust discount on an existing unpaid invoice before confirmation ("Atur" button)
    const adjustDiscount = await request(
      "PUT",
      `/api/spp/${discountedBill.id}/discount`,
      { discount_amount: 20000, notes: "Penyesuaian Diskon" },
      adminToken
    );
    assert.equal(adjustDiscount.status, 200);
    assert.equal(adjustDiscount.data.payment.discount_amount, 20000);
    assert.equal(
      adjustDiscount.data.payment.amount,
      previewTarget.base_amount - 20000
    );
    assert.equal(adjustDiscount.data.payment.notes, "Penyesuaian Diskon");
  });

  it("requires documentation photo for coach attendance and allows coach reports & competitions", async () => {
    const me = await request("GET", "/api/auth/me", null, coachToken);
    const ownCoachId = me.data.user.coach_id;

    // Missing photo should fail for coach
    const noPhoto = await request(
      "POST",
      "/api/attendance/coaches",
      {
        date: "2026-12-12",
        records: [{ coach_id: ownCoachId, status: "hadir" }],
      },
      coachToken
    );
    assert.equal(noPhoto.status, 400);

    // With photo should succeed
    const withPhoto = await request(
      "POST",
      "/api/attendance/coaches",
      {
        date: "2026-12-12",
        records: [
          {
            coach_id: ownCoachId,
            status: "hadir",
            location: "Kolam 50m",
            photo_data: "data:image/png;base64,iVBORw0KGgo=",
            session_topic: "Sprint 50m",
          },
        ],
      },
      coachToken
    );
    assert.equal(withPhoto.status, 200);

    // Check-out (Pulang) requires photo and preserves check-in data
    const pulangNoPhoto = await request(
      "POST",
      "/api/attendance/coaches",
      {
        date: "2026-12-12",
        records: [
          {
            coach_id: ownCoachId,
            status: "hadir",
            attendance_type: "pulang",
          },
        ],
      },
      coachToken
    );
    assert.equal(pulangNoPhoto.status, 400);

    const pulangWithPhoto = await request(
      "POST",
      "/api/attendance/coaches",
      {
        date: "2026-12-12",
        records: [
          {
            coach_id: ownCoachId,
            status: "hadir",
            attendance_type: "pulang",
            check_out_time: "17:30",
            check_out_photo_data: "data:image/png;base64,iVBORw0KGgo=",
            session_topic: "Sprint 50m",
          },
        ],
      },
      coachToken
    );
    assert.equal(pulangWithPhoto.status, 200);

    // Coach daily & recap endpoints only return own coach's attendance
    const coachDaily = await request(
      "GET",
      "/api/attendance/coaches?date=2026-12-12",
      null,
      coachToken
    );
    assert.equal(coachDaily.status, 200);
    assert.equal(coachDaily.data.records.length, 1);
    assert.equal(coachDaily.data.records[0].coach_id, ownCoachId);
    assert.equal(coachDaily.data.records[0].check_out_time, "17:30");
    assert.ok(coachDaily.data.records[0].photo_data);
    assert.ok(coachDaily.data.records[0].check_out_photo_data);

    const coachRecap = await request(
      "GET",
      "/api/attendance/coaches/recap?month=2026-12",
      null,
      coachToken
    );
    assert.equal(coachRecap.status, 200);
    assert.equal(coachRecap.data.recap.length, 1);
    assert.equal(coachRecap.data.recap[0].coach_id, ownCoachId);

    // Admin can monitor all coaches, but cannot submit coach attendance
    const adminDaily = await request(
      "GET",
      "/api/attendance/coaches?date=2026-12-12",
      null,
      adminToken
    );
    assert.equal(adminDaily.status, 200);
    assert.ok(adminDaily.data.records.length > 1);

    const adminSubmitDeny = await request(
      "POST",
      "/api/attendance/coaches",
      {
        date: "2026-12-12",
        records: [{ coach_id: ownCoachId, status: "hadir" }],
      },
      adminToken
    );
    assert.equal(adminSubmitDeny.status, 403);

    // Coach can record a second session on the same day at a different location
    const secondSession = await request(
      "POST",
      "/api/attendance/coaches",
      {
        date: "2026-12-12",
        records: [
          {
            coach_id: ownCoachId,
            status: "hadir",
            location: "Kolam Renang Tlogomas",
            check_in_time: "15:00",
            photo_data: "data:image/png;base64,iVBORw0KGgo=",
            session_topic: "Endurance Sore",
          },
        ],
      },
      coachToken
    );
    assert.equal(secondSession.status, 200);
    assert.equal(secondSession.data.ids.length, 1);
    const secondSessionId = secondSession.data.ids[0];

    const multiDaily = await request(
      "GET",
      "/api/attendance/coaches?date=2026-12-12",
      null,
      coachToken
    );
    assert.equal(multiDaily.status, 200);
    assert.equal(multiDaily.data.records.length, 2);
    assert.equal(multiDaily.data.summary.total, 1);
    assert.equal(multiDaily.data.summary.total_sessions, 2);
    assert.equal(multiDaily.data.summary.hadir, 2);

    // Check out the second session using its attendance_id without overwriting session 1
    const pulangSecond = await request(
      "POST",
      "/api/attendance/coaches",
      {
        date: "2026-12-12",
        records: [
          {
            attendance_id: secondSessionId,
            coach_id: ownCoachId,
            status: "hadir",
            attendance_type: "pulang",
            check_out_time: "18:00",
            check_out_photo_data: "data:image/png;base64,iVBORw0KGgo=",
          },
        ],
      },
      coachToken
    );
    assert.equal(pulangSecond.status, 200);

    const afterSecondPulang = await request(
      "GET",
      "/api/attendance/coaches?date=2026-12-12",
      null,
      coachToken
    );
    const sess1 = afterSecondPulang.data.records.find(
      (r) => r.attendance_id !== secondSessionId
    );
    const sess2 = afterSecondPulang.data.records.find(
      (r) => r.attendance_id === secondSessionId
    );
    assert.equal(sess1.location, "Kolam 50m");
    assert.equal(sess1.check_out_time, "17:30");
    assert.equal(sess2.location, "Kolam Renang Tlogomas");
    assert.equal(sess2.check_out_time, "18:00");

    // Monthly recap counts both sessions
    const multiRecap = await request(
      "GET",
      "/api/attendance/coaches/recap?month=2026-12",
      null,
      coachToken
    );
    assert.equal(multiRecap.data.recap[0].hadir, 2);

    // Non-admin (coach) cannot edit or delete coach attendance records
    const coachEditDeny = await request(
      "PUT",
      `/api/attendance/coaches/${secondSessionId}`,
      { status: "izin" },
      coachToken
    );
    assert.equal(coachEditDeny.status, 403);
    const coachDelDeny = await request(
      "DELETE",
      `/api/attendance/coaches/${secondSessionId}`,
      null,
      coachToken
    );
    assert.equal(coachDelDeny.status, 403);

    // Admin can edit and delete a coach attendance session
    const adminEditCoach = await request(
      "PUT",
      `/api/attendance/coaches/${secondSessionId}`,
      {
        status: "izin",
        location: "Hotel Bwalk",
        notes: "Koreksi admin",
      },
      adminToken
    );
    assert.equal(adminEditCoach.status, 200);
    assert.equal(adminEditCoach.data.record.status, "izin");
    assert.equal(adminEditCoach.data.record.location, "Hotel Bwalk");
    assert.equal(adminEditCoach.data.record.notes, "Koreksi admin");

    const adminDelCoach = await request(
      "DELETE",
      `/api/attendance/coaches/${secondSessionId}`,
      null,
      adminToken
    );
    assert.equal(adminDelCoach.status, 200);

    const afterAdminDelCoach = await request(
      "GET",
      "/api/attendance/coaches?date=2026-12-12",
      null,
      coachToken
    );
    assert.equal(afterAdminDelCoach.data.records.length, 1);

    // Coach creates report, student attendance & competition
    const stuRes = await request("GET", "/api/students", null, coachToken);
    const sid = stuRes.data.students[0].id;

    // Student attendance: coach records, coach denied edit/delete, admin edits & deletes
    const stuAttSave = await request(
      "POST",
      "/api/attendance/students",
      {
        date: "2026-12-12",
        records: [{ student_id: sid, status: "hadir", notes: "Tepat waktu" }],
      },
      coachToken
    );
    assert.equal(stuAttSave.status, 200);

    const stuAttList = await request(
      "GET",
      "/api/attendance/students?date=2026-12-12",
      null,
      adminToken
    );
    const stuAttRow = stuAttList.data.records.find((r) => r.student_id === sid);
    assert.ok(stuAttRow?.attendance_id);

    const coachEditStuDeny = await request(
      "PUT",
      `/api/attendance/students/${stuAttRow.attendance_id}`,
      { status: "sakit" },
      coachToken
    );
    assert.equal(coachEditStuDeny.status, 403);
    const coachDelStuDeny = await request(
      "DELETE",
      `/api/attendance/students/${stuAttRow.attendance_id}`,
      null,
      coachToken
    );
    assert.equal(coachDelStuDeny.status, 403);

    const adminEditStu = await request(
      "PUT",
      `/api/attendance/students/${stuAttRow.attendance_id}`,
      { status: "sakit", notes: "Surat dokter menyusul" },
      adminToken
    );
    assert.equal(adminEditStu.status, 200);
    assert.equal(adminEditStu.data.record.status, "sakit");
    assert.equal(adminEditStu.data.record.notes, "Surat dokter menyusul");

    const adminDelStu = await request(
      "DELETE",
      `/api/attendance/students/${stuAttRow.attendance_id}`,
      null,
      adminToken
    );
    assert.equal(adminDelStu.status, 200);

    const stuAttAfterDel = await request(
      "GET",
      "/api/attendance/students?date=2026-12-12",
      null,
      adminToken
    );
    const stuAttRowAfter = stuAttAfterDel.data.records.find(
      (r) => r.student_id === sid
    );
    assert.equal(stuAttRowAfter.attendance_id, null);
    assert.equal(stuAttRowAfter.status, null);

    const repRes = await request(
      "POST",
      "/api/reports",
      {
        student_id: sid,
        report_type: "kenaikan_level",
        period: "Periode 2 / 2026",
        test_date: "2026-12-12",
        current_level: "Pemula 2",
        target_level: "Pemula 3",
        score_breathing: 88,
        score_kick: 86,
        score_stroke: 85,
        score_endurance: 84,
        score_discipline: 92,
        result: "lulus",
        coach_notes: "Sangat baik",
      },
      coachToken
    );
    assert.equal(repRes.status, 201);

    const compRes = await request(
      "POST",
      "/api/competitions",
      {
        student_id: sid,
        competition_name: "TSG Invitational",
        competition_date: "2026-12-10",
        stroke: "Gaya Bebas",
        distance_m: 50,
        pool_length_m: 25,
        time_seconds: 32.9,
        limit_seconds: 34.0,
        placement: "Juara 1",
      },
      coachToken
    );
    assert.equal(compRes.status, 201);
    assert.ok(compRes.data.competition.student_gender);

    const compByGender = await request(
      "GET",
      `/api/competitions?gender=${compRes.data.competition.student_gender}`,
      null,
      coachToken
    );
    assert.equal(compByGender.status, 200);
    assert.ok(
      compByGender.data.competitions.some(
        (c) => c.id === compRes.data.competition.id
      )
    );
  });

  it("scopes parent portal strictly to own child and blocks admin endpoints", async () => {
    const overview = await request("GET", "/api/parent/overview", null, parentToken);
    assert.equal(overview.status, 200);
    assert.ok(overview.data.student.name);
    assert.ok(Array.isArray(overview.data.schedules));
    assert.ok(Array.isArray(overview.data.schedule_attendance));
    assert.ok(Array.isArray(overview.data.attendance_monthly_recap));
    assert.ok(Array.isArray(overview.data.payments));
    assert.equal(typeof overview.data.payment_summary.total_billed, "number");
    assert.ok(Array.isArray(overview.data.payment_summary.due_alerts));
    assert.ok(Array.isArray(overview.data.reports));
    assert.ok(Array.isArray(overview.data.competitions));

    // Generate overdue SPP bill (2025-11) for own athlete -> due_alerts marks it overdue
    const dueGen = await request(
      "POST",
      "/api/spp/generate",
      {
        billing_month: "2025-11",
        items: [{ student_id: overview.data.student.id, discount_amount: 0 }],
      },
      adminToken
    );
    assert.equal(dueGen.status, 200);

    const overviewWithDue = await request(
      "GET",
      "/api/parent/overview",
      null,
      parentToken
    );
    assert.equal(overviewWithDue.status, 200);
    assert.ok(overviewWithDue.data.payment_summary.overdue_count >= 1);
    const overdueBill = overviewWithDue.data.payment_summary.due_alerts.find(
      (b) => b.billing_month === "2025-11"
    );
    assert.ok(overdueBill);
    assert.equal(overdueBill.is_overdue, true);
    assert.equal(overdueBill.due_date, "2025-11-10");

    // Parent/athlete updates own profile completeness fields
    const profRes = await request(
      "PUT",
      "/api/parent/profile",
      {
        name: overview.data.student.name,
        nickname: "Ahmad",
        gender: "L",
        birth_place: "Malang",
        birth_date: "2014-03-15",
        address: "Jl. Ijen No. 10, Malang",
        school_origin: "SDN Klojen 1",
        school_grade: "Kelas 5 SD",
        shirt_size: "M Anak",
        has_swimming_course: "Sudah pernah",
        training_location: "Pusdik",
        student_photo: "data:image/png;base64,iVBORw0KGgo=",
        parent_name: "Hendra Al Faqih",
        parent_phone: "081234560000",
      },
      parentToken
    );
    assert.equal(profRes.status, 200);
    assert.equal(profRes.data.student.nickname, "Ahmad");
    assert.equal(profRes.data.student.birth_place, "Malang");
    assert.equal(profRes.data.student.shirt_size, "M Anak");
    assert.equal(profRes.data.student.parent_name, "Hendra Al Faqih");

    // Parent cannot access SPP admin or CMS
    const sppDeny = await request("GET", "/api/spp", null, parentToken);
    assert.equal(sppDeny.status, 403);
    const cmsDeny = await request("GET", "/api/cms/settings", null, parentToken);
    assert.equal(cmsDeny.status, 403);
  });

  it("supports public registration form, enforces configurable min/max age, admin settings, and conversion to student", async () => {
    // Default min age 15 rejects age < 15
    const underAge = await request("POST", "/api/public/registrations", {
      full_name: "Adik Muda",
      birth_date: "2017-05-10",
      has_swimming_course: "Belum pernah",
      parent_name: "Bapak Muda",
      parent_phone: "081233334444",
    });
    assert.equal(underAge.status, 400);
    assert.match(underAge.data.error, /kurang dari 15 tahun/i);

    // Admin updates min age = 6 and max age = 18
    const setAge = await request(
      "PUT",
      "/api/registrations/settings",
      { registration_min_age: "6", registration_max_age: "18" },
      adminToken
    );
    assert.equal(setAge.status, 200);

    // Over max age (e.g. born 1995 -> > 18) is rejected
    const overAge = await request("POST", "/api/public/registrations", {
      full_name: "Kakak Dewasa",
      birth_date: "1995-05-10",
      has_swimming_course: "Sudah pernah",
      parent_name: "Wali",
      parent_phone: "081233334444",
    });
    assert.equal(overAge.status, 400);
    assert.match(overAge.data.error, /maksimal pendaftaran \(18 tahun\)/i);

    // Admin checks locations & sets quota of Kolam Renang Tlogomas to 1
    const listBefore = await request("GET", "/api/registrations", null, adminToken);
    const tlogomas = listBefore.data.locations.find((l) =>
      l.name.includes("Tlogomas")
    );
    assert.ok(tlogomas);

    const setQuota = await request(
      "PUT",
      `/api/registrations/locations/${tlogomas.id}`,
      { name: tlogomas.name, address: tlogomas.address, quota: 1, active: 1 },
      adminToken
    );
    assert.equal(setQuota.status, 200);

    // Age within 6..18 succeeds (born 2010 -> 16 yrs) & consumes the 1 quota slot
    const submit = await request("POST", "/api/public/registrations", {
      full_name: "Arjuna Pratama",
      nickname: "Juna",
      gender: "L",
      birth_place: "Malang",
      birth_date: "2010-05-10",
      address: "Jl. Mawar No. 12",
      phone: "081200001111",
      school_origin: "SMPN 1 Malang",
      school_grade: "Kelas 9 SMP",
      shirt_size: "M Dewasa",
      has_swimming_course: "Sudah pernah",
      training_location: tlogomas.name,
      student_photo: "data:image/png;base64,iVBORw0KGgo=",
      parent_name: "Bapak Pratama",
      parent_phone: "081233334444",
    });
    assert.equal(submit.status, 201);
    assert.equal(submit.data.registration.has_swimming_course, "Sudah pernah");
    assert.equal(submit.data.registration.training_location, tlogomas.name);
    assert.ok(submit.data.registration.student_photo.startsWith("data:image/"));
    assert.match(submit.data.registration.reg_no, /^REG-\d{6}-\d{4}$/);
    const regId = submit.data.registration.id;

    // Admin dashboard notifies about new registrations with status 'baru'
    const adminDash = await request(
      "GET",
      "/api/dashboard",
      null,
      adminToken
    );
    assert.equal(adminDash.status, 200);
    assert.ok(adminDash.data.new_registrations_count >= 1);
    assert.ok(
      adminDash.data.new_registrations.some((r) => r.id === regId)
    );

    // Second registration for same full location should be rejected
    const fullReject = await request("POST", "/api/public/registrations", {
      full_name: "Budi Kedua",
      birth_date: "2010-05-10",
      has_swimming_course: "Belum pernah",
      training_location: tlogomas.name,
      parent_name: "Wali Budi",
      parent_phone: "081233334445",
    });
    assert.equal(fullReject.status, 400);
    assert.match(fullReject.data.error, /kuota.*penuh/i);

    // Admin lists registrations and approves into active student
    const list = await request("GET", "/api/registrations", null, adminToken);
    assert.equal(list.status, 200);
    assert.ok(list.data.registrations.some((r) => r.id === regId));

    const approve = await request(
      "POST",
      `/api/registrations/${regId}/approve`,
      { level_name: "Pemula 1" },
      adminToken
    );
    assert.equal(approve.status, 200);
    assert.equal(
      approve.data.nis,
      submit.data.registration.reg_no.replace(/^REG-?/i, "")
    );
    assert.match(approve.data.nis, /^\d{6}-\d{4}$/);
    const expectedUsername = approve.data.nis.replace(/-/g, "").toLowerCase();
    assert.equal(approve.data.username, expectedUsername);
    assert.equal(approve.data.account_created, true);
    assert.equal(approve.data.default_password, "123456");

    // Admin list now exposes login_username
    const listAfter = await request("GET", "/api/registrations", null, adminToken);
    const approvedRow = listAfter.data.registrations.find((r) => r.id === regId);
    assert.equal(approvedRow.login_username, expectedUsername);

    // Newly approved student can immediately log in via /portal-tsg with default password 123456
    const studentLogin = await request("POST", "/api/auth/login", {
      username: expectedUsername,
      password: "123456",
      portal: "member",
    });
    assert.equal(studentLogin.status, 200);
    assert.equal(studentLogin.data.user.role, "parent");
    assert.equal(studentLogin.data.user.student_id, approve.data.student_id);

    // Student can change own password from default 123456
    const changePw = await request(
      "POST",
      "/api/auth/change-password",
      { current_password: "123456", new_password: "passwordBaru99" },
      studentLogin.data.token
    );
    assert.equal(changePw.status, 200);

    const relogin = await request("POST", "/api/auth/login", {
      username: expectedUsername,
      password: "passwordBaru99",
      portal: "member",
    });
    assert.equal(relogin.status, 200);

    // Backfill migration creates logins for December 2026 students without an account yet
    const db = getDb();
    const classRow = db
      .prepare("SELECT id FROM classes ORDER BY id ASC LIMIT 1")
      .get();
    const decStuId = Number(
      db
        .prepare(
          `INSERT INTO students (nis, name, gender, class_id, join_date, active)
           VALUES ('261201-0099', 'Atlet Desember Lama', 'L', ?, '2026-12-01', 1)`
        )
        .run(classRow.id).lastInsertRowid
    );
    db.prepare(
      `INSERT INTO registrations (reg_no, full_name, gender, parent_name, parent_phone, status, converted_student_id, created_at)
       VALUES ('REG-261201-0099', 'Atlet Desember Lama', 'L', 'Ortu Des', '081200009999', 'diterima', ?, '2026-12-01 10:00:00')`
    ).run(decStuId);

    const backfilled = backfillDecemberStudentLogins(db);
    assert.equal(backfilled, 1);

    const decLogin = await request("POST", "/api/auth/login", {
      username: "2612010099",
      password: "123456",
      portal: "member",
    });
    assert.equal(decLogin.status, 200);
    assert.equal(decLogin.data.user.student_id, decStuId);

    // Running backfill again is idempotent (creates 0 duplicates)
    assert.equal(backfillDecemberStudentLogins(db), 0);

    // Admin closes registration & updates announcement -> public site reflects it & submit returns 403
    const closeSet = await request(
      "PUT",
      "/api/registrations/settings",
      {
        registration_open: "0",
        announcement_banner_closed: "Pendaftaran Belum Dibuka Sementara",
        registration_closed_message: "Pendaftaran gelombang baru belum dibuka.",
      },
      adminToken
    );
    assert.equal(closeSet.status, 200);

    const pubClosed = await request("GET", "/api/public/site");
    assert.equal(pubClosed.data.settings.registration_open, "0");
    assert.equal(
      pubClosed.data.settings.announcement_banner_closed,
      "Pendaftaran Belum Dibuka Sementara"
    );

    const blocked = await request("POST", "/api/public/registrations", {
      full_name: "Ditutup",
      parent_name: "Wali",
      parent_phone: "0812",
    });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.data.error, "Pendaftaran gelombang baru belum dibuka.");
  });

  it("blocks brute-force login attempts after 5 failures", async () => {
    for (let i = 0; i < 5; i++) {
      const fail = await request("POST", "/api/auth/login", {
        username: "bruteforce_user",
        password: "wrongpassword",
      });
      assert.equal(fail.status, 401);
    }
    const locked = await request("POST", "/api/auth/login", {
      username: "bruteforce_user",
      password: "wrongpassword",
    });
    assert.equal(locked.status, 429);
  });

  it("supports admin user management and coach honorarium calculation", async () => {
    const adminRes = await request("POST", "/api/auth/login", {
      username: "admin",
      password: "admin123",
    });
    assert.equal(adminRes.status, 200);
    const adminToken = adminRes.data.token;

    // Create a new admin user via /api/users
    const createU = await request(
      "POST",
      "/api/users",
      {
        username: "operator_tsg",
        password: "operator123",
        role: "admin",
        name: "Operator Klub",
      },
      adminToken
    );
    assert.equal(createU.status, 201);
    assert.equal(createU.data.user.username, "operator_tsg");

    const listU = await request("GET", "/api/users", null, adminToken);
    assert.equal(listU.status, 200);
    assert.ok(listU.data.users.some((u) => u.username === "operator_tsg"));

    const delU = await request(
      "DELETE",
      `/api/users/${createU.data.user.id}`,
      null,
      adminToken
    );
    assert.equal(delU.status, 200);

    // Coach honorarium generate & mark paid
    const month = new Date().toISOString().slice(0, 7);
    const genH = await request(
      "POST",
      "/api/honor/generate",
      { month },
      adminToken
    );
    assert.equal(genH.status, 200);
    assert.ok(genH.data.items.length >= 1);

    const firstCoach = genH.data.items[0];
    const payH = await request(
      "PUT",
      `/api/honor/${firstCoach.coach_id}`,
      {
        period_month: month,
        sessions_count: 5,
        rate_per_session: 120000,
        bonus: 50000,
        kord_pemula: 100000,
        kord_prestasi: 150000,
        pendamping_fisik_prestasi: 75000,
        konsumsi_sabtu_minggu: 40000,
        deduction: 0,
        status: "dibayar",
        notes: "Test transfer",
      },
      adminToken
    );
    assert.equal(payH.status, 200);
    const updated = payH.data.items.find(
      (i) => i.coach_id === firstCoach.coach_id
    );
    assert.equal(updated.kord_pemula, 100000);
    assert.equal(updated.kord_prestasi, 150000);
    assert.equal(updated.pendamping_fisik_prestasi, 75000);
    assert.equal(updated.konsumsi_sabtu_minggu, 40000);
    assert.equal(updated.total_amount, 1015000);
    assert.equal(updated.status, "dibayar");
  });

  it("allows coach to update own profile including photo and change password", async () => {
    const adminForbidden = await request("GET", "/api/coaches/me", null, adminToken);
    assert.equal(adminForbidden.status, 403);

    const meCoach = await request("GET", "/api/coaches/me", null, coachToken);
    assert.equal(meCoach.status, 200);
    const originalName = meCoach.data.coach.name;

    const updateProfile = await request(
      "PUT",
      "/api/coaches/me",
      {
        name: "Ahmad Muhajir Updated",
        phone: "081299998888",
        specialty: "Gaya Bebas & Kupu-Kupu",
        gender: "L",
        birth_place: "Malang",
        birth_date: "1992-08-17",
        address: "Jl. Tirta Sani No. 10, Karangploso",
        photo_data: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==",
      },
      coachToken
    );
    assert.equal(updateProfile.status, 200);
    assert.equal(updateProfile.data.coach.name, "Ahmad Muhajir Updated");
    assert.equal(updateProfile.data.coach.gender, "L");
    assert.equal(updateProfile.data.coach.birth_place, "Malang");
    assert.equal(updateProfile.data.coach.birth_date, "1992-08-17");
    assert.equal(
      updateProfile.data.coach.address,
      "Jl. Tirta Sani No. 10, Karangploso"
    );
    assert.ok(updateProfile.data.coach.photo_data.startsWith("data:image/"));

    const authMe = await request("GET", "/api/auth/me", null, coachToken);
    assert.equal(authMe.status, 200);
    assert.equal(authMe.data.user.name, "Ahmad Muhajir Updated");

    // Restore original name while keeping other tests unaffected
    const restoreProfile = await request(
      "PUT",
      "/api/coaches/me",
      { name: originalName },
      coachToken
    );
    assert.equal(restoreProfile.status, 200);

    const changePw = await request(
      "POST",
      "/api/auth/change-password",
      {
        current_password: "123456",
        new_password: "coachnewpass",
      },
      coachToken
    );
    assert.equal(changePw.status, 200);

    const loginNew = await request("POST", "/api/auth/login", {
      username: "muhajir01",
      password: "coachnewpass",
      portal: "member",
    });
    assert.equal(loginNew.status, 200);

    const revertPw = await request(
      "POST",
      "/api/auth/change-password",
      {
        current_password: "coachnewpass",
        new_password: "123456",
      },
      loginNew.data.token
    );
    assert.equal(revertPw.status, 200);
  });
});
