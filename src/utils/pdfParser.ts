import PDFParser from "pdf2json";

interface PDFParserInstance {
  on: (event: string, callback: (data: unknown) => void) => void;
  parseBuffer: (buffer: Buffer) => void;
  getRawTextContent: () => string;
}

interface PDFParserConstructor {
  new (context: unknown, needRawText: number): PDFParserInstance;
}

export async function parsePDF(buffer: ArrayBuffer): Promise<string> {
  const ParserConstructor = PDFParser as unknown as PDFParserConstructor;
  const pdfParser = new ParserConstructor(null, 1);

  return new Promise((resolve, reject) => {
    pdfParser.on("pdfParser_dataError", (errData: unknown) => {
      const errObj = errData as { parserError?: unknown } | undefined;
      reject(errObj?.parserError || errData);
    });

    pdfParser.on("pdfParser_dataReady", () => {
      try {
        let raw = pdfParser.getRawTextContent();
        if (typeof raw === "string") {
          try {
            raw = decodeURIComponent(raw);
          } catch {
            // Keep raw text if decodeURIComponent fails on special character sequences
          }
          // Collapse multiple horizontal spaces while preserving paragraphs
          raw = raw
            .replace(/[ \t]+/g, " ")
            .replace(/\r\n/g, "\n")
            .replace(/\n{3,}/g, "\n\n")
            .trim();
        }
        resolve(raw || "");
      } catch {
        resolve(pdfParser.getRawTextContent() || "");
      }
    });

    pdfParser.parseBuffer(Buffer.from(buffer));
  });
}
