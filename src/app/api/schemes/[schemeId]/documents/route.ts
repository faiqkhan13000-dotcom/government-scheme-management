import { documentErrorResponse } from "@/lib/document-http";
import { uploadSchemePdf } from "@/lib/scheme-documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ schemeId: string }> }) {
  try {
    return await uploadSchemePdf(request, (await params).schemeId);
  } catch (error) {
    return documentErrorResponse(error);
  }
}
