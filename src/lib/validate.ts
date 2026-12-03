export function formatPhone(raw: string) {
  const d = raw.replace(/\D/g, "").slice(0, 11);
  if (d.length < 4) return d;
  if (d.length < 8) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
}

export const validators = {
  name: (v: string) => (v.trim() ? (v.trim().length > 20 ? "20자 이내로 입력해 주세요." : "") : "이름을 입력해 주세요."),
  studentId: (v: string) =>
    !v ? "학번을 입력해 주세요." : /^\d{8,10}$/.test(v) ? "" : "학번은 숫자 8~10자리입니다.",
  phone: (v: string) =>
    !v ? "전화번호를 입력해 주세요." : /^010-\d{4}-\d{4}$/.test(v) ? "" : "010-0000-0000 형식으로 입력해 주세요.",
};
