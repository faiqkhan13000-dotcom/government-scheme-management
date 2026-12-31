import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readDocumentBytes } from "../src/lib/document-http";
import { fileFormat } from "../src/lib/document-categories";

test("Office content validation checks package structure, type and macros", async () => {
  const dir = await mkdtemp(join(tmpdir(), "portal-fixture-"));
  async function pack(path: string, content: string) {
    const full = join(dir, path);
    await mkdir(join(full, ".."), { recursive: true });
    await writeFile(full, content);
    const zip = spawnSync("zip", ["-qr", "-", "."], { cwd: dir });
    assert.equal(zip.status, 0);
    return new Response(new Uint8Array(zip.stdout));
  }
  try {
    assert.equal(fileFormat("PC-I.DOCX"), "docx");
    assert.equal(fileFormat("PC-I.docm"), null);
    await pack("[Content_Types].xml", "<Types/>");
    await pack("_rels/.rels", "<Relationships/>");
    const word = await pack("word/document.xml", "<w:document/>");
    await assert.rejects(readDocumentBytes(word.clone(), "xlsx"), { status: 415 });
    assert.ok((await readDocumentBytes(word, "docx")).length > 0);
    const workbook = await pack("xl/workbook.xml", "<workbook/>");
    assert.ok((await readDocumentBytes(workbook, "xlsx")).length > 0);
    const macro = await pack("xl/vbaProject.bin", "blocked fixture");
    await assert.rejects(readDocumentBytes(macro, "xlsx"), { status: 415 });
    await assert.rejects(readDocumentBytes(new Response("invalid archive".repeat(8)), "docx"), { status: 415 });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
