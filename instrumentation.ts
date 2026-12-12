export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { assertMfaEncryptionKeyForProduction } = await import(
      "./lib/auth/mfa-config"
    );
    assertMfaEncryptionKeyForProduction();
    const { assertWorkspaceHost } = await import("./lib/workspace/host");
    assertWorkspaceHost();
    const { assertProductionSecrets, warnProductionEmail } = await import("./lib/security/startup-checks");
    assertProductionSecrets();
    warnProductionEmail();
  }
}
