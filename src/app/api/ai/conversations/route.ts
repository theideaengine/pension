// =============================================================================
// AI Conversations API - List & Create
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { requireUser, withAuth } from "@/lib/authorize";

// GET /api/ai/conversations - List conversations
export async function GET(request: NextRequest) {
  try {
    // Needs a signed-in user
    const [session, authError] = await withAuth(requireUser);
    if (authError) return authError;

    const { searchParams } = new URL(request.url);
    const limit = Math.min(
      parseInt(searchParams.get("limit") || "20") || 20,
      100,
    );
    const offset = Math.max(
      parseInt(searchParams.get("offset") || "0") || 0,
      0,
    );
    const includeArchived = searchParams.get("archived") === "true";

    const where = {
      userId: session.user.id,
      ...(includeArchived ? {} : { isArchived: false }),
    };

    const [conversations, total] = await Promise.all([
      prisma.aIConversation.findMany({
        where,
        orderBy: [
          { isPinned: "desc" },
          { lastMessageAt: "desc" },
          { createdAt: "desc" },
        ],
        include: {
          messages: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
          _count: {
            select: { messages: true },
          },
        },
        take: limit,
        skip: offset,
      }),
      prisma.aIConversation.count({ where }),
    ]);

    return NextResponse.json({
      conversations: conversations.map((c) => ({
        id: c.id,
        title: c.title,
        summary: c.summary,
        primaryProvider: c.primaryProvider,
        isArchived: c.isArchived,
        isPinned: c.isPinned,
        messageCount: c._count.messages,
        lastMessage: c.messages[0]?.content?.slice(0, 100) || null,
        lastMessageAt: c.lastMessageAt,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      })),
      total,
      limit,
      offset,
    });
  } catch (error) {
    logger.error("Error fetching conversations", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch conversations" },
      { status: 500 },
    );
  }
}

// POST /api/ai/conversations - Create conversation
