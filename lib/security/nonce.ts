import "server-only";

import { headers } from "next/headers";

import { NONCE_HEADER } from "@/lib/security/headers";

/** Per-request CSP nonce set by `middleware.ts` (undefined outside a request). */
export async function getRequestNonce(): Promise<string | undefined> {
  const value = (await headers()).get(NONCE_HEADER);
  return value && value.length > 0 ? value : undefined;
}
