import { documentErrorResponse } from "@/lib/document-http";
import { deleteSchemeDocument, serveSchemeDocument, uploadSchemeDocument } from "@/lib/scheme-documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ schemeId: string; documentId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { schemeId, documentId } = await params;
  try {
    return await serveSchemeDocument(request, schemeId, documentId);
  } catch (error) {
    return documentErrorResponse(error);
  }
}

export async function HEAD(request: Request, context: Context) {
  const response = await GET(request, context);
  return new Response(null, { status: response.status, headers: response.headers });
}

export async function PUT(request: Request, { params }: Context) {
  const { schemeId, documentId } = await params;
  try {
    return await uploadSchemeDocument(request, schemeId, documentId);
  } catch (error) {
    return documentErrorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const { schemeId, documentId } = await params;
  try {
    return await deleteSchemeDocument(request, schemeId, documentId);
  } catch (error) {
    return documentErrorResponse(error);
  }
}
