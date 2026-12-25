import { ConversionError } from "../errors.js";
import { GroqProvider } from "./groqProvider.js";

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type GenerateOptions = {
  system: string;
  messages: ChatMessage[];
  /** Ask for a JSON-only reply. */
  json?: boolean;
  maxOutputTokens?: number;
};

/**
 * The only thing the rest of the app knows about AI. Swapping Gemini for
 * another model means writing one more class like GeminiProvider.
 */
export interface AiProvider {
  generate(options: GenerateOptions): Promise<string>;
}

// Chosen after comparing models on real resumes: flash-lite models were fast
// but too lenient, and the "-latest" alias was sometimes very slow. Google does
// retire versions, so if reviews start failing with "model not available",
// set GEMINI_MODEL in backend/.env.
export const DEFAULT_MODEL = "gemini-3.5-flash";
// Used only when the main model is busy, silent or retired. Quicker but more
// lenient, so a slightly gentler review beats an error page. Set
// GEMINI_FALLBACK_MODEL to an empty value to turn the fallback off.
export const DEFAULT_FALLBACK_MODEL = "gemini-3.5-flash-lite";

/** Used when no API key is set, so the feature fails with a clear message. */
export class UnconfiguredProvider implements AiProvider {
  async generate(): Promise<string> {
    throw new ConversionError(
      "The AI resume tools are not set up on this server yet.",
      503
    );
  }
}

type GeminiResponse = {
  candidates?: Array<{
    finishReason?: string;
    content?: { parts?: Array<{ text?: string }> };
  }>;
  promptFeedback?: { blockReason?: string };
};

/** An error worth trying again, or trying with another model. */
class RetryableAiError extends ConversionError {
  constructor(
    message: string,
    status: number,
    /** "busy": the same model may answer in a moment. Otherwise move on to the next model. */
    readonly kind: "busy" | "other"
  ) {
    super(message, status);
  }
}

export type GeminiOptions = {
  /** Tried when the main model is busy, silent or retired. */
  fallbackModel?: string;
  /** Pause before asking a busy model a second time. */
  retryDelayMs?: number;
};

export class GeminiProvider implements AiProvider {
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly baseUrl = "https://generativelanguage.googleapis.com/v1beta",
    private readonly options: GeminiOptions = {}
  ) {}

  /** While set in the future, a silent or retired main model is not asked again. */
  private skipMainUntil = 0;

  async generate({
    system,
    messages,
    json,
    maxOutputTokens = 4096,
  }: GenerateOptions): Promise<string> {
    const body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
      generationConfig: {
        temperature: json ? 0.3 : 0.7,
        maxOutputTokens,
        ...(json ? { responseMimeType: "application/json" } : {}),
      },
    };

    const { fallbackModel, retryDelayMs = 1500 } = this.options;
    const models = [this.model];
    if (fallbackModel && fallbackModel !== this.model) models.push(fallbackModel);

    let lastError: ConversionError | undefined;
    for (const [index, model] of models.entries()) {
      const hasFallback = models.length > 1;
      if (index === 0 && hasFallback && Date.now() < this.skipMainUntil) continue;
      // Leave room for the fallback inside the hosting platform's request limit.
      const timeoutMs = index === 0 && models.length > 1 ? 45_000 : 60_000;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          return await this.callModel(model, body, timeoutMs);
        } catch (error) {
          if (!(error instanceof RetryableAiError)) throw error;
          lastError = error;
          if (error.kind !== "busy") {
            // Silent or retired: stop waiting on it for the next few minutes.
            if (index === 0 && hasFallback) this.skipMainUntil = Date.now() + 5 * 60_000;
            break;
          }
          if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
        }
      }
    }
    throw lastError ?? new ConversionError("The AI service had a problem. Please try again.", 502);
  }

  private async callModel(model: string, body: unknown, timeoutMs: number): Promise<string> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/models/${model}:generateContent`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          // Sent as a header so the key never appears in a URL or a log.
          "x-goog-api-key": this.apiKey,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new RetryableAiError("The AI service did not respond. Please try again.", 502, "other");
    }

    if (response.status === 429) {
      throw new ConversionError(
        "The AI is busy right now. Please try again in a minute.",
        429
      );
    }
    if (response.status === 400 || response.status === 403) {
      // Do not echo the provider's message: it can mention the key.
      throw new ConversionError(
        "The AI service rejected the request. Check the server's API key and model name.",
        502
      );
    }
    if (response.status === 404) {
      throw new RetryableAiError(
        "The AI model is not available. Change GEMINI_MODEL on the server.",
        502,
        "other"
      );
    }
    if (response.status === 503 || response.status === 504) {
      // "High demand" spikes on Google's side are usually over in seconds.
      throw new RetryableAiError(
        "The AI is very busy right now. Please try again in a minute.",
        503,
        "busy"
      );
    }
    if (!response.ok) {
      throw new ConversionError("The AI service had a problem. Please try again.", 502);
    }

    const data = (await response.json()) as GeminiResponse;

    if (data.promptFeedback?.blockReason) {
      throw new ConversionError("The AI could not process this content.", 422);
    }

    const text = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim();

    if (!text) {
      throw new ConversionError("The AI returned an empty answer. Please try again.", 502);
    }
    return text;
  }
}

/**
 * Asks the main provider first. If it is overloaded, not answering or rejecting
 * the key, the backup providers get a turn. Content problems (422) are not
 * passed on: another provider would see the same text.
 */
/** One-line status messages for the hosting log. Never includes keys or resume text. */
function logAi(message: string): void {
  if (process.env.VITEST) return; // keep test output clean
  console.log(`[ai] ${message}`);
}

export class FallbackProvider implements AiProvider {
  constructor(
    private readonly main: AiProvider,
    private readonly backups: AiProvider[]
  ) {}

  async generate(options: GenerateOptions): Promise<string> {
    try {
      return await this.main.generate(options);
    } catch (mainError) {
      if (!(mainError instanceof ConversionError) || ![429, 502, 503].includes(mainError.status)) {
        throw mainError;
      }
      logAi(`main AI provider failed (HTTP ${mainError.status}); trying the backup`);
      for (const backup of this.backups) {
        try {
          return await backup.generate(options);
        } catch (backupError) {
          if (!(backupError instanceof ConversionError) || backupError.status === 422) throw backupError;
        }
      }
      throw mainError;
    }
  }
}

/**
 * Builds the AI setup from environment variables. With both keys set, Groq
 * answers first (a few seconds) and Gemini is the backup, because Gemini's free
 * tier is often slow or busy. Set AI_PRIMARY=gemini to reverse the order.
 */
export function providerFromEnv(): AiProvider {
  let gemini: AiProvider | undefined;
  let groq: AiProvider | undefined;

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    const fallbackModel = process.env.GEMINI_FALLBACK_MODEL?.trim() ?? DEFAULT_FALLBACK_MODEL;
    gemini = new GeminiProvider(geminiKey, process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL, undefined, {
      ...(fallbackModel ? { fallbackModel } : {}),
    });
  }

  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    groq = new GroqProvider(groqKey, process.env.GROQ_MODEL?.trim() || undefined);
  }

  const geminiFirst = process.env.AI_PRIMARY?.trim().toLowerCase() === "gemini";
  const [main, backup] = geminiFirst ? [gemini, groq] : [groq, gemini];
  const name = (p: AiProvider | undefined) => (p === gemini ? "gemini" : p === groq ? "groq" : "none");
  logAi(`providers ready: main=${name(main)}, backup=${name(backup)}`);

  if (main && backup) return new FallbackProvider(main, [backup]);
  return main ?? backup ?? new UnconfiguredProvider();
}
