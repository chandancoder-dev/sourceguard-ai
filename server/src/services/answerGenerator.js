const PRIVATE_INTERVIEW_MARKERS = /older passengers|volunteers helping|low-light winter crossing/i;

const hasAuthorizedInterview = (evidencePackage) => {
  const refs = evidencePackage.references || [];
  return refs.some((ref) => ref.slug === "interview-a");
};

const validateGeneratedAnswer = (text, evidencePackage) => {
  if (typeof text !== "string" || !text.trim()) {
    return { valid: false, reason: "Generated answer was empty." };
  }

  // Defense-in-depth: never allow private interview markers through when Interview A is not permitted.
  if (!hasAuthorizedInterview(evidencePackage) && PRIVATE_INTERVIEW_MARKERS.test(text)) {
    return {
      valid: false,
      reason: "Generated answer contained unpermitted private interview details.",
    };
  }

  return { valid: true, reason: null };
};

/**
 * Provider-independent answer generator.
 * - Uses deterministic rule-based generation by default (no external LLM required).
 * - When a providerAdapter is supplied, it receives ONLY already-authorized evidencePackage
 *   (never restricted source text or stale history) and falls back deterministically on failure.
 */
export const generateGroundedAnswer = async ({
  question,
  intent,
  evidencePackage,
  audience,
  providerAdapter = null,
}) => {
  const fallbackAnswer =
    evidencePackage.draftAnswer ||
    "The available authorized evidence does not establish an answer to this question.";

  if (!providerAdapter || typeof providerAdapter.generate !== "function") {
    return {
      answer: fallbackAnswer,
      provider: "deterministic-fallback",
      generationMode: "rule_based_fallback",
      usedFallback: true,
      fallbackReason: "No external LLM provider configured.",
    };
  }

  const allowedSourceIds = [
    ...new Set((evidencePackage.allowedSourceIds || []).map(String)),
  ];
  const allowedSourceIdSet = new Set(allowedSourceIds);
  const authorizedEvidencePackage = {
    ...evidencePackage,
    facts: (evidencePackage.facts || []).filter(
      (fact) => fact?.sourceId && allowedSourceIdSet.has(String(fact.sourceId)),
    ),
    references: (evidencePackage.references || []).filter(
      (reference) =>
        reference?.sourceId &&
        allowedSourceIdSet.has(String(reference.sourceId)),
    ),
    allowedSourceIds,
  };

  try {
    // Pass strictly pre-authorized evidence only.
    const providerResult = await providerAdapter.generate({
      question,
      intent,
      audience,
      authorizedEvidence: {
        facts: authorizedEvidencePackage.facts,
        references: authorizedEvidencePackage.references,
        allowedSourceIds: authorizedEvidencePackage.allowedSourceIds,
      },
    });

    const candidateText =
      typeof providerResult === "string"
        ? providerResult
        : providerResult?.text || providerResult?.answer || "";

    const check = validateGeneratedAnswer(
      candidateText,
      authorizedEvidencePackage,
    );
    if (!check.valid) {
      return {
        answer: fallbackAnswer,
        provider: "deterministic-fallback",
        generationMode: "rule_based_fallback",
        usedFallback: true,
        fallbackReason: check.reason,
      };
    }

    return {
      answer: candidateText.trim(),
      provider: providerAdapter.name || "custom-provider",
      generationMode: "llm_provider",
      usedFallback: false,
      fallbackReason: null,
    };
  } catch (error) {
    return {
      answer: fallbackAnswer,
      provider: "deterministic-fallback",
      generationMode: "rule_based_fallback",
      usedFallback: true,
      fallbackReason: `Provider failed: ${error.message}`,
    };
  }
};
