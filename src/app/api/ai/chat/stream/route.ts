// =============================================================================
// AI Chat Stream API - Server-Sent Events streaming
// =============================================================================

import { NextRequest } from "next/server";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { requireUser, AuthError } from "@/lib/authorize";
import { chatRequestSchema } from "@/lib/validation/schemas";
import { getAIOrchestrator, buildSystemPrompt, AIMessage, AIProviderError } from "@/lib/ai";
import { aiChatRateLimit, withRateLimit } from "@/lib/rateLimit";

// POST /api/ai/chat/stream - Stream AI response
export async function POST(request: NextRequest) {
  try {
    // Needs a signed-in user
    let session;
    try {
      session = await requireUser();
    } catch (error) {
      const status = error instanceof AuthError ? error.statusCode : 401;
      const message =
        error instanceof AuthError ? error.message : "Unauthorized";
      return new Response(JSON.stringify({ error: message }), {
        status,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Apply AI chat rate limiting (20 messages per minute per user)
    const rateLimitResponse = await withRateLimit(
      request,
      aiChatRateLimit,
      session.user.id,
    );
    if (rateLimitResponse) {
      return rateLimitResponse;
    }

    const parsedBody = chatRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsedBody.success) {
      return new Response(JSON.stringify({ error: parsedBody.error.issues[0]?.message || "Invalid request" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    const { conversationId, message, preferredProvider, includeContext } = parsedBody.data;

    if (!(await getAIOrchestrator().getAvailableProvider())) {
      return new Response(
        JSON.stringify({
          error: "The AI adviser is off: no language model is reachable. Start Ollama on this computer (or set an API key, see the README). Everything else works without it.",
          aiOff: true,
        }),
        { status: 503, headers: { "Content-Type": "application/json" } },
      );
    }

    // Get or create conversation
    let conversation;
    if (conversationId) {
      conversation = await prisma.aIConversation.findFirst({
        where: { id: conversationId, userId: session.user.id },
        include: {
          messages: {
            orderBy: { createdAt: "asc" },
            take: 20,
          },
        },
      });

      if (!conversation) {
        return new Response(
          JSON.stringify({ error: "Conversation not found" }),
          {
            status: 404,
            headers: { "Content-Type": "application/json" },
          },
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

    // Build messages array
    const aiMessages: AIMessage[] = conversation.messages.map((m) => ({
      role: m.role.toLowerCase() as "user" | "assistant" | "system",
      content: m.content,
    }));
    aiMessages.push({ role: "user", content: message });

    // Build rich financial context
    let financialContext;
    if (includeContext) {
      const userId = session.user.id;
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const [
        portfolioByCurrency,
        holdings,
        goalCount,
        goals,
        germanPensions,
        ukPensions,
        recentTxCount,
        recentTxDetails,
        dividends,
        upcomingDividends,
        ibkrConn,
        advisorPrefs,
        baselineScenario,
      ] = await Promise.all([
        // Portfolio total
        prisma.portfolioHolding
          .groupBy({
            by: ["currency"],
            where: { userId },
            _sum: { currentValue: true },
          })
          .then((rows) =>
            Object.fromEntries(rows.map((r) => [r.currency, r._sum.currentValue?.toNumber() || 0])),
          ),
        // Top holdings
        prisma.portfolioHolding.findMany({
          where: { userId },
          orderBy: { currentValue: "desc" },
          take: 10,
          select: {
            symbol: true,
            currentValue: true,
            assetType: true,
            currency: true,
          },
        }),
        // Goals count
        prisma.financialGoal.count({
          where: { userId, status: "ACTIVE" },
        }),
        // Goal details
        prisma.financialGoal.findMany({
          where: { userId, status: "ACTIVE" },
          take: 5,
          select: {
            name: true,
            currentAmount: true,
            targetAmount: true,
            targetDate: true,
          },
        }),
        // German pensions
        prisma.germanPension
          .findMany({
            where: { userId },
            orderBy: { updatedAt: "desc" },
            select: { calculatedMonthlyPension: true },
          })
          .catch(() => []),
        // UK pensions
        prisma.uKPension
          .findMany({
            where: { userId },
            select: { annualEstimate: true },
          })
          .catch(() => []),
        // Recent transaction count
        prisma.transaction.count({
          where: { userId, transactionDate: { gte: thirtyDaysAgo } },
        }),
        // Recent transaction details
        prisma.transaction.findMany({
          where: { userId, transactionDate: { gte: thirtyDaysAgo } },
          orderBy: { transactionDate: "desc" },
          take: 5,
          select: {
            type: true,
            symbol: true,
            amount: true,
            currency: true,
            transactionDate: true,
          },
        }),
        // Dividends
        prisma.dividend
          .groupBy({
            by: ["currency"],
            where: { userId, payDate: { gte: thirtyDaysAgo, lte: new Date() } },
            _sum: { totalAmount: true },
          })
          .catch(() => []),
        // Dividends still to be paid: from today (dates are stored as UTC days)
        prisma.dividend
          .count({ where: { userId, payDate: { gte: new Date(new Date().toISOString().slice(0, 10)) } } })
          .catch(() => 0),
        // IBKR connection
        prisma.iBKRConnection
          .findUnique({
            where: { userId },
            select: { status: true, lastSync: true },
          })
          .catch(() => null),
        // Advisor settings (risk tolerance)
        prisma.advisorSettings
          .findUnique({
            where: { userId },
            select: { riskTolerance: true },
          })
          .catch(() => null),
        // Baseline scenario (retirement age)
        prisma.scenario
          .findFirst({
            where: { userId, isBaseline: true },
            select: { retirementAge: true },
          })
          .catch(() => null),
      ]);

      // Build asset allocation (EUR holdings only: amounts in other currencies are never added to them)
      const eurValue = portfolioByCurrency.EUR ?? 0;
      const otherCurrencies = Object.fromEntries(
        Object.entries(portfolioByCurrency).filter(([c, v]) => c !== "EUR" && v > 0),
      );
      const assetAllocation: Record<string, number> = {};
      const currencyExposure: Record<string, number> = {};
      if (eurValue > 0) {
        for (const h of holdings.filter((x) => (x.currency || "EUR") === "EUR")) {
          const val = Number(h.currentValue) || 0;
          const pct = (val / eurValue) * 100;
          const type = h.assetType || "OTHER";
          assetAllocation[type] = (assetAllocation[type] || 0) + pct;
        }
      }

      // Build top holdings (share of the EUR total, EUR holdings only)
      const topHoldings = holdings.filter((x) => (x.currency || "EUR") === "EUR").slice(0, 5).map((h) => ({
        symbol: h.symbol || "Unknown",
        value: Number(h.currentValue) || 0,
        allocation:
          eurValue > 0
            ? ((Number(h.currentValue) || 0) / eurValue) * 100
            : 0,
      }));

      // Pension summary. Every save of the calculator adds a record, so only the newest calculated one counts.
      const germanMonthly = Number(germanPensions.find((p) => p.calculatedMonthlyPension)?.calculatedMonthlyPension ?? 0);

      // Dividends of the last 30 days, one total per currency
      const dividendTotals = Object.fromEntries(dividends.map((d) => [d.currency, Number(d._sum?.totalAmount ?? 0)]));
      const ukMonthlyGBP = ukPensions.reduce(
        (s, p) => s + (Number(p.annualEstimate) || 0) / 12,
        0,
      );

      // Goal progress
      const goalProgress = goals.map((g) => ({
        name: g.name,
        progress:
          Number(g.targetAmount) > 0
            ? (Number(g.currentAmount) / Number(g.targetAmount)) * 100
            : 0,
        deadline: g.targetDate
          ? g.targetDate.toISOString().split("T")[0]
          : undefined,
      }));

      financialContext = {
        portfolioValue: eurValue,
        portfolioOtherCurrencies: otherCurrencies,
        topHoldings,
        assetAllocation,
        currencyExposure,
        totalGoals: goalCount,
        goalProgress,
        retirementAge: baselineScenario?.retirementAge || undefined,
        riskTolerance:
          (advisorPrefs?.riskTolerance?.toLowerCase() as
            | "low"
            | "medium"
            | "high") || undefined,
        pensionSummary: {
          germanMonthly: germanMonthly || undefined,
          ukMonthlyGBP: ukMonthlyGBP || undefined,
        },
        recentTransactions: recentTxCount || undefined,
        recentTransactionDetails: recentTxDetails.map((t) => ({
          type: t.type,
          symbol: t.symbol || undefined,
          amount: Number(t.amount) || 0,
          currency: t.currency,
          date: t.transactionDate.toISOString().split("T")[0],
        })),
        dividendIncomeMonthly: dividendTotals.EUR || undefined,
        dividendIncomeOtherCurrencies: Object.fromEntries(Object.entries(dividendTotals).filter(([c, v]) => c !== "EUR" && v !== 0)),
        upcomingDividends: upcomingDividends || undefined,
        ibkrConnected: ibkrConn?.status === "connected",
        ibkrLastSync: ibkrConn?.lastSync
          ? ibkrConn.lastSync.toISOString().split("T")[0]
          : undefined,
      };
    }

    const systemPrompt = buildSystemPrompt(financialContext);

    // Save user message immediately
    await prisma.aIMessage.create({
      data: {
        conversationId: conversation.id,
        role: "USER",
        content: message,
      },
    });

    // Create streaming response
    const encoder = new TextEncoder();
    const orchestrator = getAIOrchestrator();

    const stream = new ReadableStream({
      async start(controller) {
        let fullContent = "";
        let provider = "";
        let model = "";

        try {
          // Send conversation ID first
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ type: "start", conversationId: conversation.id })}\n\n`,
            ),
          );

          for await (const chunk of orchestrator.stream(
            {
              messages: aiMessages,
              systemPrompt,
              temperature: 0.7,
              maxTokens: 2048,
            },
            preferredProvider,
          )) {
            fullContent += chunk.content;
            provider = chunk.provider;
            model = chunk.model || "";

            if (chunk.content) {
              controller.enqueue(
                encoder.encode(
                  `data: ${JSON.stringify({
                    type: "chunk",
                    content: chunk.content,
                    provider: chunk.provider,
                    model: chunk.model,
                  })}\n\n`,
                ),
              );
            }

            if (chunk.done) {
              // Save assistant message
              await prisma.$transaction([
                prisma.aIMessage.create({
                  data: {
                    conversationId: conversation.id,
                    role: "ASSISTANT",
                    content: fullContent,
                    provider,
                    model,
                  },
                }),
                prisma.aIConversation.update({
                  where: { id: conversation.id },
                  data: { lastMessageAt: new Date() },
                }),
              ]);

              controller.enqueue(
                encoder.encode(
                  `data: ${JSON.stringify({
                    type: "done",
                    provider,
                    model,
                    fallbackUsed: chunk.fallbackUsed,
                  })}\n\n`,
                ),
              );
            }
          }
        } catch (error) {
          logger.error("Chat stream failed", {
            error: error instanceof Error ? error.message : String(error),
          });
          const errorMessage =
            error instanceof AIProviderError
              ? error.message
              : "The answer could not be finished. Please try again.";
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ type: "error", error: errorMessage })}\n\n`,
            ),
          );
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    logger.error("Error in chat stream", {
      error: error instanceof Error ? error.message : String(error),
    });
    return new Response(
      JSON.stringify({ error: "Failed to stream response" }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
}
