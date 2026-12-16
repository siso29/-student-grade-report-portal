import { PDFParse } from "pdf-parse";
import type { PdfPageText } from "@/lib/pdf/roster";

export interface ExtractedPdfPages {
  readonly totalPages: number;
  readonly pages: readonly PdfPageText[];
}

/**
 * Extracts per-page plain text from a PDF buffer using `pdf-parse` without
 * modifying the source document.
 */
export async function extractPdfPagesText(
  pdfBytes: Uint8Array
): Promise<ExtractedPdfPages> {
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
