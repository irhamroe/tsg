export type UserRole = "admin" | "coach" | "parent";

export type AttendanceStatus = "hadir" | "izin" | "sakit" | "alpha";

export type SppStatus = "belum_lunas" | "sebagian" | "lunas";

export type MembershipStatus = "aktif" | "cuti" | "nonaktif";

export interface User {
  id: number;
  username: string;
  role: UserRole;
  name: string;
  coach_id: number | null;
  student_id: number | null;
}

export interface SwimClass {
  id: number;
  name: string;
  category: string;
  description: string;
  schedule_info: string;
  sessions_per_week: number;
  monthly_fee: number;
  leave_fee: number;
  active: number;
  active_students_count?: number;
}

export interface Coach {
  id: number;
  code: string;
  name: string;
  phone: string;
  specialty: string;
  gender?: string;
  birth_place?: string;
  birth_date?: string;
  address?: string;
  assigned_class_id: number | null;
  assigned_class_name?: string | null;
  photo_data?: string;
  active: number;
  user_id?: number | null;
  login_username?: string | null;
  login_active?: number | null;
}

export interface Student {
  id: number;
  nis: string;
  name: string;
  nickname?: string;
  gender: "L" | "P";
  birth_place?: string;
  birth_date: string;
  address?: string;
  school_origin?: string;
  school_grade?: string;
  shirt_size?: string;
  has_swimming_course?: string;
  student_photo?: string;
  parent_name: string;
  parent_phone: string;
  class_id: number;
  class_name: string;
  class_category?: string;
  learning_period: string;
  level_name: string;
  training_location?: string;
  membership_status: MembershipStatus;
  monthly_fee: number;
  leave_fee: number;
  join_date: string;
  active: number;
  notes: string;
  parent_username?: string | null;
}

export interface ScheduleItem {
  id: number;
  class_id: number;
  class_name: string;
  class_category: string;
  coach_id: number | null;
  coach_name: string | null;
  day_of_week: string;
  start_time: string;
  end_time: string;
  location: string;
  notes: string;
  sessions_per_week?: number;
}

export interface StudentLeave {
  id: number;
  student_id: number;
  start_month: string;
  end_month: string;
  reason: string;
  leave_fee: number;
  status: "aktif" | "selesai";
  created_at: string;
}

export interface StudentClassHistory {
  id: number;
  student_id: number;
  from_class_id: number | null;
  to_class_id: number;
  from_class_name: string | null;
  to_class_name: string;
  from_level: string;
  to_level: string;
  effective_date: string;
  reason: string;
  recorded_by_name?: string | null;
}

export interface StudentAttendanceRow {
  student_id: number;
  nis: string;
  student_name: string;
  gender: "L" | "P";
  membership_status?: MembershipStatus;
  parent_name: string;
  parent_phone: string;
  class_id: number;
  class_name: string;
  attendance_id: number | null;
  status: AttendanceStatus | null;
  notes: string | null;
  updated_at: string | null;
  recorded_by_name: string | null;
}

export interface StudentAttendanceRecap {
  student_id: number;
  nis: string;
  student_name: string;
  class_name: string;
  hadir: number;
  izin: number;
  sakit: number;
  alpha: number;
  total_recorded: number;
}

export interface CoachAttendanceRow {
  coach_id: number;
  code: string;
  coach_name: string;
  phone: string;
  specialty: string;
  coach_photo?: string | null;
  assigned_class_id: number | null;
  assigned_class_name: string | null;
  taught_class_id?: number | null;
  taught_class_name?: string | null;
  location?: string | null;
  attendance_id: number | null;
  status: AttendanceStatus | null;
  check_in_time: string | null;
  check_out_time?: string | null;
  session_topic: string | null;
  photo_data?: string | null;
  check_out_photo_data?: string | null;
  notes: string | null;
  updated_at: string | null;
  recorded_by_name: string | null;
}

export interface CoachAttendanceRecap {
  coach_id: number;
  code: string;
  coach_name: string;
  assigned_class_name: string | null;
  hadir: number;
  izin: number;
  sakit: number;
  alpha: number;
  total_recorded: number;
}

export interface SppPayment {
  id: number;
  invoice_no: string;
  receipt_no: string | null;
  student_id: number;
  student_name: string;
  membership_status?: MembershipStatus;
  nis: string;
  parent_name: string;
  parent_phone: string;
  class_id: number;
  class_name: string;
  billing_month: string;
  bill_type?: "reguler" | "cuti";
  base_amount?: number;
  discount_amount?: number;
  amount: number;
  paid_amount: number;
  status: SppStatus;
  payment_method: string;
  paid_at: string;
  notes: string;
  recorded_by_name: string | null;
}

export interface StudentReport {
  id: number;
  student_id: number;
  student_name: string;
  nis: string;
  parent_name?: string;
  class_id: number;
  class_name: string;
  coach_id: number | null;
  coach_name: string | null;
  report_type: "kenaikan_level" | "perpindahan_prestasi";
  period: string;
  test_date: string;
  current_level: string;
  target_level: string;
  score_breathing: number;
  score_kick: number;
  score_stroke: number;
  score_endurance: number;
  score_discipline: number;
  result: "lulus" | "belum_lulus" | "rekomendasi_prestasi";
  coach_notes: string;
}

export interface CompetitionRecord {
  id: number;
  student_id: number;
  student_name: string;
  student_gender?: "L" | "P";
  nis: string;
  class_name: string;
  competition_name: string;
  competition_date: string;
  stroke: string;
  distance_m: number;
  pool_length_m: number;
  time_seconds: number;
  limit_seconds: number | null;
  placement: string;
  notes: string;
}

export interface GalleryItem {
  id: number;
  title: string;
  category: string;
  caption: string;
  image_url: string;
  published: number;
  created_at: string;
}

export interface NewsItem {
  id: number;
  title: string;
  category: string;
  excerpt: string;
  content: string;
  image_url: string;
  author_name: string;
  published_date: string;
  published: number;
  created_at: string;
}

export type RegistrationStatus = "baru" | "diproses" | "diterima" | "ditolak";

export interface RegistrationItem {
  id: number;
  reg_no: string;
  full_name: string;
  nickname: string;
  gender: "L" | "P";
  birth_place: string;
  birth_date: string;
  address: string;
  phone: string;
  school_origin: string;
  school_grade: string;
  shirt_size: string;
  has_swimming_course: string;
  training_location: string;
  student_photo: string;
  desired_class_id: number | null;
  desired_class_name?: string | null;
  desired_class_monthly_fee?: number | null;
  parent_name: string;
  parent_phone: string;
  status: RegistrationStatus;
  admin_notes: string;
  converted_student_id: number | null;
  converted_nis?: string | null;
  login_username?: string | null;
  created_at: string;
}

export interface RegistrationLocation {
  id: number;
  name: string;
  address: string;
  quota: number | null;
  active: number;
  registered_count: number;
  remaining_quota: number | null;
}

export interface RegistrationBankAccount {
  bank_name: string;
  bank_logo: string;
  account_number: string;
  account_holder: string;
}

export interface RegistrationSettings {
  registration_open: string;
  registration_min_age: string;
  registration_max_age: string;
  announcement_banner_enabled: string;
  announcement_banner: string;
  announcement_banner_closed: string;
  registration_title: string;
  registration_subtitle: string;
  registration_shirt_sizes: string;
  registration_success_message: string;
  registration_closed_message: string;
  registration_payment_instruction: string;
  registration_payment_bank_name: string;
  registration_payment_bank_logo: string;
  registration_payment_account_number: string;
  registration_payment_account_holder: string;
  registration_payment_accounts: string;
  registration_payment_fee_amount: string;
  registration_payment_shirt_fee: string;
  registration_payment_whatsapp: string;
}

export interface PublicSiteData {
  settings: Record<string, string>;
  classes: SwimClass[];
  schedules: ScheduleItem[];
  coaches: Array<{
    id: number;
    code: string;
    name: string;
    specialty: string;
    assigned_class_name: string | null;
  }>;
  gallery: GalleryItem[];
  news: NewsItem[];
  achievements: Array<{
    id: number;
    competition_name: string;
    competition_date: string;
    stroke: string;
    distance_m: number;
    pool_length_m: number;
    time_seconds: number;
    placement: string;
    student_name: string;
    class_name: string;
  }>;
  stats: {
    total_students: number;
    total_coaches: number;
    total_classes: number;
    total_achievements: number;
  };
  registration_locations?: RegistrationLocation[];
}

export interface DashboardData {
  date: string;
  month: string;
  counts: {
    active_students: number;
    active_coaches: number;
    active_classes: number;
  };
  student_attendance_today: {
    hadir: number;
    izin: number;
    sakit: number;
    alpha: number;
    total_recorded: number;
  };
  coach_attendance_today: {
    hadir: number;
    izin: number;
    sakit: number;
    alpha: number;
    total_recorded: number;
  };
  my_coach_attendance_today: {
    status: AttendanceStatus;
    check_in_time: string;
    session_topic: string;
  } | null;
  classes_breakdown: Array<{
    id: number;
    name: string;
    schedule_info: string;
    monthly_fee: number;
    student_count: number;
  }>;
  spp_summary: {
    month: string;
    total_bills: number;
    total_billed: number;
    total_collected: number;
    total_outstanding: number;
    lunas_count: number;
    sebagian_count: number;
    belum_lunas_count: number;
  } | null;
  recent_payments: Array<{
    id: number;
    receipt_no: string | null;
    invoice_no: string;
    billing_month: string;
    paid_amount: number;
    status: SppStatus;
    payment_method: string;
    paid_at: string;
    student_name: string;
    class_name: string;
  }>;
  new_registrations_count?: number;
  new_registrations?: Array<{
    id: number;
    reg_no: string;
    full_name: string;
    training_location: string;
    desired_class_name: string | null;
    created_at: string;
  }>;
}

export interface UserAccountItem {
  id: number;
  username: string;
  role: UserRole;
  name: string;
  coach_id: number | null;
  coach_name?: string | null;
  coach_code?: string | null;
  student_id: number | null;
  student_name?: string | null;
  student_nis?: string | null;
  active: number;
  created_at: string;
}

export interface CoachHonorariumRow {
  coach_id: number;
  coach_code: string;
  coach_name: string;
  specialty: string;
  default_rate: number;
  attended_sessions: number;
  honor_id: number | null;
  sessions_count: number;
  rate_per_session: number;
  bonus: number;
  kord_pemula: number;
  kord_prestasi: number;
  pendamping_fisik_prestasi: number;
  konsumsi_sabtu_minggu: number;
  deduction: number;
  total_amount: number;
  status: "draft" | "dibayar";
  paid_at: string;
  notes: string;
  is_saved: number;
}
