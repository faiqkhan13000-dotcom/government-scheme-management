import { fromBuffer } from "yauzl";
import { DocumentError } from "./document-http";
import { maxDocumentBytes } from "./document-categories";

const invalid = () => new DocumentError(415, "Use a valid, macro-free DOCX or XLSX document.");

// Inspect the directory only. Never extract archive paths or inflate user-supplied entries.
export function validateOffice(bytes: Buffer, extension: string) {
  const root = extension === "docx" ? "word/document.xml" : "xl/workbook.xml";
  return new Promise<void>((resolve, reject) => {
    if (bytes.readUInt32LE(0) !== 0x04034b50) return reject(invalid());
    fromBuffer(bytes, { lazyEntries: true, strictFileNames: true }, (error, zip) => {
      if (error || !zip) return reject(invalid());
      const seen = new Set<string>();
      let size = 0;
      zip.on("error", () => reject(invalid()));
      zip.on("entry", entry => {
        size += entry.uncompressedSize;
        if (size > 5 * maxDocumentBytes || seen.has(entry.fileName) || entry.isEncrypted() ||
            ![0, 8].includes(entry.compressionMethod) || /vbaProject|activeX|embeddings|\.exe$|\.js$/i.test(entry.fileName)) {
          zip.close();
          return reject(invalid());
        }
        if (entry.uncompressedSize > 0) seen.add(entry.fileName);
        zip.readEntry();
      });
      zip.on("end", () => {
        zip.close();
        if (seen.has("[Content_Types].xml") && seen.has("_rels/.rels") && seen.has(root)) resolve();
        else reject(invalid());
      });
      if (zip.entryCount > 3000) {
        zip.close();
        return reject(invalid());
      }
      zip.readEntry();
    });
  });
}
