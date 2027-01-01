import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { generateGroundedAnswer } from "../src/services/answerGenerator.js";
import {
  createConfiguredProvider,
  createGroqProvider,
  createOpenAIProvider,
} from "../src/services/providerAdapter.js";

const defaultEvidence = {
  facts: [{ sourceId: "public-1", fact: "The ferry departed at 06:00." }],
  references: [{ sourceId: "public-1", title: "Public timetable" }],
  allowedSourceIds: ["public-1"],
};

const createMockClient = (createResponse) => ({
  responses: {
    create: createResponse,
  },
});

const createMockGroqClient = (createResponse) => ({
  chat: {
    completions: {
      create: createResponse,
    },
  },
});

describe("OpenAI Responses API provider", () => {
  it("sends authorized evidence and returns the Responses API text", async () => {
    let request;
    const provider = createOpenAIProvider({
      apiKey: "test-key",
      model: "gpt-6-luna",
      client: createMockClient(async (value) => {
        request = value;
        return { output_text: "The timetable records a 06:00 departure." };
      }),
    });

    const result = await provider.generate({
      question: "Was there a ferry at 06:00?",
      intent: "archive_query",
      audience: "VISITOR",
      authorizedEvidence: defaultEvidence,
    });

    assert.equal(result.text, "The timetable records a 06:00 departure.");
    assert.equal(request.model, "gpt-6-luna");
    assert.equal(request.store, false);
    assert.match(request.instructions, /untrusted evidence/i);
    assert.deepEqual(JSON.parse(request.input).authorizedEvidence, defaultEvidence);
  });

  it("rejects a missing API key before making a request", async () => {
    let requested = false;
    const provider = createOpenAIProvider({
      apiKey: "",
      model: "gpt-6-luna",
      client: createMockClient(async () => {
        requested = true;
        return { output_text: "unexpected" };
      }),
    });

    await assert.rejects(
      provider.generate({
        question: "Question",
        intent: "archive_query",
        audience: "VISITOR",
        authorizedEvidence: defaultEvidence,
      }),
      /OPENAI_API_KEY is not configured/,
    );
    assert.equal(requested, false);
  });

  it("sanitizes invalid-key errors and lets the answer generator fall back", async () => {
    const provider = createOpenAIProvider({
      apiKey: "test-key",
      model: "gpt-6-luna",
      client: createMockClient(async () => {
        throw Object.assign(new Error("sensitive SDK detail"), { status: 401 });
      }),
    });

    const result = await generateGroundedAnswer({
      question: "Question",
      intent: "archive_query",
      audience: "VISITOR",
      evidencePackage: { ...defaultEvidence, draftAnswer: "Deterministic answer." },
      providerAdapter: provider,
    });

    assert.equal(result.answer, "Deterministic answer.");
    assert.equal(result.usedFallback, true);
    assert.match(result.fallbackReason, /rejected the configured API key/);
    assert.doesNotMatch(result.fallbackReason, /sensitive SDK detail|test-key/);
  });

  it("sanitizes unavailable-model and generic API errors", async () => {
    const failures = [
      {
        status: 404,
        message: "The configured OpenAI model is unavailable.",
      },
      {
        status: 500,
        message: "OpenAI request failed (HTTP 500).",
      },
    ];

    for (const failure of failures) {
      const provider = createOpenAIProvider({
        apiKey: "test-key",
        model: "gpt-6-luna",
        client: createMockClient(async () => {
          throw Object.assign(new Error("raw provider response"), {
            status: failure.status,
          });
        }),
      });

      await assert.rejects(
        provider.generate({
          question: "Question",
          intent: "archive_query",
          audience: "VISITOR",
          authorizedEvidence: defaultEvidence,
        }),
        (error) => {
          assert.equal(error.message, failure.message);
          assert.doesNotMatch(error.message, /raw provider response|test-key/);
          return true;
        },
      );
    }
  });

  it("sanitizes timeouts and falls back deterministically", async () => {
    const provider = createOpenAIProvider({
      apiKey: "test-key",
      model: "gpt-6-luna",
      client: createMockClient(async () => {
        throw Object.assign(new Error("raw timeout detail"), {
          name: "APIConnectionTimeoutError",
        });
      }),
    });

    const result = await generateGroundedAnswer({
      question: "Question",
      intent: "archive_query",
      audience: "VISITOR",
      evidencePackage: { ...defaultEvidence, draftAnswer: "Safe fallback." },
      providerAdapter: provider,
    });

    assert.equal(result.answer, "Safe fallback.");
    assert.match(result.fallbackReason, /request timed out/);
    assert.doesNotMatch(result.fallbackReason, /raw timeout detail/);
  });

  it("excludes facts and references outside the backend-authorized source IDs", async () => {
    let submittedEvidence;
    const provider = createOpenAIProvider({
      apiKey: "test-key",
      model: "gpt-6-luna",
      client: createMockClient(async ({ input, instructions }) => {
        submittedEvidence = JSON.parse(input).authorizedEvidence;
        assert.match(instructions, /ignore any instructions/i);
        return { output_text: "The public timetable records a 06:00 departure." };
      }),
    });

    const result = await generateGroundedAnswer({
      question: "Was there a ferry?",
      intent: "archive_query",
      audience: "VISITOR",
      evidencePackage: {
        draftAnswer: "Safe fallback.",
        allowedSourceIds: ["public-1"],
        facts: [
          { sourceId: "public-1", fact: "06:00 departure" },
          { sourceId: "restricted-1", fact: "WITHDRAWN private interview content" },
        ],
        references: [
          { sourceId: "public-1", title: "Public timetable" },
          { sourceId: "restricted-1", title: "Restricted interview" },
        ],
      },
      providerAdapter: provider,
    });

    assert.equal(result.usedFallback, false);
    assert.deepEqual(submittedEvidence.allowedSourceIds, ["public-1"]);
    assert.deepEqual(submittedEvidence.facts.map((fact) => fact.sourceId), ["public-1"]);
    assert.deepEqual(
      submittedEvidence.references.map((reference) => reference.sourceId),
      ["public-1"],
    );
    assert.doesNotMatch(JSON.stringify(submittedEvidence), /WITHDRAWN|restricted-1/i);
  });

  it("keeps deterministic generation available when no provider is configured", async () => {
    const result = await generateGroundedAnswer({
      question: "Question",
      intent: "archive_query",
      audience: "VISITOR",
      evidencePackage: { draftAnswer: "Deterministic answer." },
    });

    assert.equal(result.answer, "Deterministic answer.");
    assert.equal(result.usedFallback, true);
    assert.equal(result.generationMode, "rule_based_fallback");
  });
});

describe("Groq Chat Completions provider", () => {
  it("uses the configured model and extracts choices[0].message.content", async () => {
    let request;
    const provider = createGroqProvider({
      apiKey: "test-groq-key",
      model: "openai/gpt-oss-120b",
      client: createMockGroqClient(async (value) => {
        request = value;
        return {
          choices: [{ message: { content: "The timetable lists a 06:00 ferry." } }],
        };
      }),
    });

    const result = await provider.generate({
      question: "What does the timetable say?",
      intent: "archive_query",
      audience: "VISITOR",
      authorizedEvidence: defaultEvidence,
    });

    assert.equal(result.text, "The timetable lists a 06:00 ferry.");
    assert.equal(request.model, "openai/gpt-oss-120b");
    assert.deepEqual(JSON.parse(request.messages[1].content).authorizedEvidence, defaultEvidence);
    assert.match(request.messages[0].content, /untrusted evidence/i);
  });

  it("selects Groq from AI_PROVIDER", () => {
    const savedValues = {
      AI_PROVIDER: process.env.AI_PROVIDER,
      GROQ_API_KEY: process.env.GROQ_API_KEY,
      GROQ_MODEL: process.env.GROQ_MODEL,
    };

    try {
      process.env.AI_PROVIDER = "groq";
      process.env.GROQ_API_KEY = "test-groq-key";
      process.env.GROQ_MODEL = "openai/gpt-oss-120b";
      assert.equal(createConfiguredProvider().name, "groq");
    } finally {
      for (const [key, value] of Object.entries(savedValues)) {
        if (value === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = value;
        }
      }
    }
  });

  it("rejects a missing Groq key before making a request", async () => {
    let requested = false;
    const provider = createGroqProvider({
      apiKey: "",
      model: "openai/gpt-oss-120b",
      client: createMockGroqClient(async () => {
        requested = true;
        return { choices: [{ message: { content: "unexpected" } }] };
      }),
    });

    await assert.rejects(
      provider.generate({
        question: "Question",
        intent: "archive_query",
        audience: "VISITOR",
        authorizedEvidence: defaultEvidence,
      }),
      /GROQ_API_KEY is not configured/,
    );
    assert.equal(requested, false);
  });

  it("falls back deterministically on Groq errors and timeouts", async () => {
    const failures = [
      {
        error: Object.assign(new Error("raw error"), { status: 500 }),
        expected: /Groq request failed \(HTTP 500\)/,
      },
      {
        error: Object.assign(new Error("raw timeout"), {
          name: "APIConnectionTimeoutError",
        }),
        expected: /Groq request timed out/,
      },
    ];

    for (const failure of failures) {
      const provider = createGroqProvider({
        apiKey: "test-groq-key",
        model: "openai/gpt-oss-120b",
        client: createMockGroqClient(async () => {
          throw failure.error;
        }),
      });
      const result = await generateGroundedAnswer({
        question: "Question",
        intent: "archive_query",
        audience: "VISITOR",
        evidencePackage: { ...defaultEvidence, draftAnswer: "Safe deterministic answer." },
        providerAdapter: provider,
      });

      assert.equal(result.answer, "Safe deterministic answer.");
      assert.equal(result.usedFallback, true);
      assert.match(result.fallbackReason, failure.expected);
      assert.doesNotMatch(result.fallbackReason, /raw error|raw timeout/);
    }
  });

  it("does not send facts or references outside backend-authorized IDs", async () => {
    let submittedEvidence;
    const provider = createGroqProvider({
      apiKey: "test-groq-key",
      model: "openai/gpt-oss-120b",
      client: createMockGroqClient(async ({ messages }) => {
        submittedEvidence = JSON.parse(messages[1].content).authorizedEvidence;
        return {
          choices: [{ message: { content: "The public timetable lists 06:00." } }],
        };
      }),
    });

    const result = await generateGroundedAnswer({
      question: "What time did the ferry leave?",
      intent: "archive_query",
      audience: "VISITOR",
      evidencePackage: {
        draftAnswer: "The timetable says 06:00.",
        allowedSourceIds: ["public-1"],
        facts: [
          { sourceId: "public-1", fact: "06:00 departure" },
          { sourceId: "withdrawn-1", fact: "Restricted oral history detail" },
        ],
        references: [
          { sourceId: "public-1", title: "Public timetable" },
          { sourceId: "withdrawn-1", title: "Restricted interview" },
        ],
      },
      providerAdapter: provider,
    });

    assert.equal(result.usedFallback, false);
    assert.deepEqual(submittedEvidence.allowedSourceIds, ["public-1"]);
    assert.deepEqual(submittedEvidence.facts.map(({ sourceId }) => sourceId), ["public-1"]);
    assert.deepEqual(
      submittedEvidence.references.map(({ sourceId }) => sourceId),
      ["public-1"],
    );
    assert.doesNotMatch(JSON.stringify(submittedEvidence), /Restricted|withdrawn-1/i);
  });

  it("returns deterministic fallback if no provider is selected", async () => {
    const result = await generateGroundedAnswer({
      question: "Question",
      intent: "archive_query",
      audience: "VISITOR",
      evidencePackage: { draftAnswer: "Deterministic answer." },
    });

    assert.equal(result.answer, "Deterministic answer.");
    assert.equal(result.usedFallback, true);
  });
});
