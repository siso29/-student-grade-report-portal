import type { PdfPageText } from "@/lib/pdf/roster";

export interface ExtractedPdfPages {
  readonly totalPages: number;
  readonly pages: readonly PdfPageText[];
}

function ensureServerDomMatrix(): void {
  const g = globalThis as { DOMMatrix?: unknown };
  if (typeof g.DOMMatrix !== "undefined") {
    return;
  }

  // Minimal 2D DOMMatrix fallback so pdfjs-dist text extraction initializes cleanly
  // in serverless Node runtimes where @napi-rs/canvas is unavailable.
  g.DOMMatrix = class ServerDOMMatrix {
    a: number;
    b: number;
    c: number;
    d: number;
    e: number;
    f: number;

    constructor(init?: number[]) {
      const values = Array.isArray(init) ? init : [1, 0, 0, 1, 0, 0];
      this.a = values[0] ?? 1;
      this.b = values[1] ?? 0;
      this.c = values[2] ?? 0;
      this.d = values[3] ?? 1;
      this.e = values[4] ?? 0;
      this.f = values[5] ?? 0;
    }
  };
}

/**
 * Extracts per-page plain text from a PDF buffer using `pdf-parse` without
 * modifying the source document.
 */
export async function extractPdfPagesText(
  pdfBytes: Uint8Array
): Promise<ExtractedPdfPages> {
  ensureServerDomMatrix();
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: pdfBytes });

  try {
    const result = await parser.getText();
    const pages: PdfPageText[] = result.pages.map((page) => ({
      pageNumber: page.num,
      text: page.text,
    }));

    return {
      totalPages: result.total,
      pages,
    };
  } finally {
    await parser.destroy();
  }
}
