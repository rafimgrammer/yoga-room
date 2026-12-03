import { supabase, DEMO } from "./supabase";
import { SLOTS } from "./config";
import { todayKST, parseISO, toISO } from "./date";

export interface DayStatus {
  bookedSlots: string[];
  blockedReason: string | null;
}
export type RangeStatus = Record<string, { booked: number; blocked: string | null }>;

export interface ReservationInput {
  date: string;
  timeSlot: string;
  representativeName: string;
  studentId: string;
  phoneNumber: string;
  otherRenters: string[];
  idCard: Blob;
}

export interface Reservation {
  id: string;
  code: string;
  date: string;
  time_slot: string;
  representative_name: string;
  student_id: string;
  phone_number: string;
  total_renters: number;
  other_renters: string[];
  id_card_path: string;
  status: "confirmed" | "cancelled";
  created_at: string;
}

export interface BlockedDate {
  date: string;
  reason: string;
}

function errMessage(e: unknown, fallback: string) {
  if (e && typeof e === "object" && "message" in e && typeof e.message === "string" && e.message) return e.message;
  return fallback;
}

/* ------------------------------------------------------------------ */
/* 데모 모드: Supabase 연결 전에도 화면을 확인할 수 있게 가짜 데이터 사용 */
/* ------------------------------------------------------------------ */
const demoBooked = new Map<string, Set<string>>();
function demoSeed(date: string): Set<string> {
  if (!demoBooked.has(date)) {
    const n = parseISO(date).getDate();
    const s = new Set<string>();
    SLOTS.forEach((slot, i) => {
      if ((n * 7 + i * 3) % 5 === 0 || (n % 6 === 0 && i < 4)) s.add(slot);
    });
    if (n % 11 === 0) SLOTS.forEach((slot) => s.add(slot));
    demoBooked.set(date, s);
  }
  return demoBooked.get(date)!;
}
function demoBlocked(date: string) {
  const d = parseISO(date);
  if (d.getMonth() === 11 && d.getDate() === 25) return "성탄절에는 요가실을 운영하지 않습니다.";
  if (d.getDate() === 17) return "시설 점검으로 운영하지 않습니다.";
  return null;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------------ */
/* 방문자용                                                             */
/* ------------------------------------------------------------------ */
export async function getDayStatus(date: string): Promise<DayStatus> {
  if (DEMO) {
    await wait(350);
    return { bookedSlots: [...demoSeed(date)], blockedReason: demoBlocked(date) };
  }
  const { data, error } = await supabase!.rpc("get_day_status", { p_date: date });
  if (error) throw new Error("예약 현황을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
  return data as DayStatus;
}

export async function getRangeStatus(from: string, to: string): Promise<RangeStatus> {
  const out: RangeStatus = {};
  if (DEMO) {
    await wait(200);
    for (let d = parseISO(from); d <= parseISO(to); d.setDate(d.getDate() + 1)) {
      const iso = toISO(d);
      out[iso] = { booked: demoSeed(iso).size, blocked: demoBlocked(iso) };
    }
    return out;
  }
  const { data, error } = await supabase!.rpc("get_range_status", { p_from: from, p_to: to });
  if (error) throw new Error("달력 정보를 불러오지 못했습니다.");
  for (const row of data as { date: string; booked_count: number; blocked_reason: string | null }[]) {
    out[row.date] = { booked: row.booked_count, blocked: row.blocked_reason };
  }
  return out;
}

export async function createReservation(input: ReservationInput): Promise<{ code: string }> {
  if (DEMO) {
    await wait(900);
    const set = demoSeed(input.date);
    if (set.has(input.timeSlot)) throw new Error("방금 다른 사람이 이 시간대를 예약했습니다. 다른 시간을 선택해 주세요.");
    set.add(input.timeSlot);
    return { code: Math.random().toString(16).slice(2, 10).toUpperCase() };
  }

  // 1) 학생증 사진 업로드 — 추측 불가능한 무작위 파일명, 비공개 버킷, 덮어쓰기 금지
  const path = `${crypto.randomUUID()}.jpg`;
  const up = await supabase!.storage.from("id-cards").upload(path, input.idCard, {
    contentType: "image/jpeg",
    upsert: false,
  });
  if (up.error) throw new Error("학생증 사진을 올리지 못했습니다. 사진 용량을 줄이거나 다시 시도해 주세요.");

  // 2) 예약 생성 — 모든 규칙은 서버 함수에서 다시 검증됨
  const { data, error } = await supabase!.rpc("create_reservation", {
    p_date: input.date,
    p_time_slot: input.timeSlot,
    p_representative_name: input.representativeName,
    p_student_id: input.studentId,
    p_phone_number: input.phoneNumber,
    p_other_renters: input.otherRenters,
    p_id_card_path: path,
  });
  if (error) throw new Error(errMessage(error, "예약에 실패했습니다. 다시 시도해 주세요."));
  return data as { code: string };
}

/* ------------------------------------------------------------------ */
/* 관리자용 (로그인 + admins 테이블에 등록된 계정만 RLS 통과)             */
/* ------------------------------------------------------------------ */
function need() {
  if (!supabase) throw new Error("Supabase가 연결되지 않았습니다. .env 설정을 확인해 주세요.");
  return supabase;
}

export async function adminSignIn(email: string, password: string) {
  const sb = need();
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error("이메일 또는 비밀번호가 올바르지 않습니다.");
  const { data: ok } = await sb.rpc("is_admin");
  if (!ok) {
    await sb.auth.signOut();
    throw new Error("관리자로 등록되지 않은 계정입니다.");
  }
}

export async function adminSignOut() {
  await need().auth.signOut();
}

export async function adminCheck(): Promise<boolean> {
  if (!supabase) return false;
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return false;
  const { data } = await supabase.rpc("is_admin");
  return !!data;
}

export async function adminListReservations(from: string, to: string): Promise<Reservation[]> {
  const { data, error } = await need()
    .from("reservations")
    .select("*")
    .gte("date", from)
    .lte("date", to)
    .order("date")
    .order("time_slot");
  if (error) throw new Error(errMessage(error, "예약 목록을 불러오지 못했습니다."));
  return data as Reservation[];
}

export async function adminCancel(id: string) {
  const { error } = await need()
    .from("reservations")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(errMessage(error, "취소하지 못했습니다."));
}

export async function adminIdCardUrl(path: string) {
  const { data, error } = await need().storage.from("id-cards").createSignedUrl(path, 60);
  if (error || !data) throw new Error("학생증 사진을 열 수 없습니다.");
  return data.signedUrl;
}

export async function adminListBlocked(): Promise<BlockedDate[]> {
  const { data, error } = await need().from("blocked_dates").select("*").gte("date", todayKST()).order("date");
  if (error) throw new Error(errMessage(error, "휴관일을 불러오지 못했습니다."));
  return data as BlockedDate[];
}

export async function adminAddBlocked(date: string, reason: string) {
  const { error } = await need()
    .from("blocked_dates")
    .upsert({ date, reason: reason.trim() || "이 날은 요가실을 운영하지 않습니다." });
  if (error) throw new Error(errMessage(error, "휴관일을 추가하지 못했습니다."));
}

export async function adminRemoveBlocked(date: string) {
  const { error } = await need().from("blocked_dates").delete().eq("date", date);
  if (error) throw new Error(errMessage(error, "휴관일을 삭제하지 못했습니다."));
}
