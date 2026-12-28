import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import type { Statement } from "./claims.ts";
import { NETWORK_NAME, THRACOIN_ADDRESS } from "./thracoin.ts";

/** What the blockchain says about a claim, read when the PDF is opened. */
export type ClaimCheck = {
  status: "draft" | "waiting" | "paid" | "refused";
  /** Why the ministry refused it. */
  reason?: string;
  /** The amount on the blockchain, or null for a draft. */
  amount: number | null;
  /** Sales that the blockchain has no payment for. */
  unpaidSales: number[];
};

/** Reasons not to trust this claim. Empty when everything matches. */
export function claimProblems({ amount, sales }: Statement, check: ClaimCheck): string[] {
  const total = sales.reduce((sum, sale) => sum + sale.total, 0);
  return [
    total !== amount && `The sales add up to ${total} THRA, not ${amount} THRA.`,
    check.amount !== null &&
      check.amount !== amount &&
      `The claim on the blockchain is for ${check.amount} THRA.`,
    check.unpaidSales.length > 0 &&
      `No payment on the blockchain, or refunded: order ${check.unpaidSales.map((id) => `#${id}`).join(", ")}.`,
  ].filter((problem) => typeof problem === "string");
}

const PAGE: [number, number] = [595, 842]; // A4
const LEFT = 40;
const RIGHT = PAGE[0] - 40;
const BOTTOM = 60;
const INK = rgb(0.11, 0.1, 0.09);
const GREY = rgb(0.4, 0.38, 0.36);
const RED = rgb(0.65, 0.07, 0.15);
const GREEN = rgb(0.02, 0.4, 0.27);
const LINE = rgb(0.84, 0.83, 0.82);

const COLUMNS = [
  { title: "Order", x: LEFT },
  { title: "Paid", x: 82 },
  { title: "Handed over", x: 146 },
  { title: "Donor code", x: 214 },
  { title: "Item", x: 276 },
  { title: "Qty", x: 440, right: true },
  { title: "Price each", x: 498, right: true },
  { title: "Total", x: RIGHT, right: true },
];
const ITEM_WIDTH = 138;

/** The PDF fonts only have Latin letters. Anything else would stop the PDF from being made. */
function printable(text: string, font: PDFFont): string {
  const known = new Set(font.getCharacterSet());
  return [...text].map((char) => (known.has(char.codePointAt(0)!) ? char : "?")).join("");
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines = [""];
  const fits = (line: string) => font.widthOfTextAtSize(line, size) <= width;
  for (const word of printable(text, font).split(/\s+/)) {
    const line = `${lines.at(-1)} ${word}`.trim();
    if (fits(line)) {
      lines[lines.length - 1] = line;
      continue;
    }
    if (lines.at(-1)) lines.push("");
    for (const char of word) {
      if (!fits(lines.at(-1) + char)) lines.push("");
      lines[lines.length - 1] += char;
    }
  }
  return lines;
}

/** The proof for a claim: every sale with its dates and its payment on the blockchain. */
export async function claimPdf(statement: Statement, check: ClaimCheck): Promise<Uint8Array> {
  const { chainId, store, city, wallet, amount, createdOn, sales } = statement;
  const pdf = await PDFDocument.create();
  const [regular, bold, mono] = await Promise.all(
    [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.Courier].map((name) =>
      pdf.embedFont(name),
    ),
  );
  const title = chainId === null ? "Claim for payment (draft)" : `Claim for payment #${chainId}`;
  pdf.setTitle(`${title} - ${store}`);
  pdf.setCreator("ThraCoin");

  let page = pdf.addPage(PAGE);
  let y = PAGE[1] - 50;
  type Style = { x?: number; size?: number; font?: PDFFont; color?: typeof INK; right?: boolean };
  const write = (text: string, { x = LEFT, size = 9, font = regular, color = INK, right }: Style = {}) => {
    const clean = printable(text, font);
    const start = right ? x - font.widthOfTextAtSize(clean, size) : x;
    page.drawText(clean, { x: start, y, size, font, color });
  };
  const rule = () =>
    page.drawLine({ start: { x: LEFT, y }, end: { x: RIGHT, y }, thickness: 0.7, color: LINE });
  /** Starts a new page unless this much space is left. */
  const need = (height: number, onNewPage = () => {}) => {
    if (y - height >= BOTTOM) return;
    page = pdf.addPage(PAGE);
    y = PAGE[1] - 50;
    onNewPage();
  };
  const paragraph = (text: string, style: Style = {}) => {
    for (const line of wrap(text, style.font ?? regular, style.size ?? 9, RIGHT - LEFT)) {
      need(14);
      write(line, style);
      y -= 14;
    }
  };

  write("ThraCoin", { size: 11, font: bold, color: RED });
  y -= 28;
  write(title, { size: 20, font: bold });
  y -= 28;
  const status = { draft: "Not sent yet", waiting: "Waiting for payment", paid: "Marked as paid", refused: "Refused: do not pay" };
  const facts: [string, string][] = [
    ["Medical store", `${store}, ${city}`],
    ["Store wallet", wallet],
    ["Date", createdOn],
    ["Status", status[check.status]],
    ...(check.reason ? [["Reason", check.reason] as [string, string]] : []),
    ["Contract", `${THRACOIN_ADDRESS} on ${NETWORK_NAME}`],
  ];
  for (const [label, value] of facts) {
    write(label, { color: GREY });
    for (const line of wrap(value, regular, 9, RIGHT - 130)) {
      write(line, { x: 130 });
      y -= 15;
    }
  }
  y -= 12;
  write("Amount claimed", { color: GREY });
  y -= 22;
  write(`${amount} THRA`, { size: 20, font: bold });
  write(`for ${sales.length} ${sales.length === 1 ? "sale" : "sales"}`, { x: RIGHT, right: true });
  y -= 24;

  const problems = claimProblems(statement, check);
  if (problems.length === 0) {
    paragraph("Checked: the blockchain has a payment for every sale below, and the total matches.", {
      color: GREEN,
      font: bold,
    });
  } else {
    paragraph("Do not pay before this is explained:", { color: RED, font: bold });
    for (const problem of problems) paragraph(problem, { color: RED });
  }
  y -= 14;

  const headings = () => {
    for (const { title: text, x, right } of COLUMNS) write(text, { x, right, color: GREY, size: 8 });
    y -= 7;
    rule();
    y -= 14;
  };
  headings();
  for (const sale of sales) {
    const item = wrap(sale.item, regular, 9, ITEM_WIDTH);
    need(item.length * 12 + 26, headings);
    const values = [
      `#${sale.id}`,
      sale.paidOn,
      sale.handedOverOn ?? "Not yet",
      sale.shopCode,
      item[0],
      String(sale.quantity),
      String(sale.total / sale.quantity),
      `${sale.total} THRA`,
    ];
    COLUMNS.forEach(({ x, right }, i) => write(values[i], { x, right }));
    for (const line of item.slice(1)) {
      y -= 12;
      write(line, { x: COLUMNS[4].x });
    }
    y -= 12;
    write(`Payment ${sale.txHash ?? "not found"}`, { font: mono, size: 7, color: GREY });
    y -= 7;
    rule();
    y -= 14;
  }
  write("Total", { font: bold, size: 10 });
  write(`${sales.reduce((sum, sale) => sum + sale.total, 0)} THRA`, {
    x: RIGHT,
    right: true,
    font: bold,
    size: 10,
  });

  y -= 30;
  need(110);
  write("The store sold and handed over these items.", { color: GREY });
  write("The ministry checked this claim.", { x: 320, color: GREY });
  y -= 45;
  for (const x of [LEFT, 320]) {
    page.drawLine({ start: { x, y }, end: { x: x + 200, y }, thickness: 0.7, color: INK });
  }
  y -= 12;
  write("Name, date and signature", { size: 8, color: GREY });
  write("Name, date and signature", { x: 320, size: 8, color: GREY });

  const pages = pdf.getPages();
  pages.forEach((sheet, i) => {
    page = sheet;
    y = 32;
    write(printable(`${title} · ${store}`, regular).slice(0, 90), { size: 8, color: GREY });
    write(`Page ${i + 1} of ${pages.length}`, { x: RIGHT, right: true, size: 8, color: GREY });
  });
  return pdf.save();
}
