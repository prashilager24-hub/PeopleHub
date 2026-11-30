// pdf-parse 1.x ships no types; only the part the resume parser uses
declare module 'pdf-parse' {
  interface PdfParseResult { text: string; numpages: number; info: unknown }
  function pdfParse(data: Buffer): Promise<PdfParseResult>;
  export = pdfParse;
}
