import { formatDateIndo } from "./format";
import type { RegistrationItem } from "../types";

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Wraps a JPEG byte stream into a single-page A4 (595.28 x 841.89 pt) PDF 1.4 document.
 */
export function buildSinglePageA4PdfFromJpeg(
  jpegBytes: Uint8Array,
  pixelWidth: number,
  pixelHeight: number
): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let byteLength = 0;
  const offsets: number[] = [];

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    byteLength += bytes.length;
  };
  const pushStr = (text: string) => pushBytes(encoder.encode(text));

  // Binary comment line marks the file as containing binary stream data per PDF spec.
  pushStr("%PDF-1.4\n");
  pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const startObj = (id: number) => {
    offsets[id] = byteLength;
    pushStr(`${id} 0 obj\n`);
  };
  const endObj = () => pushStr("\nendobj\n");

  // 1: Catalog
  startObj(1);
  pushStr("<< /Type /Catalog /Pages 2 0 R >>");
  endObj();

  // 2: Pages
  startObj(2);
  pushStr("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  endObj();

  // 3: Single A4 Page (595.28 x 841.89 pt)
  startObj(3);
  pushStr(
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>"
  );
  endObj();

  // 4: JPEG Image XObject
  startObj(4);
  pushStr(
    `<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr("\nendstream");
  endObj();

  // 5: Draw image filling the A4 MediaBox
  const contentStream = "q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n";
  startObj(5);
  pushStr(
    `<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream`
  );
  endObj();

  // Cross-reference table
  const xrefOffset = byteLength;
  const totalObjects = 6;
  pushStr(`xref\n0 ${totalObjects}\n`);
  pushStr("0000000000 65535 f \r\n");
  for (let id = 1; id < totalObjects; id += 1) {
    pushStr(`${String(offsets[id]).padStart(10, "0")} 00000 n \r\n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  const output = new Uint8Array(byteLength);
  let pos = 0;
  for (const chunk of chunks) {
    output.set(chunk, pos);
    pos += chunk.length;
  }
  return output;
}

/**
 * Render the filled official registration form (with club logo & student photo)
 * into a crisp A4 PDF and trigger browser download.
 */
export async function downloadRegistrationFormPdf(
  reg: RegistrationItem,
  desiredClassName?: string
): Promise<void> {
  const width = 960;
  const height = 1358;
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.scale(scale, scale);

  // White background + subtle border
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // Load club logo & student photo
  const [logoImg, studentImg] = await Promise.all([
    loadImage("/logo-tsg.png"),
    loadImage(reg.student_photo || ""),
  ]);

  // Header
  if (logoImg) {
    ctx.drawImage(logoImg, 54, 48, 84, 84);
  }
  ctx.fillStyle = "#153c78";
  ctx.font = "800 26px Montserrat, sans-serif";
  ctx.fillText("TIRTA SANI GEMILANG", 156, 84);
  ctx.fillStyle = "#64748b";
  ctx.font = "700 13px Montserrat, sans-serif";
  ctx.fillText("S W I M M I N G   C L U B", 156, 108);

  ctx.textAlign = "right";
  ctx.fillStyle = "#0f172a";
  ctx.font = "800 20px sans-serif";
  ctx.fillText("Formulir Pendaftaran", width - 54, 82);
  ctx.fillStyle = "#0097b2";
  ctx.font = "700 14px monospace";
  ctx.fillText(reg.reg_no, width - 54, 108);
  ctx.textAlign = "left";

  // Header divider
  ctx.strokeStyle = "#153c78";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(54, 148);
  ctx.lineTo(width - 54, 148);
  ctx.stroke();

  // Student Pas Foto Box (Top Right below header)
  const photoX = width - 194;
  const photoY = 172;
  const photoW = 140;
  const photoH = 175;
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 1.5;
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(photoX, photoY, photoW, photoH);
  ctx.strokeRect(photoX, photoY, photoW, photoH);
  if (studentImg) {
    // Cover-crop into 4:5 box
    const ratio = Math.max(photoW / studentImg.width, photoH / studentImg.height);
    const dw = studentImg.width * ratio;
    const dh = studentImg.height * ratio;
    ctx.save();
    ctx.beginPath();
    ctx.rect(photoX, photoY, photoW, photoH);
    ctx.clip();
    ctx.drawImage(
      studentImg,
      photoX + (photoW - dw) / 2,
      photoY + (photoH - dh) / 2,
      dw,
      dh
    );
    ctx.restore();
  } else {
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 13px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Foto Siswa", photoX + photoW / 2, photoY + photoH / 2);
    ctx.textAlign = "left";
  }

  // Section 1: Data Peserta
  let y = 180;
  ctx.fillStyle = "#fcd34d";
  ctx.fillRect(54, y, 165, 32);
  ctx.fillStyle = "#0f172a";
  ctx.font = "800 17px sans-serif";
  ctx.fillText("Data Peserta", 64, y + 22);
  y += 58;

  const participantRows: Array<[string, string]> = [
    ["Nama Lengkap", reg.full_name],
    ["Nama Panggilan", reg.nickname || "-"],
    ["Jenis Kelamin", reg.gender === "L" ? "Laki-laki" : "Perempuan"],
    [
      "Tempat, Tgl Lahir",
      `${reg.birth_place || "-"}, ${
        reg.birth_date ? formatDateIndo(reg.birth_date) : "-"
      }`,
    ],
    ["Alamat Rumah", reg.address || "-"],
    ["No. Tlp/WA", reg.phone || "-"],
    ["Asal Sekolah", reg.school_origin || "-"],
    ["Kelas", reg.school_grade || "-"],
    ["Ukuran Kaos", reg.shirt_size || "-"],
    ["Sudah pernah kursus renang ?", reg.has_swimming_course || "-"],
    ["Lokasi Latihan", reg.training_location || "-"],
    [
      "Program Kelas",
      desiredClassName || reg.desired_class_name || "Konsultasi Pelatih",
    ],
  ];

  participantRows.forEach(([label, value], idx) => {
    const maxRight = idx < 4 ? photoX - 24 : width - 54;
    ctx.fillStyle = "#475569";
    ctx.font = "600 15px sans-serif";
    ctx.fillText(label, 54, y);
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 15px sans-serif";
    const textVal = `: ${value}`;
    // Truncate neatly if extraordinarily long
    const clipped =
      textVal.length > 62 ? `${textVal.slice(0, 60)}...` : textVal;
    ctx.fillText(clipped, 315, y);

    // Dotted underline
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(315, y + 10);
    ctx.lineTo(maxRight, y + 10);
    ctx.stroke();
    ctx.restore();

    y += 46;
  });

  // Section 2: Data Orangtua/Wali
  y += 22;
  ctx.fillStyle = "#fcd34d";
  ctx.fillRect(54, y, 210, 32);
  ctx.fillStyle = "#0f172a";
  ctx.font = "800 17px sans-serif";
  ctx.fillText("Data Orangtua/Wali", 64, y + 22);
  y += 58;

  const parentRows: Array<[string, string]> = [
    ["Nama Ortu/Wali", reg.parent_name],
    ["No. Telp/WA", reg.parent_phone],
  ];

  for (const [label, value] of parentRows) {
    ctx.fillStyle = "#475569";
    ctx.font = "600 15px sans-serif";
    ctx.fillText(label, 54, y);
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 15px sans-serif";
    ctx.fillText(`: ${value}`, 315, y);

    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(315, y + 10);
    ctx.lineTo(width - 54, y + 10);
    ctx.stroke();
    ctx.restore();

    y += 46;
  }

  // Signature area
  const sigY = Math.max(y + 45, height - 165);
  ctx.fillStyle = "#64748b";
  ctx.font = "500 13px sans-serif";
  ctx.fillText(
    `Dicetak dari sistem online Tirta Sani Gemilang • ${formatDateIndo(
      reg.created_at || new Date().toISOString().slice(0, 10)
    )}`,
    54,
    sigY + 75
  );

  ctx.textAlign = "center";
  ctx.fillStyle = "#334155";
  ctx.font = "600 14px sans-serif";
  ctx.fillText("Orangtua/Wali", width - 160, sigY);
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(width - 260, sigY + 68);
  ctx.lineTo(width - 60, sigY + 68);
  ctx.stroke();
  ctx.fillStyle = "#0f172a";
  ctx.font = "700 14px sans-serif";
  ctx.fillText(reg.parent_name, width - 160, sigY + 88);

  const dataUrl = canvas.toDataURL("image/jpeg", 0.95);
  const base64 = dataUrl.split(",")[1] || "";
  const jpegBytes = base64ToUint8Array(base64);
  const pdfBytes = buildSinglePageA4PdfFromJpeg(
    jpegBytes,
    canvas.width,
    canvas.height
  );

  const safeRegNo = reg.reg_no.replace(/[^a-zA-Z0-9_-]/g, "-");
  const blob = new Blob([pdfBytes.buffer as ArrayBuffer], {
    type: "application/pdf",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `Formulir-Pendaftaran-${safeRegNo}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
