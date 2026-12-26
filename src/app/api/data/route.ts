// "Export my data" and "delete my data" for the signed-in user.

import { NextRequest } from "next/server";
import { z } from "zod";
import { NextResponse } from "next/server";
import { deleteSession } from "@/lib/auth";
import { requireUser, withAuth } from "@/lib/authorize";
import { prisma } from "@/lib/prisma";
import { apiError, apiSuccess } from "@/lib/api-response";
import { exportUserData } from "@/lib/user-data";

/** GET: everything this user has stored, as one JSON file. */
export async function GET() {
  const [session, err] = await withAuth(requireUser);
  if (err) return err;
  const data = await exportUserData(session.userId);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": 'attachment; filename="pension-planner-export.json"',
      "Cache-Control": "no-store",
    },
  });
}

/** DELETE: removes the user and every record that belongs to them. Needs the e-mail typed again. */
export async function DELETE(request: NextRequest) {
  const [session, err] = await withAuth(requireUser);
  if (err) return err;
  try {
    const { confirmEmail } = z.object({ confirmEmail: z.string().email() }).parse(await request.json());
    if (confirmEmail.trim().toLowerCase() !== session.user.email.toLowerCase()) {
      return apiError("The e-mail does not match", 400);
    }
    await prisma.user.delete({ where: { id: session.userId } });
    await deleteSession();
    return apiSuccess({ deleted: true });
  } catch (e) {
    if (e instanceof z.ZodError) return apiError("Type your e-mail address to confirm", 400);
    throw e;
  }
}
