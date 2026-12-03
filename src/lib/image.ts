/** 이미지를 최대 1200px, JPEG 품질 0.8로 줄여 Blob으로 반환 (원본 사이트와 같은 규격) */
export async function compressImage(file: File, max = 1200, quality = 0.8): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("이미지 파일만 올릴 수 있습니다.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("이미지를 읽을 수 없습니다. 다른 사진을 선택해 주세요."));
      i.src = url;
    });
    let { width: w, height: h } = img;
    if (w > h && w > max) { h = Math.round((h * max) / w); w = max; }
    else if (h > max) { w = Math.round((w * max) / h); h = max; }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("이미지 변환에 실패했습니다."))), "image/jpeg", quality),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
