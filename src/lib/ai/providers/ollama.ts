// =============================================================================
// Ollama provider: a model running on this computer (https://ollama.com).
// Optional. When Ollama is not reachable the AI adviser says so and everything else keeps working.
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

const OLLAMA_BASE_URL = process.env.OLLAMA_URL || "http://host.docker.internal:11434";

interface OllamaMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

interface OllamaChatResponse {
  model: string;
  message: { role: string; content: string };
  done: boolean;
  prompt_eval_count?: number;
  eval_count?: number;
}

export class OllamaProvider implements AIProviderInterface {
  readonly name: AIProvider = "ollama";
  private baseUrl: string;
  private model: string | undefined;

  constructor(baseUrl?: string, model?: string) {
    this.baseUrl = baseUrl || OLLAMA_BASE_URL;
    this.model = model || process.env.OLLAMA_MODEL || undefined;
  }

  private async installedModels(): Promise<string[]> {
    const response = await fetchWithTimeout(`${this.baseUrl}/api/tags`, {
      method: "GET",
      timeout: TIMEOUTS.HEALTH_CHECK,
    });
    if (!response.ok) return [];
    const data = (await response.json()) as { models?: Array<{ name: string }> };
    return (data.models ?? []).map((m) => m.name);
  }

  /** The configured model, else the first one Ollama has installed. */
  private async resolveModel(): Promise<string> {
    if (this.model) return this.model;
    const models = await this.installedModels();
    if (models.length === 0) throw new AIProviderError("Ollama is running but has no model installed. Run: ollama pull <model>");
    return models[0];
  }

  async isAvailable(): Promise<boolean> {
    try {
      return (await this.installedModels()).length > 0;
    } catch {
      return false;
    }
  }

  private buildMessages(request: AICompletionRequest): OllamaMessage[] {
    const messages: OllamaMessage[] = [];
    if (request.systemPrompt) messages.push({ role: "system", content: request.systemPrompt });
    messages.push(...request.messages.map((m) => ({ role: m.role, content: m.content })));
    return messages;
  }

  async complete(request: AICompletionRequest): Promise<AICompletionResponse> {
    const model = await this.resolveModel();
    const response = await fetchWithTimeout(`${this.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: this.buildMessages(request),
        stream: false,
        options: { temperature: request.temperature ?? 0.4, num_predict: request.maxTokens ?? 2048 },
      }),
      timeout: TIMEOUTS.AI_COMPLETION,
    });
    if (!response.ok) throw await providerFailure("Ollama", response);
    const data: OllamaChatResponse = await response.json();
    return {
      content: data.message.content,
      provider: "ollama",
      model: data.model,
      usage: {
        promptTokens: data.prompt_eval_count || 0,
        completionTokens: data.eval_count || 0,
        totalTokens: (data.prompt_eval_count || 0) + (data.eval_count || 0),
      },
    };
  }

  async *stream(request: AICompletionRequest): AsyncGenerator<AIStreamChunk> {
    const model = await this.resolveModel();
    const response = await fetchWithTimeout(`${this.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: this.buildMessages(request),
        stream: true,
        options: { temperature: request.temperature ?? 0.4, num_predict: request.maxTokens ?? 2048 },
      }),
      timeout: TIMEOUTS.AI_STREAMING,
    });
    if (!response.ok) throw await providerFailure("Ollama", response);
    if (!response.body) throw new AIProviderError("Ollama sent an empty answer.");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const data: OllamaChatResponse = JSON.parse(line);
            yield { content: data.message.content, done: data.done, provider: "ollama", model: data.model };
          } catch {
            // skip a malformed line
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }
}
