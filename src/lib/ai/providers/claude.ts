// =============================================================================
// Claude Provider (Secondary)
// =============================================================================

import {
  AIProvider,
  AIProviderInterface,
  AICompletionRequest,
  AICompletionResponse,
  AIStreamChunk,
} from "../types";
import { fetchWithTimeout, TIMEOUTS } from "@/lib/fetchWithTimeout";

const CLAUDE_API_URL = "https://api.anthropic.com/v1/messages";
const DEFAULT_MODEL = "claude-3-haiku-20240307";
const ANTHROPIC_VERSION = "2023-06-01";

interface ClaudeMessage {
  role: "user" | "assistant";
  content: string;
}

interface ClaudeRequest {
  model: string;
  max_tokens: number;
  system?: string;
  messages: ClaudeMessage[];
  stream?: boolean;
  temperature?: number;
}

interface ClaudeResponse {
  id: string;
  type: string;
  role: string;
  content: Array<{ type: string; text: string }>;
  model: string;
  stop_reason: string;
  usage: {
    input_tokens: number;
    output_tokens: number;
  };
}

interface ClaudeStreamEvent {
  type: string;
  index?: number;
  delta?: { type: string; text?: string };
  message?: ClaudeResponse;
  usage?: { output_tokens: number };
}

export class ClaudeProvider implements AIProviderInterface {
  readonly name: AIProvider = "claude";
  private apiKey: string;
  private model: string;

  constructor(apiKey?: string, model?: string) {
    this.apiKey = apiKey || process.env.ANTHROPIC_API_KEY || "";
    this.model = model || DEFAULT_MODEL;
  }

  async isAvailable(): Promise<boolean> {
    return !!this.apiKey;
  }

  async complete(request: AICompletionRequest): Promise<AICompletionResponse> {
    if (!this.apiKey) {
      throw new Error("Claude API key not configured");
    }

    const messages: ClaudeMessage[] = request.messages.map((m) => ({
      role: m.role === "system" ? "user" : m.role,
      content: m.content,
    }));

    const claudeRequest: ClaudeRequest = {
      model: this.model,
      max_tokens: request.maxTokens ?? 2048,
      messages,
      temperature: request.temperature ?? 0.7,
    };

    if (request.systemPrompt) {
      claudeRequest.system = request.systemPrompt;
    }

    const response = await fetchWithTimeout(CLAUDE_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": ANTHROPIC_VERSION,
      },
      body: JSON.stringify(claudeRequest),
      timeout: TIMEOUTS.AI_COMPLETION,
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Claude error: ${response.status} - ${error}`);
    }

    const data: ClaudeResponse = await response.json();
    const textContent = data.content.find((c) => c.type === "text");

    return {
      content: textContent?.text || "",
      provider: "claude",
      model: data.model,
      usage: {
        promptTokens: data.usage.input_tokens,
        completionTokens: data.usage.output_tokens,
        totalTokens: data.usage.input_tokens + data.usage.output_tokens,
      },
      finishReason: data.stop_reason,
    };
  }

  async *stream(request: AICompletionRequest): AsyncGenerator<AIStreamChunk> {
    if (!this.apiKey) {
      throw new Error("Claude API key not configured");
    }

    const messages: ClaudeMessage[] = request.messages.map((m) => ({
      role: m.role === "system" ? "user" : m.role,
      content: m.content,
    }));

    const claudeRequest: ClaudeRequest = {
      model: this.model,
      max_tokens: request.maxTokens ?? 2048,
      messages,
      stream: true,
      temperature: request.temperature ?? 0.7,
    };

    if (request.systemPrompt) {
      claudeRequest.system = request.systemPrompt;
    }

    const response = await fetchWithTimeout(CLAUDE_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": ANTHROPIC_VERSION,
      },
      body: JSON.stringify(claudeRequest),
      timeout: TIMEOUTS.AI_STREAMING,
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Claude error: ${response.status} - ${error}`);
    }

    if (!response.body) {
      throw new Error("No response body from Claude");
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
            const data = line.slice(6);
            if (data === "[DONE]") continue;

            try {
              const event: ClaudeStreamEvent = JSON.parse(data);

              if (event.type === "content_block_delta" && event.delta?.text) {
                yield {
                  content: event.delta.text,
                  done: false,
                  provider: "claude",
                  model: this.model,
                };
              } else if (event.type === "message_stop") {
                yield {
                  content: "",
                  done: true,
                  provider: "claude",
                  model: this.model,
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
