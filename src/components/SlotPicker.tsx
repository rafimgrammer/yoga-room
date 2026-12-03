import type { CSSProperties } from "react";
import { SLOTS, slotLabel } from "../lib/config";
import { nowTimeKST, todayKST } from "../lib/date";
import type { DayStatus } from "../lib/api";
import { Alert, Check } from "./icons";

interface Props {
  date: string;
  status: DayStatus | null;
  loading: boolean;
  error: string;
  value: string;
  onChange: (slot: string) => void;
  onRetry: () => void;
}

export default function SlotPicker({ date, status, loading, error, value, onChange, onRetry }: Props) {
  if (!date) return <p className="placeholder">위 달력에서 날짜를 먼저 골라 주세요.</p>;
  if (error)
    return (
      <div className="note note-error">
        <Alert /> {error} <button type="button" className="link-btn" onClick={onRetry}>다시 불러오기</button>
      </div>
    );
  if (status?.blockedReason)
    return <div className="note note-error"><Alert /> {status.blockedReason}</div>;

  const isToday = date === todayKST();
  const now = nowTimeKST();

  return (
    <ul className={`slots${loading ? " is-loading" : ""}`} aria-busy={loading}>
      {SLOTS.map((slot, i) => {
        const booked = !!status?.bookedSlots.includes(slot);
        const passed = isToday && slot.split("-")[0] <= now;
        const disabled = loading || booked || passed;
        const selected = value === slot;
        const state = loading ? "확인 중" : passed ? "지난 시간" : booked ? "예약 마감" : selected ? "선택됨" : "예약 가능";
        return (
          <li key={slot} style={{ "--i": i } as CSSProperties}>
            <button
              type="button"
              className={`slot${selected ? " is-selected" : ""}${booked ? " is-booked" : ""}${passed ? " is-passed" : ""}`}
              disabled={disabled}
              aria-pressed={selected}
              onClick={() => onChange(slot)}
            >
              <span className="slot-time">{slotLabel(slot)}</span>
              <span className="slot-state">
                {selected && <Check size={16} />}
                {state}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
