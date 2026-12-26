"use client";

// =============================================================================
// AI Advisor Page - Main chat interface with conversation history
// =============================================================================

import { useState, useEffect, useCallback } from "react";
import {
  Box,
  useMediaQuery,
  useTheme,
  IconButton,
  Drawer,
} from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import { AIChat, ConversationHistory } from "@/components/AI";
import { themeColors } from "@/lib/theme-constants";
import AppLayout from "@/components/AppLayout";
import { PageNotice, useNotice } from "@/components/Notice";
import { requestJson } from "@/lib/client-api";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  provider?: string;
  model?: string;
  createdAt: Date;
}

export default function AIAdvisorPage() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("lg"));
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedConversation, setSelectedConversation] = useState<
    string | undefined
  >();
  const [conversationMessages, setConversationMessages] = useState<Message[]>(
    [],
  );
  const notice = useNotice();
  const [aiOff, setAiOff] = useState(false);
  const [key, setKey] = useState(0); // Force remount chat on conversation change

  const loadConversation = useCallback(async (id: string) => {
    try {
      const data = await requestJson<{
        messages: Array<{ id: string; role: string; content: string; provider?: string; model?: string; createdAt: string }>;
      }>(`/api/ai/conversations/${id}`, undefined, "Could not open the conversation");
      setConversationMessages(
        data.messages.map((m) => ({
          id: m.id,
          role: m.role.toLowerCase() as "user" | "assistant",
          content: m.content,
          provider: m.provider,
          model: m.model,
          createdAt: new Date(m.createdAt),
        })),
      );
    } catch (error) {
      setConversationMessages([]);
      notice.fail(error, "Could not open the conversation. Try again.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    requestJson<{ data?: { aiOllama?: boolean; aiClaude?: boolean; aiOpenAI?: boolean } }>("/api/features", undefined, "Could not check the AI adviser")
      .then((j) => setAiOff(!(j.data?.aiOllama || j.data?.aiClaude || j.data?.aiOpenAI)))
      .catch((error) => notice.fail(error, "Could not check whether the AI adviser is switched on."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load conversation messages when selected
  useEffect(() => {
    if (selectedConversation) {
      loadConversation(selectedConversation);
    } else {
      setConversationMessages([]);
    }
  }, [selectedConversation, loadConversation]);

  const handleSelectConversation = (id: string) => {
    setSelectedConversation(id);
    setKey((prev) => prev + 1);
    if (isMobile) {
      setSidebarOpen(false);
    }
  };

  const handleNewConversation = () => {
    setSelectedConversation(undefined);
    setConversationMessages([]);
    setKey((prev) => prev + 1);
    if (isMobile) {
      setSidebarOpen(false);
    }
  };

  const handleConversationCreated = (id: string) => {
    setSelectedConversation(id);
  };

  const sidebarContent = (
    <ConversationHistory
      selectedId={selectedConversation}
      onSelect={handleSelectConversation}
      onNewConversation={handleNewConversation}
    />
  );

  return (
    <AppLayout>
      <PageNotice message={notice.message} onClose={notice.clear} />
      {aiOff && (
        <p role="status" className="note note-warning" data-testid="ai-off" style={{ marginBottom: 16 }}>
          The AI adviser is off. Start Ollama on this computer or set an API key (see the README). Everything else works without it.
        </p>
      )}
      <Box
        sx={{
          display: "flex",
          height: "calc(100vh - 12rem)",
          minHeight: 480,
          position: "relative",
          bgcolor: themeColors.background,
          overflow: "hidden",
        }}
      >
        {/* Mobile Sidebar Toggle */}
        {isMobile && (
          <IconButton
            aria-label="Conversations"
            onClick={() => setSidebarOpen(true)}
            sx={{
              position: "absolute",
              left: 8,
              top: 8,
              zIndex: 2,
              bgcolor: themeColors.surface,
              color: themeColors.primary,
              "&:hover": { bgcolor: themeColors.surfaceRaised },
            }}
          >
            <MenuIcon />
          </IconButton>
        )}

        {/* Sidebar - Desktop */}
        {!isMobile && (
          <Box
            sx={{
              width: 320,
              flexShrink: 0,
              height: "100%",
            }}
          >
            {sidebarContent}
          </Box>
        )}

        {/* Sidebar - Mobile Drawer */}
        {isMobile && (
          <Drawer
            open={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
            slotProps={{
              paper: {
                sx: {
                  width: 320,
                  bgcolor: themeColors.surfaceRaised,
                },
              }
            }}
          >
            {sidebarContent}
          </Drawer>
        )}

        {/* Main Chat Area */}
        <Box
          sx={{
            flex: 1,
            height: "100%",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <AIChat
            key={key}
            conversationId={selectedConversation}
            onConversationCreated={handleConversationCreated}
            initialMessages={conversationMessages}
          />
        </Box>
      </Box>
    </AppLayout>
  );
}
