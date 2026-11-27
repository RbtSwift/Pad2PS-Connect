/**
 * Geração de relatórios locais (TXT/PDF) sem dependências externas.
 * O PDF é montado em PDF 1.4 (Helvetica) para ser gravado direto em
 * Downloads/Pad2PS-Connect via MediaStore (Android) ou disco (Desktop).
 */

function latin1Bytes(text: string): number[] {
  const bytes: number[] = [];
  for (const char of text) {
    const code = char.charCodeAt(0);
    bytes.push(code <= 0xff ? code : 63 /* '?' */);
  }
  return bytes;
}

function escapePdfText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

const LINES_PER_PAGE = 46;
const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN_X = 48;
const TOP_Y = 792;

/** Monta um PDF A4 simples com as linhas informadas. */
export function buildPdfBytes(lines: string[]): Uint8Array {
  const pages: string[][] = [];
  const normalized = lines.length > 0 ? lines : [''];
  for (let index = 0; index < normalized.length; index += LINES_PER_PAGE) {
    pages.push(normalized.slice(index, index + LINES_PER_PAGE));
  }

  const objects: string[] = [];
  const pageIds = pages.map((_, index) => 4 + index);
  const contentIds = pages.map((_, index) => 4 + pages.length + index);

  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(
    `<< /Type /Pages /Count ${pages.length} /Kids [${pageIds
      .map((id) => `${id} 0 R`)
      .join(' ')}] >>`
  );
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');

  pages.forEach((_, index) => {
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
        `/Resources << /Font << /F1 3 0 R >> >> /Contents ${contentIds[index]} 0 R >>`
    );
  });

  pages.forEach((pageLines) => {
    const body = pageLines
      .map(
        (line, lineIndex) =>
          `1 0 0 1 ${MARGIN_X} ${TOP_Y - lineIndex * 15} Tm (${escapePdfText(line)}) Tj`
      )
      .join('\n');
    const stream = `BT\n/F1 10 Tf\n${body}\nET`;
    objects.push(`<< /Length ${latin1Bytes(stream).length} >>\nstream\n${stream}\nendstream`);
  });

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(latin1Bytes(pdf).length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });

  const xrefOffset = latin1Bytes(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((offset) => {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new Uint8Array(latin1Bytes(pdf));
}

/** Converte bytes em base64 (funciona no WebView sem Buffer). */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export function pdfBase64(lines: string[]): string {
  return bytesToBase64(buildPdfBytes(lines));
}
