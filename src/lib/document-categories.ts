import type { DocumentType } from "@prisma/client";

export const documentCategories = {
  PC1: "PC-1",
  RFB: "RFB",
  LETTER: "Letters",
  CONTRACT_AGREEMENT: "Contract Agreements",
} as const satisfies Partial<Record<DocumentType, string>>;

export const maxDocumentBytes = 20 * 1024 * 1024;
