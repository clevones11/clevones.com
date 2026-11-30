import type { InitiativeSubmissionPayload } from "@/lib/validation/initiative-submission";

/**
 * Logs submission metadata in development without exposing document
 * references or private contact details beyond what is needed for debugging.
 */
export function logInitiativeSubmissionInDevelopment(
  submission: InitiativeSubmissionPayload,
): void {
  if (process.env.NODE_ENV !== "development") {
    return;
  }

  if (submission.intent === "product") {
    // Lengths and flags only: no personal contact data in logs.
    console.info("[initiative-submission] Received product inquiry:", {
      receivedAt: new Date().toISOString(),
      intent: submission.intent,
      product: submission.product,
      organizationNameLength: submission.organizationName.length,
      estimatedUsersProvided: Boolean(submission.estimatedUsers),
      needLength: submission.need.length,
      phoneProvided: Boolean(submission.phone),
      locationProvided: Boolean(submission.location),
      privacyConsent: submission.privacyConsent,
    });
    return;
  }

  const safeRecord = {
    receivedAt: new Date().toISOString(),
    intent: submission.intent,
    organizationNameLength: submission.organizationName.length,
    legalStatus: submission.legalStatus,
    country: submission.country,
    actorType: submission.actorType,
    actorTypeOtherProvided: Boolean(submission.actorTypeOther),
    initiativeTitleLength: submission.initiativeTitle.length,
    initiativeStage: submission.initiativeStage,
    territoryConcerned: submission.territoryConcerned,
    shortDescriptionLength: submission.shortDescription.length,
    complianceStatusLength: submission.complianceStatus.length,
    expectedCollaborationTypeLength:
      submission.expectedCollaborationType.length,
    complianceConfirmation: submission.complianceConfirmation,
    websiteProvided: Boolean(submission.website),
    phoneProvided: Boolean(submission.phone),
    documentationReferencesProvided: Boolean(
      submission.availableDocumentation,
    ),
    documentationReferencesLength: submission.availableDocumentation.length,
  };

  console.info(
    "[initiative-submission] Received structured submission:",
    safeRecord,
  );
}
