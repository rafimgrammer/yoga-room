import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Step from "../components/Step";
import CalendarPicker from "../components/CalendarPicker";
import SlotPicker from "../components/SlotPicker";
import PeopleInput from "../components/PeopleInput";
import IdUpload from "../components/IdUpload";
import { Alert, Calendar, Chat, Check, Clock, Users } from "../components/icons";
import { createReservation, getDayStatus, type DayStatus } from "../lib/api";
import { CONTACT, ORG, slotLabel } from "../lib/config";
import { formatLong, formatShort } from "../lib/date";
import { formatPhone, validators } from "../lib/validate";
import { DEMO } from "../lib/supabase";

type Field = "name" | "studentId" | "phone";

interface Done {
  code: string;
  date: string;
  slot: string;
  name: string;
  total: number;
}

export default function BookingPage() {
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState("");
  const [day, setDay] = useState<DayStatus | null>(null);
  const [dayLoading, setDayLoading] = useState(false);
  const [dayError, setDayError] = useState("");

  const [name, setName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [phone, setPhone] = useState("");
  const [others, setOthers] = useState<string[]>([]);
  const [idCard, setIdCard] = useState<Blob | null>(null);
  const [agree, setAgree] = useState(false);
  const [touched, setTouched] = useState<Record<Field, boolean>>({ name: false, studentId: false, phone: false });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const [calKey, setCalKey] = useState(0);
  const reqId = useRef(0);

  const loadDay = useCallback(async (d: string) => {
    const id = ++reqId.current;
    setDayLoading(true);
    setDayError("");
    try {
      const s = await getDayStatus(d);
      if (id === reqId.current) setDay(s);
    } catch (e) {
      if (id === reqId.current) setDayError(e instanceof Error ? e.message : "현황을 불러오지 못했습니다.");
    } finally {
      if (id === reqId.current) setDayLoading(false);
    }
  }, []);

  const pickDate = (d: string) => {
    setDate(d);
    setSlot("");
    setDay(null);
    setSubmitError("");
    loadDay(d);
  };

  // 날짜를 고르면 시간 단계로 부드럽게 안내
  useEffect(() => {
    if (date && window.matchMedia("(max-width: 959px)").matches) {
      document.getElementById("step-time")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [date]);

  const errors = {
    name: validators.name(name),
    studentId: validators.studentId(studentId),
    phone: validators.phone(phone),
  };
  const infoDone = !errors.name && !errors.studentId && !errors.phone;
  const total = 1 + others.length;

  const missing: { id: string; label: string }[] = [];
  if (!date) missing.push({ id: "step-date", label: "날짜를 골라 주세요" });
  else if (!slot) missing.push({ id: "step-time", label: "시간을 골라 주세요" });
  if (!infoDone) missing.push({ id: "step-info", label: "예약자 정보를 입력해 주세요" });
  if (!idCard) missing.push({ id: "step-id", label: "학생증 사진을 올려 주세요" });
  if (!agree) missing.push({ id: "consent", label: "개인정보 이용에 동의해 주세요" });
  const ready = missing.length === 0;

  const submit = async () => {
    if (submitting) return;
    if (!ready) {
      setTouched({ name: true, studentId: true, phone: true });
      document.getElementById(missing[0].id)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSubmitting(true);
    setSubmitError("");
    try {
      const { code } = await createReservation({
        date, timeSlot: slot, representativeName: name.trim(), studentId, phoneNumber: phone,
        otherRenters: others, idCard: idCard!,
      });
      setDone({ code, date, slot, name: name.trim(), total });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "예약에 실패했습니다.");
      setSlot("");
      loadDay(date);
      setCalKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setDone(null);
    setDate(""); setSlot(""); setDay(null);
    setName(""); setStudentId(""); setPhone(""); setOthers([]); setIdCard(null); setAgree(false);
    setTouched({ name: false, studentId: false, phone: false });
    setCalKey((k) => k + 1);
    window.scrollTo({ top: 0 });
  };

  const show = (f: Field) => touched[f] && errors[f];

  return (
    <div className="page">
      <Hero />

      {done ? (
        <Success done={done} onAgain={reset} />
      ) : (
        <main className="layout">
          <div className="steps">
            <Step id="step-date" n={1} title="날짜 고르기" hint="평일(월–금)만 운영해서 주말은 달력에 없어요." done={!!date}>
              <CalendarPicker key={calKey} value={date} onChange={pickDate} />
            </Step>

            <Step
              id="step-time"
              n={2}
              title="시간 고르기"
              hint={date ? `${formatShort(date)} 이용 가능한 시간이에요. 한 번에 2시간씩 예약됩니다.` : "한 번에 2시간씩 예약됩니다."}
              done={!!slot}
            >
              <SlotPicker
                date={date}
                status={day}
                loading={dayLoading}
                error={dayError}
                value={slot}
                onChange={(s) => { setSlot(s); setSubmitError(""); }}
                onRetry={() => loadDay(date)}
              />
            </Step>

            <Step id="step-info" n={3} title="예약자 정보" hint="예약 확인 연락을 받을 대표자 한 명의 정보를 적어 주세요." done={infoDone}>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="name" className="field-label">대표자 이름</label>
                  <input id="name" className={`input${show("name") ? " is-invalid" : ""}`} value={name}
                    placeholder="홍길동" autoComplete="name" maxLength={20}
                    onChange={(e) => setName(e.target.value)}
                    onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                    aria-invalid={!!show("name")} aria-describedby="name-err" />
                  {show("name") && <p className="field-error" id="name-err">{errors.name}</p>}
                </div>
                <div className="field">
                  <label htmlFor="sid" className="field-label">학번</label>
                  <input id="sid" className={`input${show("studentId") ? " is-invalid" : ""}`} value={studentId}
                    placeholder="20241234" inputMode="numeric" maxLength={10}
                    onChange={(e) => setStudentId(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => setTouched((t) => ({ ...t, studentId: true }))}
                    aria-invalid={!!show("studentId")} aria-describedby="sid-err" />
                  {show("studentId") && <p className="field-error" id="sid-err">{errors.studentId}</p>}
                </div>
                <div className="field field-wide">
                  <label htmlFor="phone" className="field-label">전화번호</label>
                  <input id="phone" className={`input${show("phone") ? " is-invalid" : ""}`} value={phone}
                    placeholder="010-1234-5678" inputMode="tel" autoComplete="tel"
                    onChange={(e) => setPhone(formatPhone(e.target.value))}
                    onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                    aria-invalid={!!show("phone")} aria-describedby="phone-err" />
                  {show("phone") && <p className="field-error" id="phone-err">{errors.phone}</p>}
                </div>
                <div className="field field-wide">
                  <PeopleInput leader={name} value={others} onChange={setOthers} />
                </div>
              </div>
            </Step>

            <Step id="step-id" n={4} title="학생증 확인" hint="대표자 본인 확인용입니다." done={!!idCard}>
              <IdUpload value={idCard} onChange={setIdCard} />
            </Step>
          </div>

          <aside className="summary-col">
            <div className="summary" aria-label="예약 내용 확인">
              <h2 className="summary-title">예약 내용</h2>
              <dl className="summary-list">
                <Row icon={<Calendar />} k="날짜" v={date ? formatShort(date) : ""} />
                <Row icon={<Clock />} k="시간" v={slot ? slotLabel(slot) : ""} />
                <Row icon={<Users />} k="인원" v={name.trim() ? `${name.trim()} 외 ${others.length}명, 총 ${total}명` : ""} />
              </dl>

              <label className="consent" id="consent">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>
                  <strong>개인정보 수집·이용에 동의합니다</strong>
                  <small>이름, 학번, 전화번호, 학생증 사진을 요가실 예약 확인과 이용 관리에만 사용합니다.</small>
                </span>
              </label>

              {submitError && <p className="note note-error" role="alert"><Alert /> {submitError}</p>}

              <button type="button" className={`btn btn-primary btn-block${ready ? "" : " is-pending"}`} onClick={submit} disabled={submitting}>
                {submitting ? "예약하는 중..." : ready ? "예약 신청하기" : missing[0].label}
              </button>
              {DEMO && <p className="demo-line">미리보기 모드입니다. 실제 예약은 저장되지 않습니다.</p>}
            </div>
          </aside>

          {/* 모바일 하단 고정 바 */}
          <div className="dock" aria-hidden={false}>
            <div className="dock-info">
              <span className="dock-k">{date ? formatShort(date) : "날짜 미선택"}</span>
              <span className="dock-v">{slot ? slotLabel(slot) : "시간 미선택"}</span>
            </div>
            <button type="button" className={`btn btn-primary${ready ? "" : " is-pending"}`} onClick={submit} disabled={submitting}>
              {submitting ? "예약하는 중..." : ready ? "예약 신청하기" : missing[0].label}
            </button>
          </div>
        </main>
      )}

      <footer className="footer">
        <Chat size={16} /> 문의 {CONTACT}
      </footer>
    </div>
  );
}

function Row({ icon, k, v }: { icon: ReactNode; k: string; v: string }) {
  return (
    <div className={`summary-row${v ? " is-filled" : ""}`}>
      <dt>{icon}{k}</dt>
      <dd>{v || "아직 선택 전"}</dd>
    </div>
  );
}

function Hero() {
  return (
    <header className="hero">
      <a className="brand" href="/">
        <span className="brand-mark" aria-hidden />
        {ORG}
      </a>
      <h1 className="hero-title"><span className="hero-word">요가실</span> <span className="hero-word hero-grad">예약</span></h1>
      <ul className="facts">
        <li><Calendar size={16} /> 평일 월–금 운영</li>
        <li><Clock size={16} /> 12:00 – 22:00</li>
        <li><Users size={16} /> 2시간 단위, 하루 5타임</li>
      </ul>
    </header>
  );
}

function Success({ done, onAgain }: { done: Done; onAgain: () => void }) {
  return (
    <main className="success">
      <Confetti />
      <div className="success-badge" aria-hidden><Check size={28} /></div>
      <h2 className="success-title">예약이 확정됐어요</h2>
      <p className="success-sub">이 화면을 캡처해 두면 이용할 때 편해요.</p>

      <div className="ticket">
        <div className="ticket-main">
          <p className="ticket-date">{formatLong(done.date)}</p>
          <p className="ticket-time">{slotLabel(done.slot)}</p>
          <p className="ticket-who">{done.name} 외 {done.total - 1}명, 총 {done.total}명</p>
        </div>
        <div className="ticket-stub">
          <span>예약번호</span>
          <strong>{done.code}</strong>
        </div>
      </div>

      <p className="success-help">시간 변경이나 취소는 {CONTACT}로 예약번호와 함께 알려 주세요.</p>
      <button type="button" className="btn btn-quiet" onClick={onAgain}>다른 시간 예약하기</button>
    </main>
  );
}

function Confetti() {
  const colors = ["var(--lime)", "var(--green)", "#ffd36e", "#9fd8c1", "var(--green-deep)"];
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: 28 }, (_, i) => (
        <i key={i} style={{
          left: `${(i * 37) % 100}%`,
          background: colors[i % colors.length],
          animationDelay: `${(i % 7) * 0.08}s`,
          animationDuration: `${1.6 + (i % 5) * 0.25}s`,
          transform: `rotate(${i * 29}deg)`,
        }} />
      ))}
    </div>
  );
}
