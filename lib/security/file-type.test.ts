import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildAttachmentDisposition,
  checkUploadedFile,
  detectFileKind,
  safeDownloadType,
  sanitizeFileName,
} from "@/lib/security/file-type";

const PDF = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n");
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0]);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0x24, 0, 0, 0]), Buffer.from("WEBPVP8 ")]);
const SVG = Buffer.from('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');
const HTML = Buffer.from("<!DOCTYPE html><html><script>alert(1)</script></html>");

const check = (bytes: Buffer, fileName: string, declaredType: string) =>
  checkUploadedFile({ bytes, fileName, declaredType, maxBytes: 1024 * 1024 });

describe("file type detection", () => {
  it("detects the four allowed formats from magic bytes", () => {
    assert.equal(detectFileKind(PDF), "pdf");
    assert.equal(detectFileKind(PNG), "png");
    assert.equal(detectFileKind(JPEG), "jpeg");
    assert.equal(detectFileKind(WEBP), "webp");
    assert.equal(detectFileKind(SVG), null);
    assert.equal(detectFileKind(Buffer.from("PK\u0003\u0004docx")), null);
  });

  it("accepts consistent uploads and returns the verified MIME type", () => {
    assert.deepEqual(check(PDF, "facture.pdf", "application/pdf"), {
      ok: true, kind: "pdf", mime: "application/pdf", extension: "pdf",
    });
    assert.equal(check(JPEG, "photo.JPG", "image/jpeg").ok, true);
    assert.equal(check(JPEG, "photo.jpeg", "image/pjpeg").ok, true);
    assert.equal(check(PNG, "recu.png", "image/png").ok, true);
    assert.equal(check(WEBP, "recu.webp", "image/webp").ok, true);
  });

  it("refuses a fake PDF that contains HTML", () => {
    assert.deepEqual(check(HTML, "facture.pdf", "application/pdf"), {
      ok: false, reason: "active_content",
    });
  });

  it("refuses a PDF-looking polyglot preceded by markup", () => {
    const polyglot = Buffer.concat([Buffer.from("  <html><body>"), PDF]);
    assert.equal(check(polyglot, "x.pdf", "application/pdf").ok, false);
  });

  it("refuses an SVG renamed to PNG", () => {
    assert.deepEqual(check(SVG, "logo.png", "image/png"), {
      ok: false, reason: "active_content",
    });
    const bareSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>');
    assert.equal(check(bareSvg, "logo.png", "image/png").ok, false);
  });

  it("refuses plain text, JavaScript and unknown binaries", () => {
    assert.deepEqual(check(Buffer.from("hello"), "note.txt", "text/plain"), {
      ok: false, reason: "unknown_content",
    });
    assert.equal(check(Buffer.from("alert(1)"), "x.js", "text/javascript").ok, false);
    assert.equal(check(Buffer.from([0x7f, 0x45, 0x4c, 0x46]), "x.pdf", "application/pdf").ok, false);
  });

  it("refuses when the declared type does not match the real type", () => {
    assert.deepEqual(check(PNG, "recu.png", "application/pdf"), {
      ok: false, reason: "declared_type_mismatch",
    });
    assert.deepEqual(check(PDF, "facture.pdf", ""), {
      ok: false, reason: "declared_type_mismatch",
    });
  });

  it("refuses when the extension does not match the real type", () => {
    assert.deepEqual(check(PDF, "facture.html", "application/pdf"), {
      ok: false, reason: "extension_mismatch",
    });
    assert.deepEqual(check(PNG, "recu", "image/png"), {
      ok: false, reason: "extension_mismatch",
    });
  });

  it("enforces size limits and empty files", () => {
    assert.deepEqual(check(Buffer.alloc(0), "x.pdf", "application/pdf"), { ok: false, reason: "empty" });
    assert.deepEqual(
      checkUploadedFile({ bytes: PDF, fileName: "x.pdf", declaredType: "application/pdf", maxBytes: 4 }),
      { ok: false, reason: "too_large" },
    );
  });

  it("restricts to a subset when asked", () => {
    const result = checkUploadedFile({
      bytes: PNG, fileName: "x.png", declaredType: "image/png", maxBytes: 1024, allowed: ["pdf"],
    });
    assert.deepEqual(result, { ok: false, reason: "unknown_content" });
  });
});

describe("file names", () => {
  it("strips paths, control characters, quotes and separators", () => {
    assert.equal(sanitizeFileName("../../etc/passwd"), "passwd");
    assert.equal(sanitizeFileName("C:\\Users\\x\\facture.pdf"), "facture.pdf");
    assert.equal(sanitizeFileName('a"b\r\nSet-Cookie: x=1;.pdf'), "abSet-Cookie x=1.pdf");
    assert.equal(sanitizeFileName("...hidden.pdf"), "hidden.pdf");
    assert.equal(sanitizeFileName("\r\n"), "document");
  });

  it("bounds the length and keeps the extension", () => {
    const name = sanitizeFileName(`${"a".repeat(300)}.pdf`);
    assert.equal(name.length, 120);
    assert.ok(name.endsWith(".pdf"));
  });

  it("builds an RFC 6266 attachment header that cannot be split", () => {
    const header = buildAttachmentDisposition('facture "été"\r\nSet-Cookie: x=1.pdf');
    assert.doesNotMatch(header, /[\r\n]/);
    assert.match(header, /^attachment; filename="[^"]*"; filename\*=UTF-8''/);
    const asciiPart = /filename="([^"]*)"/.exec(header)?.[1] ?? "";
    assert.match(asciiPart, /^[\x20-\x7e]*$/);
    assert.ok(header.includes("%C3%A9t%C3%A9"));
  });
});

describe("download type", () => {
  it("serves only verified types, even for older records", () => {
    assert.equal(safeDownloadType("application/pdf"), "application/pdf");
    for (const mime of ["text/html", "image/svg+xml", "text/plain", "", "application/pdf\r\nX: y"]) {
      assert.equal(safeDownloadType(mime), "application/octet-stream");
    }
  });
});
