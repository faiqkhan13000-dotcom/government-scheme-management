import assert from "node:assert/strict";
import test from "node:test";
import { maxDocumentBytes, documentSizeError } from "../src/lib/document-categories";
import { readDocumentBytes, uploadedFilename } from "../src/lib/document-http";

const limit = 20 * 1024 * 1024;
const pdf = Buffer.alloc(limit, 32);
pdf.write("%PDF-1.7\n");

test("PDF uploads below and at the 20 MB boundary", async () => {
  assert.equal(maxDocumentBytes, limit);
  for (const size of [limit - 1, limit]) {
    const bytes = await readDocumentBytes(new Response(pdf.subarray(0, size)));
    assert.equal(bytes.length, size);
  }
});

test("reject oversized declared lengths and streams even without content-length", async () => {
  const error = { status: 413, message: documentSizeError };
  await assert.rejects(readDocumentBytes(new Response(null, { headers: { "Content-Length": String(limit + 1) } })), error);
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(pdf);
      controller.enqueue(new Uint8Array(1));
      controller.close();
    },
  });
  await assert.rejects(readDocumentBytes(new Response(stream)), error);
});

test("PDF-only MIME, extension and signature checks", async () => {
  const request = (type: string, name: string) => new Request("https://example.org", {
    headers: { "content-type": type, "x-document-filename": name },
  });
  assert.equal(uploadedFilename(request("application/pdf", "plan.pdf")), "plan.pdf");
  assert.throws(() => uploadedFilename(request("text/plain", "plan.pdf")), { status: 415 });
  assert.throws(() => uploadedFilename(request("application/pdf", "plan.txt")), { status: 400 });
  await assert.rejects(readDocumentBytes(new Response("not a PDF")), { status: 415 });
});
