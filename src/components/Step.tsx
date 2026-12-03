import type { ReactNode } from "react";
import { Check } from "./icons";

interface Props {
  id: string;
  n: number;
  title: string;
  hint?: ReactNode;
  done: boolean;
  children: ReactNode;
}

export default function Step({ id, n, title, hint, done, children }: Props) {
  return (
    <section className={`step${done ? " is-done" : ""}`} id={id} aria-labelledby={`${id}-title`}>
      <header className="step-head">
        <span className="step-num" aria-hidden>{done ? <Check size={16} /> : n}</span>
        <div>
          <h2 id={`${id}-title`} className="step-title">{title}</h2>
          {hint && <p className="step-hint">{hint}</p>}
        </div>
      </header>
      <div className="step-body">{children}</div>
    </section>
  );
}
