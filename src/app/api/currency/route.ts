// The display currency of the signed-in user. GET reads it, PUT changes it. Nothing is converted.

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, withAuth } from "@/lib/authorize";
import { DISPLAY_CURRENCIES, isDisplayCurrency } from "@/lib/display-currency";
import { getDisplayCurrency, setDisplayCurrency } from "@/lib/display-currency-store";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ currency: z.string().refine(isDisplayCurrency, "Choose one of the listed currencies") }).strict();

export async function GET() {
  const [session, err] = await withAuth(requireUser);
  if (err) return err;
  try {
    return NextResponse.json({ success: true, data: { currency: await getDisplayCurrency(session.userId), available: DISPLAY_CURRENCIES } });
  } catch (error) {
    logger.error("Currency read error", { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: "Failed to read the currency" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const [session, err] = await withAuth(requireUser);
  if (err) return err;
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "The request body is not valid JSON" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  try {
    const currency = await setDisplayCurrency(session.userId, parsed.data.currency);
    return NextResponse.json({ success: true, data: { currency } });
  } catch (error) {
    logger.error("Currency save error", { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: "Failed to save the currency" }, { status: 500 });
  }
}
