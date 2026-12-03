import { SLOTS } from "../lib/config";

/** 5칸짜리 막대: 채워진 칸 = 예약이 끝난(또는 지난) 타임 */
export default function Meter({ used }: { used: number }) {
  return (
    <span className="meter" aria-hidden>
      {SLOTS.map((s, i) => <i key={s} className={i < used ? "on" : ""} />)}
    </span>
  );
}
