import type { DocumentType } from "@prisma/client";

export const documentCategories = {
  PC1: "PC-1",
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
export const documentSizeError = `The PDF exceeds the ${maxDocumentMB} MB limit. Choose a smaller PDF.`;
