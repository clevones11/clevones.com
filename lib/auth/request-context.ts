import { headers } from "next/headers";

import { clientIpForAudit, getClientIpFromHeaders } from "@/lib/http/client-ip";

export async function getRequestAuditContext() {
  const headerStore = await headers();
  const userAgent = headerStore.get("user-agent");

  return {
    ipAddress: clientIpForAudit(getClientIpFromHeaders(headerStore)),
    userAgent: userAgent ? userAgent.slice(0, 512) : null,
  };
}
