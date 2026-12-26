// =============================================================================
// AI Provider Orchestrator
// =============================================================================
// Manages provider selection with automatic fallback:
// Ollama (primary) → Claude (secondary) → OpenAI (fallback)
// =============================================================================

import {
  AIProvider,
  AIProviderError,
  AIProviderInterface,
  AICompletionRequest,
  AICompletionResponse,
  AIStreamChunk,
} from "./types";
import { OllamaProvider } from "./providers/ollama";
import { ClaudeProvider } from "./providers/claude";
import { OpenAIProvider } from "./providers/openai";

const NO_PROVIDER = "No AI is available: start Ollama with a model installed, or set an API key (see the README).";

export interface OrchestratorConfig {
  preferredProvider?: AIProvider;
  enableFallback?: boolean;
  ollamaUrl?: string;
  ollamaModel?: string;
  claudeApiKey?: string;
  claudeModel?: string;
  openaiApiKey?: string;
  openaiModel?: string;
}

export class AIOrchestrator {
  private providers: Map<AIProvider, AIProviderInterface> = new Map();
  private priorityOrder: AIProvider[] = ["ollama", "claude", "openai"];
  private enableFallback: boolean;

  constructor(config: OrchestratorConfig = {}) {
    this.enableFallback = config.enableFallback ?? true;

    // Initialize providers
    this.providers.set(
      "ollama",
      new OllamaProvider(config.ollamaUrl, config.ollamaModel),
    );
    this.providers.set(
      "claude",
      new ClaudeProvider(config.claudeApiKey, config.claudeModel),
    );
    this.providers.set(
      "openai",
      new OpenAIProvider(config.openaiApiKey, config.openaiModel),
    );

    // Adjust priority if preferred provider specified
    if (config.preferredProvider) {
      this.priorityOrder = this.priorityOrder.filter(
        (p) => p !== config.preferredProvider,
      );
      this.priorityOrder.unshift(config.preferredProvider);
    }
  }

  /**
   * Get the first available provider
   */
  async getAvailableProvider(): Promise<AIProviderInterface | null> {
    for (const providerName of this.priorityOrder) {
      const provider = this.providers.get(providerName);
      if (provider && (await provider.isAvailable())) {
        return provider;
      }
    }
    return null;
  }

  /**
   * Check availability of all providers
   */
  async checkProviders(): Promise<Record<AIProvider, boolean>> {
    const results: Record<AIProvider, boolean> = {
      ollama: false,
      claude: false,
      openai: false,
    };

    await Promise.all(
      Array.from(this.providers.entries()).map(async ([name, provider]) => {
        results[name] = await provider.isAvailable();
      }),
    );

    return results;
  }

  /**
   * Complete a request with automatic fallback
   */
  async complete(
    request: AICompletionRequest,
    preferredProvider?: AIProvider,
  ): Promise<AICompletionResponse & { fallbackUsed?: boolean }> {
    const order = preferredProvider
      ? [
          preferredProvider,
          ...this.priorityOrder.filter((p) => p !== preferredProvider),
        ]
      : this.priorityOrder;

    let lastError: Error | null = null;

    for (const providerName of order) {
      const provider = this.providers.get(providerName);
      if (!provider) continue;

      const isAvailable = await provider.isAvailable();
      if (!isAvailable) continue;

      try {
        const response = await provider.complete(request);
        return {
          ...response,
          fallbackUsed: providerName !== order[0],
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        console.error(`Provider ${providerName} failed:`, lastError.message);

        if (!this.enableFallback) {
          throw lastError;
        }
      }
    }

    throw lastError || new AIProviderError(NO_PROVIDER);
  }

  /**
   * Stream a request with automatic fallback
   */
  async *stream(
    request: AICompletionRequest,
    preferredProvider?: AIProvider,
  ): AsyncGenerator<AIStreamChunk & { fallbackUsed?: boolean }> {
    const order = preferredProvider
      ? [
          preferredProvider,
          ...this.priorityOrder.filter((p) => p !== preferredProvider),
        ]
      : this.priorityOrder;

    let lastError: Error | null = null;
    let usedFallback = false;

    for (let i = 0; i < order.length; i++) {
      const providerName = order[i];
      const provider = this.providers.get(providerName);
      if (!provider) continue;

      const isAvailable = await provider.isAvailable();
      if (!isAvailable) continue;

      try {
        usedFallback = i > 0;
        for await (const chunk of provider.stream(request)) {
          yield { ...chunk, fallbackUsed: usedFallback };
        }
        return; // Successfully completed
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        console.error(
          `Provider ${providerName} stream failed:`,
          lastError.message,
        );

        if (!this.enableFallback) {
          throw lastError;
        }
      }
    }

    throw lastError || new AIProviderError(NO_PROVIDER);
  }

  /**
   * Get a specific provider
   */
  getProvider(name: AIProvider): AIProviderInterface | undefined {
    return this.providers.get(name);
  }

  /**
   * Get the current priority order
   */
  getPriorityOrder(): AIProvider[] {
    return [...this.priorityOrder];
  }
}

// Singleton instance for app-wide use
let orchestratorInstance: AIOrchestrator | null = null;

export function getAIOrchestrator(config?: OrchestratorConfig): AIOrchestrator {
  if (!orchestratorInstance) {
    orchestratorInstance = new AIOrchestrator(config);
  }
  return orchestratorInstance;
}

export function resetAIOrchestrator(): void {
  orchestratorInstance = null;
}
