/** 운영 시간대. supabase/schema.sql 의 yoga_slots() 와 같아야 합니다. */
export const SLOTS = ["12:00-14:00", "14:00-16:00", "16:00-18:00", "18:00-20:00", "20:00-22:00"] as const;
export type Slot = (typeof SLOTS)[number];

export const MAX_PEOPLE = 20;
export const CONTACT = "카카오톡 채널 [한림대학교 사생위원회]";
export const ORG = "한림대학교 사생위원회";

export function slotLabel(slot: string) {
  const [a, b] = slot.split("-");
  return `${a} – ${b}`;
}
