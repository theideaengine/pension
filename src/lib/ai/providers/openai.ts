// =============================================================================
// OpenAI Provider (Fallback)
// =============================================================================

import {
  AIProvider,
  AIProviderInterface,
  AICompletionRequest,
  AICompletionResponse,
  AIStreamChunk,
  AIProviderError,
  providerFailure,
} from "../types";
import { fetchWithTimeout, TIMEOUTS } from "@/lib/fetchWithTimeout";

const OPENAI_API_URL = "https://api.openai.com/v1/chat/completions";
const DEFAULT_MODEL = "gpt-4o-mini";

interface OpenAIMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

interface OpenAIRequest {
  model: string;
  messages: OpenAIMessage[];
  max_tokens?: number;
  temperature?: number;
  stream?: boolean;
}

interface OpenAIResponse {
  id: string;
  model: string;
  choices: Array<{
    message: { role: string; content: string };
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

interface OpenAIStreamChunk {
  id: string;
  model: string;
  choices: Array<{
    delta: { content?: string; role?: string };
    finish_reason: string | null;
  }>;
}

export class OpenAIProvider implements AIProviderInterface {
  readonly name: AIProvider = "openai";
  private apiKey: string;
  private model: string;

  constructor(apiKey?: string, model?: string) {
    this.apiKey = apiKey || process.env.OPENAI_API_KEY || "";
    this.model = model || DEFAULT_MODEL;
  }

  async isAvailable(): Promise<boolean> {
    return !!this.apiKey;
  }

  async complete(request: AICompletionRequest): Promise<AICompletionResponse> {
    if (!this.apiKey) {
      throw new AIProviderError("The OpenAI API key is not set.");
    }

    const messages: OpenAIMessage[] = [];

    if (request.systemPrompt) {
      messages.push({ role: "system", content: request.systemPrompt });
    }

    messages.push(
      ...request.messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    );

    const openaiRequest: OpenAIRequest = {
      model: this.model,
      messages,
      max_tokens: request.maxTokens ?? 2048,
      temperature: request.temperature ?? 0.7,
    };

    const response = await fetchWithTimeout(OPENAI_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(openaiRequest),
      timeout: TIMEOUTS.AI_COMPLETION,
    });

    if (!response.ok) {
      throw await providerFailure("OpenAI", response);
    }

    const data: OpenAIResponse = await response.json();

    return {
      content: data.choices[0]?.message.content || "",
      provider: "openai",
      model: data.model,
      usage: {
        promptTokens: data.usage.prompt_tokens,
        completionTokens: data.usage.completion_tokens,
        totalTokens: data.usage.total_tokens,
      },
      finishReason: data.choices[0]?.finish_reason,
    };
  }

  async *stream(request: AICompletionRequest): AsyncGenerator<AIStreamChunk> {
    if (!this.apiKey) {
      throw new AIProviderError("The OpenAI API key is not set.");
    }

    const messages: OpenAIMessage[] = [];

    if (request.systemPrompt) {
      messages.push({ role: "system", content: request.systemPrompt });
    }

    messages.push(
      ...request.messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    );

    const openaiRequest: OpenAIRequest = {
      model: this.model,
      messages,
      max_tokens: request.maxTokens ?? 2048,
      temperature: request.temperature ?? 0.7,
      stream: true,
    };

    const response = await fetchWithTimeout(OPENAI_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(openaiRequest),
      timeout: TIMEOUTS.AI_STREAMING,
    });

    if (!response.ok) {
      throw await providerFailure("OpenAI", response);
    }

    if (!response.body) {
      throw new AIProviderError("OpenAI sent an empty answer.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    try {
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6).trim();
            if (data === "[DONE]") {
              yield {
                content: "",
                done: true,
                provider: "openai",
                model: this.model,
              };
              continue;
            }

            try {
              const chunk: OpenAIStreamChunk = JSON.parse(data);
              const content = chunk.choices[0]?.delta?.content || "";
              const isDone = chunk.choices[0]?.finish_reason !== null;

              if (content || isDone) {
                yield {
                  content,
                  done: isDone,
                  provider: "openai",
                  model: chunk.model,
                };
              }
            } catch {
              // Skip malformed JSON
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }
}
