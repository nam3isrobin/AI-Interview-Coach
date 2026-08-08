import PDFParser from "pdf2json";

export async function parsePDF(buffer: ArrayBuffer): Promise<string> {
  const pdfParser = new (PDFParser as any)(null, 1);
  
  return new Promise((resolve, reject) => {
    pdfParser.on("pdfParser_dataError", (errData: any) => reject(errData.parserError));
    pdfParser.on("pdfParser_dataReady", () => {
      resolve(pdfParser.getRawTextContent());
    });
    pdfParser.parseBuffer(Buffer.from(buffer));
  });
}
