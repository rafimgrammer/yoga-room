import { useState, type KeyboardEvent } from "react";
import { MAX_PEOPLE } from "../lib/config";
import { Plus, X } from "./icons";

interface Props {
  leader: string;
  value: string[];
  onChange: (names: string[]) => void;
}

export default function PeopleInput({ leader, value, onChange }: Props) {
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState("");
  const full = value.length >= MAX_PEOPLE - 1;

  const add = () => {
    const names = draft.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
    if (!names.length) return;
    if (names.some((n) => n.length > 20)) { setErr("이름은 20자 이내로 입력해 주세요."); return; }
    const next = [...value, ...names].slice(0, MAX_PEOPLE - 1);
    onChange(next);
    setDraft("");
    setErr(next.length < value.length + names.length ? `최대 ${MAX_PEOPLE}명까지 예약할 수 있습니다.` : "");
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return; // 한글 조합 중 Enter 무시
    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); }
    else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1));
  };

  return (
    <div className="people">
      <div className="field-label-row">
        <label htmlFor="companion" className="field-label">함께 이용하는 사람</label>
        <span className="total-pill" aria-live="polite">총 <strong>{1 + value.length}</strong>명</span>
      </div>
      <p className="field-help">대표자를 뺀 나머지 인원의 이름을 적어 주세요. 혼자 쓰면 비워 두면 됩니다.</p>

      <ul className="chips" aria-label="이용자 목록">
        <li className="chip chip-leader">{leader.trim() || "대표자"} <small>대표</small></li>
        {value.map((n, i) => (
          <li key={`${n}-${i}`} className="chip">
            {n}
            <button type="button" className="chip-x" aria-label={`${n} 빼기`} onClick={() => onChange(value.filter((_, j) => j !== i))}>
              <X size={14} />
            </button>
          </li>
        ))}
      </ul>

      <div className="input-row">
        <input
          id="companion"
          className="input"
          value={draft}
          placeholder={full ? "최대 인원에 도달했습니다" : "이름 입력 후 Enter"}
          disabled={full}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          onBlur={add}
          autoComplete="off"
        />
        <button type="button" className="btn btn-quiet" onClick={add} disabled={full || !draft.trim()}>
          <Plus size={16} /> 추가
        </button>
      </div>
      {err && <p className="field-error">{err}</p>}
    </div>
  );
}
