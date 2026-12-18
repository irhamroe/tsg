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

/**
 * Render the filled official registration form (with club logo & student photo)
 * into a crisp PNG and trigger browser download.
 */
export async function downloadRegistrationFormPng(
  reg: RegistrationItem,
  desiredClassName?: string
): Promise<void> {
  const width = 960;
  const height = 1280;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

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

  const link = document.createElement("a");
  link.download = `Formulir-Pendaftaran-${reg.reg_no}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
