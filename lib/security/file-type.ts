/**
 * Upload validation without third-party dependency: allow-list of formats,
 * real type detected from magic bytes, declared type and extension must agree.
 *
 * Accepted: PDF, PNG, JPEG, WEBP. Office formats (DOCX, XLSX) are not
 * accepted: no existing flow uses them (checked 2026-11-26), and a ZIP
 * container cannot be told apart from an arbitrary archive by magic bytes.
 * Never accepted: SVG, HTML, XML, JavaScript or anything else.
 */

export const UPLOAD_REFUSED = "Fichier refusé : PDF, PNG, JPEG ou WEBP uniquement.";

export type AllowedFileKind = "pdf" | "png" | "jpeg" | "webp";

type KindSpec = {
  mime: string;
  extensions: readonly string[];
  /** Extra MIME spellings browsers send for the same format. */
  aliases?: readonly string[];
};

export const ALLOWED_FILE_KINDS: Record<AllowedFileKind, KindSpec> = {
  pdf: { mime: "application/pdf", extensions: ["pdf"] },
  png: { mime: "image/png", extensions: ["png"] },
  jpeg: { mime: "image/jpeg", extensions: ["jpg", "jpeg"], aliases: ["image/jpg", "image/pjpeg"] },
  webp: { mime: "image/webp", extensions: ["webp"] },
};

export type FileCheckFailure =
  | "empty"
  | "too_large"
  | "unknown_content"
  | "active_content"
  | "declared_type_mismatch"
  | "extension_mismatch";

export type FileCheckResult =
  | { ok: true; kind: AllowedFileKind; mime: string; extension: string }
  | { ok: false; reason: FileCheckFailure };

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((value, index) => bytes[offset + index] === value);
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  let out = "";
  for (let i = start; i < Math.min(end, bytes.length); i += 1) {
    out += String.fromCharCode(bytes[i]!);
  }
  return out;
}

/** Real format from the first bytes, or null when not in the allow-list. */
export function detectFileKind(bytes: Uint8Array): AllowedFileKind | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf"; // %PDF-
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "webp";
  return null;
}

/**
 * Markup a browser could render as a document if the type were ever lost.
 * Checked on the first KiB even for files whose magic bytes match: a
 * polyglot "PDF" that starts with HTML is refused.
 */
export function looksLikeActiveContent(bytes: Uint8Array): boolean {
  let head = ascii(bytes, 0, 1024).toLowerCase();
  head = head.replace(/^\ufeff/, "").replace(/^[\s\0]+/, "");
  return /^(<\?xml|<!doctype|<html|<svg|<script|<head|<body|<iframe|<object|<embed|<\?php)/.test(head);
}

export function fileExtension(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
}

function declaredMatches(kind: AllowedFileKind, declared: string): boolean {
  const spec = ALLOWED_FILE_KINDS[kind];
  const value = declared.split(";")[0]!.trim().toLowerCase();
  return value === spec.mime || (spec.aliases ?? []).includes(value);
}

export function checkUploadedFile(input: {
  bytes: Uint8Array;
  fileName: string;
  declaredType: string;
  maxBytes: number;
  allowed?: readonly AllowedFileKind[];
}): FileCheckResult {
  const allowed = input.allowed ?? (Object.keys(ALLOWED_FILE_KINDS) as AllowedFileKind[]);
  if (input.bytes.length === 0) return { ok: false, reason: "empty" };
  if (input.bytes.length > input.maxBytes) return { ok: false, reason: "too_large" };
  if (looksLikeActiveContent(input.bytes)) return { ok: false, reason: "active_content" };

  const kind = detectFileKind(input.bytes);
  if (!kind || !allowed.includes(kind)) return { ok: false, reason: "unknown_content" };
  if (!declaredMatches(kind, input.declaredType)) {
    return { ok: false, reason: "declared_type_mismatch" };
  }
  const extension = fileExtension(input.fileName);
  if (!ALLOWED_FILE_KINDS[kind].extensions.includes(extension)) {
    return { ok: false, reason: "extension_mismatch" };
  }
  return { ok: true, kind, mime: ALLOWED_FILE_KINDS[kind].mime, extension };
}

/**
 * Display name safe for storage and headers: no path, no control characters
 * (CR/LF), no quotes or backslashes, bounded length, extension preserved.
 */
export function sanitizeFileName(fileName: string, fallback = "document"): string {
  const base = (fileName.split(/[\\/]/).pop() ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f"\\;:*?<>|]/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[.\s]+/, "")
    .trim();
  if (!base) return fallback;
  if (base.length <= 120) return base;
  const extension = fileExtension(base);
  const stem = base.slice(0, 120 - (extension ? extension.length + 1 : 0));
  return extension ? `${stem}.${extension}` : stem;
}

/**
 * RFC 6266 `attachment` header: ASCII fallback in `filename`, full UTF-8
 * name in `filename*` (RFC 5987 percent-encoding).
 */
export function buildAttachmentDisposition(fileName: string): string {
  const safe = sanitizeFileName(fileName);
  const asciiName = safe.replace(/[^\x20-\x7e]/g, "_");
  const encoded = encodeURIComponent(safe).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${asciiName}"; filename*=UTF-8''${encoded}`;
}

/** Stored types are re-checked at download: anything else is opaque bytes. */
export function safeDownloadType(storedMime: string): string {
  const allowed = Object.values(ALLOWED_FILE_KINDS).map((spec) => spec.mime);
  return allowed.includes(storedMime) ? storedMime : "application/octet-stream";
}
