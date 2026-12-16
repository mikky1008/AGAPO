import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

/**
 * Shared official-report PDF generator.
 * Layout (copied from the OSCA NCSC/ECA printout):
 *   Mainit seal · Republic of the Philippines · Municipality of Mainit · OSCA
 *   report title · date generated · summary totals · table(s)
 *   "Prepared by" and "Approved by" signature lines · page numbers
 */

export interface Signatory {
  preparedBy: string;
  preparedByPosition: string;
  approvedBy: string;
  approvedByPosition: string;
}

export const EMPTY_SIGNATORY: Signatory = {
  preparedBy: "",
  preparedByPosition: "",
  approvedBy: "",
  approvedByPosition: "",
};

export interface PhotoData {
  data: string; // JPEG data URL
  w: number;
  h: number;
}

export type Block =
  | {
      type: "table";
      heading?: string;
      head: string[];
      body: (string | number)[][];
      columnStyles?: Record<number, Record<string, unknown>>;
      /** Column whose value is colour-coded (Paid / Completed / Eligible = green, Pending / Ineligible = amber) */
      statusColumn?: number;
      emptyText?: string;
    }
  | {
      type: "kv";
      heading?: string;
      rows: [string, string][];
      image?: PhotoData | null;
    };

export interface ReportOptions {
  title: string;
  subtitle?: string;
  orientation?: "portrait" | "landscape";
  /** Short lines printed under "Date Generated" (totals etc.) */
  summary?: string[];
  blocks: Block[];
  signatory?: Signatory;
  fileName: string;
}

// ── Asset loading ────────────────────────────────────────────────────────────
const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });

let logoPromise: Promise<string | null> | null = null;

/** Mainit seal, served from /public/mainit-logo.png. Resolves null if it can't be loaded. */
export const loadLogo = (): Promise<string | null> => {
  if (!logoPromise) {
    logoPromise = fetch(`${import.meta.env.BASE_URL}mainit-logo.png`)
      .then((r) => {
        if (!r.ok) throw new Error("logo not found");
        return r.blob();
      })
      .then(blobToDataUrl)
      .catch(() => {
        logoPromise = null; // allow a retry next time
        return null;
      });
  }
  return logoPromise;
};

/** Fetches an image URL and returns it as a small JPEG (any format in, jsPDF-safe out). */
export const loadPhoto = async (url?: string | null): Promise<PhotoData | null> => {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const objUrl = URL.createObjectURL(await res.blob());
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = objUrl;
    });
    const scale = Math.min(1, 400 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(objUrl);
    return { data: canvas.toDataURL("image/jpeg", 0.85), w, h };
  } catch {
    return null;
  }
};

// ── Generator ────────────────────────────────────────────────────────────────
const HEAD_COLOR: [number, number, number] = [29, 53, 120];
const GOOD = [22, 130, 60];
const WARN = [180, 100, 0];

export async function generateReportPdf(opts: ReportOptions): Promise<void> {
  const doc = new jsPDF({ orientation: opts.orientation ?? "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const M = 14;
  const cx = pageW / 2;
  const logo = await loadLogo();

  // ── Letterhead ──
  if (logo) doc.addImage(logo, "PNG", M, 8, 24, 24);
  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("REPUBLIC OF THE PHILIPPINES", cx, 14, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text("Municipality of Mainit", cx, 20, { align: "center" });
  doc.text("Office of Senior Citizens Affairs (OSCA)", cx, 26, { align: "center" });
  doc.setDrawColor(150);
  doc.setLineWidth(0.3);
  doc.line(M, 35, pageW - M, 35);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(opts.title.toUpperCase(), cx, 43, { align: "center" });
  let y = 50;
  if (opts.subtitle) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(opts.subtitle, cx, 48, { align: "center" });
    y = 55;
  }

  const today = new Date().toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Date Generated: ${today}`, M, y);
  y += 5;
  (opts.summary ?? []).forEach((line) => {
    doc.text(line, M, y);
    y += 5;
  });
  y += 3;

  const ensureSpace = (h: number) => {
    if (y + h > pageH - 15) {
      doc.addPage();
      y = 15;
    }
  };
  const lastY = () => (doc as any).lastAutoTable.finalY as number;

  // ── Blocks ──
  for (const b of opts.blocks) {
    if (b.heading) {
      ensureSpace(24);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(0, 0, 0);
      doc.text(b.heading, M, y);
      y += 3;
    }

    if (b.type === "table") {
      autoTable(doc, {
        startY: y,
        margin: { left: M, right: M },
        head: [b.head],
        body: b.body.length
          ? b.body
          : [[{ content: b.emptyText ?? "No records.", colSpan: b.head.length, styles: { halign: "center", textColor: 120 } }]],
        styles: { fontSize: 8, cellPadding: 2, overflow: "linebreak" },
        headStyles: { fillColor: HEAD_COLOR, textColor: 255, fontStyle: "bold" },
        alternateRowStyles: { fillColor: [245, 247, 250] },
        columnStyles: b.columnStyles as any,
        showHead: "everyPage",
        didParseCell: (data: any) => {
          if (b.statusColumn !== undefined && data.section === "body" && data.column.index === b.statusColumn) {
            const v = String(data.cell.raw);
            data.cell.styles.fontStyle = "bold";
            data.cell.styles.textColor = ["Paid", "Completed", "Eligible"].includes(v) ? GOOD : WARN;
          }
        },
      });
      y = lastY() + 8;
    } else {
      const imgW = 30;
      const imgH = b.image ? (imgW * b.image.h) / b.image.w : 0;
      const startY = y;
      autoTable(doc, {
        startY,
        margin: { left: M, right: M + (b.image ? imgW + 6 : 0) },
        body: b.rows,
        theme: "plain",
        styles: { fontSize: 9, cellPadding: 1.6 },
        columnStyles: { 0: { fontStyle: "bold", textColor: [90, 90, 90], cellWidth: 40 } },
      });
      if (b.image) {
        doc.setDrawColor(190);
        doc.rect(pageW - M - imgW, startY, imgW, imgH);
        doc.addImage(b.image.data, "JPEG", pageW - M - imgW, startY, imgW, imgH);
      }
      y = Math.max(lastY(), b.image ? startY + imgH : 0) + 8;
    }
  }

  // ── Signature block ──
  if (opts.signatory) {
    const s = opts.signatory;
    ensureSpace(45);
    y += 6;
    const leftX = M + 6;
    const rightX = pageW - M - 76;
    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("Prepared by:", leftX, y);
    doc.text("Approved by:", rightX, y);
    y += 16;
    doc.setFont("helvetica", "bold");
    doc.text(s.preparedBy || "", leftX, y - 1);
    doc.text(s.approvedBy || "", rightX, y - 1);
    doc.setLineWidth(0.3);
    doc.setDrawColor(0);
    doc.line(leftX, y, leftX + 70, y);
    doc.line(rightX, y, rightX + 70, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(s.preparedByPosition || "Position / Designation", leftX, y + 5);
    doc.text(s.approvedByPosition || "Position / Designation", rightX, y + 5);
  }

  // ── Footer on every page ──
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text("Municipality of Mainit - OSCA", M, pageH - 8);
    doc.text(`Page ${i} of ${pages}`, pageW - M, pageH - 8, { align: "right" });
  }

  doc.save(opts.fileName);
}
