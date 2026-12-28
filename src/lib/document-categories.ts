import type { DocumentType } from "@prisma/client";

export const documentCategories = {
  PC1: "PC-1",
  RFB: "RFB",
  LETTER: "Letters",
  CONTRACT_AGREEMENT: "Contract Agreements",
} as const satisfies Partial<Record<DocumentType, string>>;

export const maxDocumentMiB = Number(process.env.NEXT_PUBLIC_PDF_LIMIT_MIB || 20);
export const maxDocumentBytes = maxDocumentMiB * 1024 * 1024;
