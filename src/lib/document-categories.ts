import type { DocumentType } from "@prisma/client";

export const documentCategories = {
  PC1: "PC-I",
  RFB: "RFB",
  LETTER: "Letters",
  CONTRACT_AGREEMENT: "Contract Agreements",
} as const satisfies Partial<Record<DocumentType, string>>;

export type DocumentCategory = keyof typeof documentCategories;

export function isDocumentCategory(value: string): value is DocumentCategory {
  return Object.hasOwn(documentCategories, value);
}

export function documentPath(category: DocumentCategory, schemeId?: string) {
  const path = `/documents/${category}`;
  return schemeId ? `${path}?schemeId=${encodeURIComponent(schemeId)}` : path;
}

export const maxDocumentMB = 20;
export const maxDocumentBytes = maxDocumentMB * 1024 * 1024;
// Keep PDF request bodies below the default Vercel function limit.
export const directUploadThreshold = 4 * 1024 * 1024;
export const documentSizeError = `The file exceeds the ${maxDocumentMB} MB limit. Choose a smaller file.`;

export const formats = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export function fileFormat(name: string) {
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  return Object.hasOwn(formats, ext) ? ext as keyof typeof formats : null;
}
