import { useEffect, useMemo, useState } from "react";
import { getRangeStatus, type RangeStatus } from "../lib/api";
import { SLOTS } from "../lib/config";
import { monthRange, nowTimeKST, parseISO, todayKST, weekdayGrid, formatShort } from "../lib/date";
import Meter from "./Meter";
import { ChevronLeft, ChevronRight } from "./icons";

interface Props {
  value: string;
  onChange: (iso: string) => void;
}

const HEAD = ["월", "화", "수", "목", "금"];

/** 오늘이면 이미 시작된 타임도 "쓸 수 없는 칸"으로 셉니다 */
function passedToday(iso: string, today: string) {
  if (iso !== today) return 0;
  const now = nowTimeKST();
  return SLOTS.filter((s) => s.split("-")[0] <= now).length;
}

export default function CalendarPicker({ value, onChange }: Props) {
  const today = todayKST();
  const t = parseISO(today);
  const [view, setView] = useState({ y: t.getFullYear(), m: t.getMonth() });
  const [status, setStatus] = useState<RangeStatus>({});
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const { from, to } = monthRange(view.y, view.m);
    setFailed(false);
    getRangeStatus(from, to)
      .then((s) => alive && setStatus((prev) => ({ ...prev, ...s })))
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [view.y, view.m]);

  const weeks = useMemo(() => weekdayGrid(view.y, view.m), [view.y, view.m]);
  const canPrev = view.y > t.getFullYear() || (view.y === t.getFullYear() && view.m > t.getMonth());
  const move = (delta: number) =>
    setView(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  const blockedThisMonth = Object.entries(status)
    .filter(([iso, s]) => s.blocked && iso >= today && parseISO(iso).getMonth() === view.m && parseISO(iso).getFullYear() === view.y)
    .sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="cal">
      <div className="cal-bar">
        <button type="button" className="icon-btn" onClick={() => move(-1)} disabled={!canPrev} aria-label="이전 달">
          <ChevronLeft />
        </button>
        <p className="cal-month" aria-live="polite">{view.y}년 {view.m + 1}월</p>
        <button type="button" className="icon-btn" onClick={() => move(1)} aria-label="다음 달">
          <ChevronRight />
        </button>
      </div>

      <div className="cal-grid" role="grid" aria-label={`${view.y}년 ${view.m + 1}월 평일 달력`}>
        {HEAD.map((h) => <span key={h} className="cal-dow" role="columnheader">{h}</span>)}
        {weeks.flat().map((iso, i) => {
          if (!iso) return <span key={`e${i}`} className="cal-empty" />;
          const s = status[iso];
          const past = iso < today;
          const used = Math.min(SLOTS.length, Math.max(s?.booked ?? 0, 0) + passedToday(iso, today));
          // 오늘은 "지난 타임 + 예약된 타임"이 겹칠 수 있어 막대는 근사치, 마감 판정은 확실한 경우만
          const full = !!s && (s.booked >= SLOTS.length || passedToday(iso, today) >= SLOTS.length);
          const blocked = s?.blocked ?? null;
          const disabled = past || !!blocked || full;
          const selected = iso === value;
          const left = SLOTS.length - used;
          let tag = "";
          if (blocked) tag = "휴관";
          else if (!past && full) tag = "마감";
          else if (iso === today) tag = "오늘";
          const label = `${formatShort(iso)}, ${
            past ? "지난 날짜" : blocked ? `휴관: ${blocked}` : full ? "예약 마감" : s ? `${left}타임 남음` : "확인 중"
          }`;
          return (
            <button
              key={iso}
              type="button"
              role="gridcell"
              className={`cal-day${selected ? " is-selected" : ""}${past ? " is-past" : ""}${blocked ? " is-blocked" : ""}${full && !past ? " is-full" : ""}`}
              disabled={disabled}
              aria-pressed={selected}
              aria-label={label}
              title={blocked ?? undefined}
              onClick={() => onChange(iso)}
            >
              <span className="cal-num">{parseISO(iso).getDate()}</span>
              {tag ? <span className="cal-tag">{tag}</span> : <span className="cal-tag" />}
              {!past && !blocked && s && <Meter used={used} />}
            </button>
          );
        })}
      </div>

      <div className="cal-legend">
        <span className="legend-item"><Meter used={2} /> 막대 한 칸이 2시간 한 타임, 채워진 칸은 이미 예약됐어요</span>
      </div>
      {failed && <p className="note note-error">달력 정보를 불러오지 못했습니다. 날짜를 누르면 다시 확인합니다.</p>}
      {blockedThisMonth.length > 0 && (
        <ul className="closed-list">
          {blockedThisMonth.map(([iso, s]) => (
            <li key={iso}><strong>{formatShort(iso)}</strong> {s.blocked}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
