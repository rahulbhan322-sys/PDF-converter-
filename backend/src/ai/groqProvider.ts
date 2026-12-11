import { ConversionError } from "../errors.js";
import type { AiProvider, GenerateOptions } from "./provider.js";

// Groq speaks the same JSON format as OpenAI's chat API. Used as a backup when
// Gemini is busy. Check Groq's model list if this one is ever retired.
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";

type ChatCompletion = {
  choices?: Array<{ message?: { content?: string | null } }>;
};

export class GroqProvider implements AiProvider {
  constructor(
    private readonly apiKey: string,
    private readonly model: string = DEFAULT_GROQ_MODEL,
    private readonly baseUrl = "https://api.groq.com/openai/v1"
  ) {}

  async generate({
    system,
    messages,
    json,
    maxOutputTokens = 4096,
  }: GenerateOptions): Promise<string> {
    const body = {
      model: this.model,
      messages: [{ role: "system", content: system }, ...messages],
      temperature: json ? 0.3 : 0.7,
      max_completion_tokens: maxOutputTokens,
      ...(json ? { response_format: { type: "json_object" } } : {}),
    };

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          // Sent as a header so the key never appears in a URL or a log.
          authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(40_000),
      });
    } catch {
      throw new ConversionError("The AI service did not respond. Please try again.", 502);
    }

    if (response.status === 429) {
      throw new ConversionError("The AI is busy right now. Please try again in a minute.", 429);
    }
    if (response.status === 503 || response.status === 504) {
      throw new ConversionError("The AI is very busy right now. Please try again in a minute.", 503);
    }
    if (response.status === 401 || response.status === 403 || response.status === 400) {
      // Do not echo the provider's message: it can mention the key.
      throw new ConversionError(
        "The AI service rejected the request. Check the server's API key and model name.",
        502
      );
    }
    if (response.status === 404) {
      throw new ConversionError("The AI model is not available. Change GROQ_MODEL on the server.", 502);
    }
    if (!response.ok) {
      throw new ConversionError("The AI service had a problem. Please try again.", 502);
    }

    const data = (await response.json()) as ChatCompletion;
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new ConversionError("The AI returned an empty answer. Please try again.", 502);
    }
    return text;
  }
}
