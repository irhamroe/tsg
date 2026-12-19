/**
 * Compress & resize an image file in the browser using HTMLCanvasElement
 * before sending it to the server (keeps SQLite fast and mobile uploads light).
 */
export function compressImageFile(
  file: File,
  maxWidth = 1024,
  quality = 0.78,
  preserveAlpha = false
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== "string") {
        reject(new Error("Format gambar tidak valid."));
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const outputType =
          preserveAlpha &&
          (file.type === "image/png" || file.type === "image/webp" || file.type === "image/svg+xml")
            ? "image/png"
            : "image/jpeg";
        resolve(canvas.toDataURL(outputType, quality));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
