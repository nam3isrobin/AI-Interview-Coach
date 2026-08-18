import PDFParser from "pdf2json";

export async function parsePDF(buffer: ArrayBuffer): Promise<string> {
  const pdfParser = new PDFParser(null, true);
  
  return new Promise((resolve, reject) => {
    pdfParser.on("pdfParser_dataError", (errData) => {
      reject(errData instanceof Error ? errData : errData.parserError);
    });
    pdfParser.on("pdfParser_dataReady", () => {
      resolve(pdfParser.getRawTextContent());
    });
    pdfParser.parseBuffer(Buffer.from(buffer));
  });
}
