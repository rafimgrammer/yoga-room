import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from "react";
import {
  adminAddBlocked, adminCancel, adminCheck, adminIdCardUrl, adminListBlocked, adminListReservations,
  adminRemoveBlocked, adminSignIn, adminSignOut, type BlockedDate, type Reservation,
} from "../lib/api";
import { DEMO } from "../lib/supabase";
import { ORG, slotLabel } from "../lib/config";
import { formatShort, parseISO, toISO, todayKST } from "../lib/date";
import { X } from "../components/icons";

export default function AdminPage() {
  const [state, setState] = useState<"checking" | "out" | "in">("checking");

  useEffect(() => {
    adminCheck().then((ok) => setState(ok ? "in" : "out"));
  }, []);

  return (
    <div className="page admin">
      <header className="admin-head">
        <a className="brand" href="/"><span className="brand-mark" aria-hidden />{ORG}</a>
        <h1 className="admin-title">요가실 예약 관리</h1>
        {state === "in" && (
          <button className="btn btn-quiet" onClick={async () => { await adminSignOut(); setState("out"); }}>로그아웃</button>
        )}
      </header>
      {DEMO ? (
        <p className="note">Supabase가 연결되지 않은 미리보기 모드라 관리자 기능을 쓸 수 없습니다. README의 설정 순서를 따라 주세요.</p>
      ) : state === "checking" ? (
        <p className="placeholder">확인 중...</p>
      ) : state === "out" ? (
        <Login onIn={() => setState("in")} />
      ) : (
        <Dashboard />
      )}
    </div>
  );
}

// 테스트용: 두 환경변수가 있으면 비밀번호 "1234" 하나로 테스트 관리자 계정에 로그인합니다.
// 실제 운영 전에는 Netlify에서 두 값을 지워 주세요.
const TEST_EMAIL = import.meta.env.VITE_TEST_ADMIN_EMAIL as string | undefined;
const TEST_PW = import.meta.env.VITE_TEST_ADMIN_PASSWORD as string | undefined;
const TEST_MODE = !!(TEST_EMAIL && TEST_PW);
const TEST_PIN = "1234";

function Login({ onIn }: { onIn: () => void }) {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      if (TEST_MODE) {
        if (pw !== TEST_PIN) throw new Error("비밀번호가 올바르지 않습니다.");
        await adminSignIn(TEST_EMAIL!, TEST_PW!);
      } else {
        await adminSignIn(email, pw);
      }
      onIn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "로그인하지 못했습니다.");
      setShake((n) => n + 1);
    } finally { setBusy(false); }
  };
  return (
    <form className="login" onSubmit={submit}>
      <h2 className="step-title">관리자 로그인</h2>
      {TEST_MODE && <p className="field-help">테스트 모드: 비밀번호만 입력하면 됩니다.</p>}
      {!TEST_MODE && (
        <div className="field">
          <label className="field-label" htmlFor="em">이메일</label>
          <input id="em" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
        </div>
      )}
      <div className="field">
        <label className="field-label" htmlFor="pw">비밀번호</label>
        <input id="pw" key={shake} className={`input${shake ? " is-shake" : ""}`} type="password" value={pw}
          onChange={(e) => setPw(e.target.value)} autoComplete="current-password"
          inputMode={TEST_MODE ? "numeric" : undefined} required />
      </div>
      {err && <p className="field-error">{err}</p>}
      <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "로그인 중..." : "로그인"}</button>
    </form>
  );
}

function addDays(iso: string, n: number) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

function Dashboard() {
  const [from, setFrom] = useState(todayKST());
  const [rows, setRows] = useState<Reservation[]>([]);
  const [showCancelled, setShowCancelled] = useState(false);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [image, setImage] = useState<{ url: string; who: string } | null>(null);
  const to = addDays(from, 6);

  const load = useCallback(async () => {
    setLoading(true); setErr("");
    try { setRows(await adminListReservations(from, to)); }
    catch (e) { setErr(e instanceof Error ? e.message : "불러오지 못했습니다."); }
    finally { setLoading(false); }
  }, [from, to]);
  useEffect(() => { load(); }, [load]);

  const visible = rows.filter((r) => showCancelled || r.status === "confirmed");
  const byDate = visible.reduce<Record<string, Reservation[]>>((acc, r) => {
    (acc[r.date] ||= []).push(r);
    return acc;
  }, {});

  const cancel = async (r: Reservation) => {
    if (!window.confirm(`${formatShort(r.date)} ${slotLabel(r.time_slot)} ${r.representative_name} 예약을 취소할까요?`)) return;
    try { await adminCancel(r.id); load(); }
    catch (e) { setErr(e instanceof Error ? e.message : "취소하지 못했습니다."); }
  };
  const openId = async (r: Reservation) => {
    try { setImage({ url: await adminIdCardUrl(r.id_card_path), who: `${r.representative_name} (${r.student_id})` }); }
    catch (e) { setErr(e instanceof Error ? e.message : "사진을 열 수 없습니다."); }
  };

  return (
    <div className="admin-body">
      <section className="admin-card">
        <div className="admin-toolbar">
          <button className="btn btn-quiet" onClick={() => setFrom(addDays(from, -7))}>이전 7일</button>
          <input type="date" className="input input-date" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
          <button className="btn btn-quiet" onClick={() => setFrom(addDays(from, 7))}>다음 7일</button>
          <label className="check-inline">
            <input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} /> 취소된 예약도 보기
          </label>
        </div>
        <p className="field-help">{formatShort(from)}부터 {formatShort(to)}까지, 확정 {rows.filter((r) => r.status === "confirmed").length}건</p>
        {err && <p className="note note-error">{err}</p>}
        {loading ? <p className="placeholder">불러오는 중...</p> : Object.keys(byDate).length === 0 ? (
          <p className="placeholder">이 기간에는 예약이 없습니다.</p>
        ) : (
          Object.entries(byDate).map(([d, list]) => (
            <div key={d} className="admin-day">
              <h3 className="admin-day-title">{formatShort(d)}</h3>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr><th>시간</th><th>대표자</th><th>학번</th><th>전화번호</th><th>인원</th><th>함께 이용</th><th>예약번호</th><th /></tr>
                  </thead>
                  <tbody>
                    {list.map((r, i) => (
                      <tr key={r.id} className={r.status === "cancelled" ? "is-cancelled" : ""} style={{ "--i": i } as CSSProperties}>
                        <td>{slotLabel(r.time_slot)}</td>
                        <td>{r.representative_name}</td>
                        <td>{r.student_id}</td>
                        <td><a href={`tel:${r.phone_number}`}>{r.phone_number}</a></td>
                        <td>{r.total_renters}명</td>
                        <td>{r.other_renters.join(", ") || "없음"}</td>
                        <td><code>{r.code}</code></td>
                        <td className="row-actions">
                          <button className="btn btn-quiet btn-sm" onClick={() => openId(r)}>학생증</button>
                          {r.status === "confirmed"
                            ? <button className="btn btn-danger btn-sm" onClick={() => cancel(r)}>취소</button>
                            : <span className="muted">취소됨</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        )}
      </section>

      <BlockedManager />

      {image && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="학생증 사진" onClick={() => setImage(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <strong>{image.who}</strong>
              <button className="icon-btn" onClick={() => setImage(null)} aria-label="닫기"><X /></button>
            </div>
            <img src={image.url} alt={`${image.who} 학생증`} />
            <p className="field-help">보안을 위해 이 링크는 60초 후 만료됩니다.</p>
          </div>
        </div>
      )}
    </div>
  );
}

function BlockedManager() {
  const [list, setList] = useState<BlockedDate[]>([]);
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    adminListBlocked().then(setList).catch((e) => setErr(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!date) return;
    try { await adminAddBlocked(date, reason); setDate(""); setReason(""); load(); }
    catch (e) { setErr(e instanceof Error ? e.message : "추가하지 못했습니다."); }
  };

  return (
    <section className="admin-card">
      <h2 className="step-title">휴관일</h2>
      <p className="field-help">추가한 날짜는 예약 페이지 달력에서 막히고, 적어 둔 사유가 그대로 안내됩니다.</p>
      <form className="admin-toolbar" onSubmit={add}>
        <input type="date" className="input input-date" value={date} min={todayKST()} onChange={(e) => setDate(e.target.value)} required />
        <input className="input" placeholder="사유 (예: 시설 점검으로 운영하지 않습니다.)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <button className="btn btn-primary">휴관일 추가</button>
      </form>
      {err && <p className="note note-error">{err}</p>}
      {list.length === 0 ? <p className="placeholder">예정된 휴관일이 없습니다.</p> : (
        <ul className="closed-list">
          {list.map((b) => (
            <li key={b.date}>
              <strong>{formatShort(b.date)}</strong> {b.reason}
              <button className="link-btn" onClick={async () => { await adminRemoveBlocked(b.date); load(); }}>삭제</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
