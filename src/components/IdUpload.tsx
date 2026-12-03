import { useEffect, useRef, useState, type DragEvent } from "react";
import { compressImage } from "../lib/image";
import { Camera, Lock } from "./icons";

interface Props {
  value: Blob | null;
  onChange: (b: Blob | null) => void;
}

export default function IdUpload({ value, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState("");
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!value) { setPreview(""); return; }
    const url = URL.createObjectURL(value);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);

  const handle = async (file?: File) => {
    if (!file) return;
    setErr("");
    setBusy(true);
    try { onChange(await compressImage(file)); }
    catch (e) { setErr(e instanceof Error ? e.message : "사진을 처리하지 못했습니다."); }
    finally { setBusy(false); }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    handle(e.dataTransfer.files?.[0]);
  };

  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => { handle(e.target.files?.[0]); e.target.value = ""; }}
      />
      {preview ? (
        <div className="id-preview">
          <img src={preview} alt="올린 학생증 사진 미리보기" />
          <div className="id-preview-bar">
            <span className="ok-text">사진이 첨부됐어요</span>
            <button type="button" className="btn btn-quiet" onClick={() => input.current?.click()}>다른 사진으로 바꾸기</button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className={`drop${drag ? " is-drag" : ""}`}
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          disabled={busy}
        >
          <span className="drop-icon"><Camera size={26} /></span>
          <span className="drop-main">{busy ? "사진 준비 중..." : "학생증 사진 올리기"}</span>
          <span className="drop-sub">실물 학생증 사진이나 모바일 학생증 캡처 모두 됩니다</span>
        </button>
      )}
      {err && <p className="field-error">{err}</p>}
      <p className="privacy-line"><Lock size={14} /> 사진은 비공개로 저장되고 사생위원회 관리자만 볼 수 있어요.</p>
    </div>
  );
}
