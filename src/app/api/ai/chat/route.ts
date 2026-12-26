// =============================================================================
// AI Chat API - Non-streaming completion
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { chatRequestSchema } from "@/lib/validation/schemas";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { requireUser, withAuth } from "@/lib/authorize";
import { getAIOrchestrator, buildSystemPrompt, AIMessage } from "@/lib/ai";
import { aiChatRateLimit, withRateLimit } from "@/lib/rateLimit";

const AI_OFF_MESSAGE = "The AI adviser is off. Start Ollama on this computer or set an API key (see the README).";

// POST /api/ai/chat - Send message and get response (non-streaming)
export async function POST(request: NextRequest) {
  try {
    // Needs a signed-in user
    const [session, authError] = await withAuth(requireUser);
    if (authError) return authError;

    // Apply AI chat rate limiting (20 messages per minute per user)
    const rateLimitResponse = await withRateLimit(
      request,
      aiChatRateLimit,
      session.user.id,
    );
    if (rateLimitResponse) {
      return rateLimitResponse;
    }

    const body = await request.json().catch(() => null);
    const parseResult = chatRequestSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
    }

    const { conversationId, message, preferredProvider, includeContext } =
      parseResult.data;

    if (!(await getAIOrchestrator().getAvailableProvider())) {
      return NextResponse.json({ error: AI_OFF_MESSAGE, aiOff: true }, { status: 503 });
    }

    // Get or create conversation
    let conversation;
    if (conversationId) {
      conversation = await prisma.aIConversation.findFirst({
        where: { id: conversationId, userId: session.user.id },
        include: {
          messages: {
            orderBy: { createdAt: "desc" },
            take: 20, // Last 20 messages for context
          },
        },
      });

      // Reverse to chronological order after fetching the most recent 20
      if (conversation) {
        conversation.messages.reverse();
      }

      if (!conversation) {
        return NextResponse.json(
          { error: "Conversation not found" },
          { status: 404 },
        );
      }
    } else {
      conversation = await prisma.aIConversation.create({
        data: {
          userId: session.user.id,
          title: message.slice(0, 50),
          primaryProvider: preferredProvider || "ollama",
        },
        include: { messages: true },
      });
    }

    // Build messages array for AI
    const aiMessages: AIMessage[] = conversation.messages.map((m) => ({
      role: m.role.toLowerCase() as "user" | "assistant" | "system",
      content: m.content,
    }));

    // Add new user message
    aiMessages.push({ role: "user", content: message });

    // Build system prompt with financial context
    let financialContext;
    if (includeContext) {
      const [portfolioValue, goalCount] = await Promise.all([
        prisma.portfolioHolding
          .aggregate({
            where: { userId: session.user.id, currency: "EUR" },
            _sum: { currentValue: true },
          })
          .then((r) => r._sum.currentValue?.toNumber() || 0),
        prisma.financialGoal.count({
          where: { userId: session.user.id, status: "ACTIVE" },
        }),
      ]);

      financialContext = {
        portfolioValue,
        totalGoals: goalCount,
      };
    }

    const systemPrompt = buildSystemPrompt(financialContext);

    // Get AI response
    const orchestrator = getAIOrchestrator();
    const response = await orchestrator.complete(
      {
        messages: aiMessages,
        systemPrompt,
        temperature: 0.7,
        maxTokens: 2048,
      },
      preferredProvider,
    );

    // Save both messages to database
    await prisma.$transaction([
      prisma.aIMessage.create({
        data: {
          conversationId: conversation.id,
          role: "USER",
          content: message,
        },
      }),
      prisma.aIMessage.create({
        data: {
          conversationId: conversation.id,
          role: "ASSISTANT",
          content: response.content,
          provider: response.provider,
          model: response.model,
          promptTokens: response.usage?.promptTokens,
          completionTokens: response.usage?.completionTokens,
          totalTokens: response.usage?.totalTokens,
        },
      }),
      prisma.aIConversation.update({
        where: { id: conversation.id },
        data: { lastMessageAt: new Date() },
      }),
    ]);

    return NextResponse.json({
      conversationId: conversation.id,
      response: {
        content: response.content,
        provider: response.provider,
        model: response.model,
        fallbackUsed: response.fallbackUsed,
      },
    });
  } catch (error) {
    logger.error("Error in chat completion", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to get AI response" },
      { status: 500 },
    );
  }
}
