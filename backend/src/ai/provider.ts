import { ConversionError } from "../errors.js";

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

export class GeminiProvider implements AiProvider {
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly baseUrl = "https://generativelanguage.googleapis.com/v1beta"
  ) {}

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

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/models/${this.model}:generateContent`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          // Sent as a header so the key never appears in a URL or a log.
          "x-goog-api-key": this.apiKey,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(60_000),
      });
    } catch {
      throw new ConversionError("The AI service did not respond. Please try again.", 502);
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
      throw new ConversionError(
        "The AI model is not available. Change GEMINI_MODEL on the server.",
        502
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

export function providerFromEnv(): AiProvider {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return new UnconfiguredProvider();
  return new GeminiProvider(key, process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL);
}
