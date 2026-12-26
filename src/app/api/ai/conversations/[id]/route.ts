// =============================================================================
// AI Conversation API - Single Conversation Operations
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { requireUser, withAuth } from "@/lib/authorize";
import { readModelBody } from "@/lib/validation/model-body";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET /api/ai/conversations/[id] - Get conversation with messages
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    // Needs a signed-in user
    const [session, authError] = await withAuth(requireUser);
    if (authError) return authError;

    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const messageLimit = parseInt(searchParams.get("messageLimit") || "50");

    const conversation = await prisma.aIConversation.findFirst({
      where: {
        id,
        userId: session.user.id,
      },
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
          take: messageLimit,
        },
        _count: {
          select: { messages: true },
        },
      },
    });

    if (!conversation) {
      return NextResponse.json(
        { error: "Conversation not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      id: conversation.id,
      title: conversation.title,
      summary: conversation.summary,
      primaryProvider: conversation.primaryProvider,
      context: conversation.context,
      isArchived: conversation.isArchived,
      isPinned: conversation.isPinned,
      messageCount: conversation._count.messages,
      messages: conversation.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        provider: m.provider,
        model: m.model,
        createdAt: m.createdAt,
      })),
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
      lastMessageAt: conversation.lastMessageAt,
    });
  } catch (error) {
    logger.error("Error fetching conversation", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch conversation" },
      { status: 500 },
    );
  }
}

// PATCH /api/ai/conversations/[id] - Update conversation
export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    // Needs a signed-in user
    const [session, authError] = await withAuth(requireUser);
    if (authError) return authError;

    const { id } = await params;
    const body = await readModelBody(request, "AIConversation", ["title","summary","isArchived","isPinned","primaryProvider"], {"partial":true});
    if (body instanceof NextResponse) return body;
    const { title, summary, isArchived, isPinned, primaryProvider } = body;

    // Verify ownership
    const existing = await prisma.aIConversation.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Conversation not found" },
        { status: 404 },
      );
    }

    const conversation = await prisma.aIConversation.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(summary !== undefined && { summary }),
        ...(isArchived !== undefined && { isArchived }),
        ...(isPinned !== undefined && { isPinned }),
        ...(primaryProvider !== undefined && { primaryProvider }),
      },
    });

    return NextResponse.json({
      id: conversation.id,
      title: conversation.title,
      summary: conversation.summary,
      isArchived: conversation.isArchived,
      isPinned: conversation.isPinned,
      primaryProvider: conversation.primaryProvider,
      updatedAt: conversation.updatedAt,
    });
  } catch (error) {
    logger.error("Error updating conversation", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to update conversation" },
      { status: 500 },
    );
  }
}

// DELETE /api/ai/conversations/[id] - Delete conversation
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    // Needs a signed-in user
    const [session, authError] = await withAuth(requireUser);
    if (authError) return authError;

    const { id } = await params;

    // Verify ownership
    const existing = await prisma.aIConversation.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Conversation not found" },
        { status: 404 },
      );
    }

    await prisma.aIConversation.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Error deleting conversation", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to delete conversation" },
      { status: 500 },
    );
  }
}
