const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** 한국 시간 기준 오늘 날짜 (YYYY-MM-DD) */
export function todayKST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
}

/** 한국 시간 기준 현재 시각 (HH:MM) */
export function nowTimeKST(): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
}

export function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function isWeekend(iso: string) {
  const day = parseISO(iso).getDay();
  return day === 0 || day === 6;
}

/** "12월 5일 (금)" */
export function formatShort(iso: string) {
  const d = parseISO(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`;
}

/** "12월 5일 금요일" */
export function formatLong(iso: string) {
  const d = parseISO(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEKDAYS[d.getDay()]}요일`;
}

/** 해당 월의 평일(월~금)만 주 단위로 묶어서 반환. 월 밖의 칸은 null */
export function weekdayGrid(year: number, month: number): (string | null)[][] {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const weeks: (string | null)[][] = [];
  let week: (string | null)[] = [null, null, null, null, null];
  let touched = false;
  for (let d = new Date(first); d <= last; d.setDate(d.getDate() + 1)) {
    const dow = d.getDay(); // 0=일
    if (dow === 0 || dow === 6) {
      if (dow === 6 && touched) {
        weeks.push(week);
        week = [null, null, null, null, null];
        touched = false;
      }
      continue;
    }
    week[dow - 1] = toISO(d);
    touched = true;
  }
  if (touched) weeks.push(week);
  return weeks;
}

export function monthRange(year: number, month: number) {
  return { from: toISO(new Date(year, month, 1)), to: toISO(new Date(year, month + 1, 0)) };
}
