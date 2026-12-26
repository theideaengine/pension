// Which optional features are switched on. Anyone signed in may ask; nothing secret is returned.

import { NextResponse } from "next/server";
import { requireUser, withAuth } from "@/lib/authorize";
import { prisma } from "@/lib/prisma";
import { OllamaProvider } from "@/lib/ai/providers/ollama";
import { marketDataEnabled } from "@/lib/market-data";

export const dynamic = "force-dynamic";

export async function GET() {
  const [session, err] = await withAuth(requireUser);
  if (err) return err;
  const [ollama, trading212] = await Promise.all([
    new OllamaProvider().isAvailable(),
    prisma.trading212Config.findUnique({ where: { userId: session.userId }, select: { id: true } }),
  ]);
  return NextResponse.json({
    success: true,
    data: {
      aiOllama: ollama,
      aiClaude: Boolean(process.env.ANTHROPIC_API_KEY),
      aiOpenAI: Boolean(process.env.OPENAI_API_KEY),
      priceUpdates: marketDataEnabled(),
      ibkrConfigured: Boolean(process.env.IBKR_GATEWAY_URL),
      trading212Connected: Boolean(trading212),
      isDemo: session.user.role === "DEMO",
    },
  });
}
