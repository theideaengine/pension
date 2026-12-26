// Health check for Docker. Anonymous callers only learn "ok" or "degraded".

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { OllamaProvider } from "@/lib/ai/providers/ollama";

export const dynamic = "force-dynamic";

export async function GET() {
  let database = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    database = true;
  } catch {
    database = false;
  }

  const body: Record<string, unknown> = { status: database ? "ok" : "degraded" };

  let signedIn = false;
  try {
    signedIn = !!(await getSession());
  } catch {
    signedIn = false;
  }
  if (signedIn) {
    body.database = database ? "up" : "down";
    body.ai = (await new OllamaProvider().isAvailable()) ? "ollama reachable" : "off (Ollama not reachable)";
  }
  return NextResponse.json(body, { status: database ? 200 : 503 });
}
