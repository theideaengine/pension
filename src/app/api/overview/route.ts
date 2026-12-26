import { NextResponse } from "next/server";
import { requireUser, withAuth } from "@/lib/authorize";
import { getOverview } from "@/lib/overview";

export const dynamic = "force-dynamic";

export async function GET() {
  const [session, err] = await withAuth(requireUser);
  if (err) return err;
  return NextResponse.json({ success: true, data: await getOverview(session.userId) });
}
