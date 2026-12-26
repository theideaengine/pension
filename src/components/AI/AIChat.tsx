"use client";

// =============================================================================
// AIChat Component - Main chat interface with streaming support
// =============================================================================

import { useState, useRef, useEffect, useCallback } from "react";
import {
  Box,
  Paper,
  TextField,
  IconButton,
  Typography,
  Avatar,
  CircularProgress,
  Chip,
  Tooltip,
} from "@mui/material";
import SendIcon from "@mui/icons-material/Send";
import SmartToyIcon from "@mui/icons-material/SmartToy";
import PersonIcon from "@mui/icons-material/Person";
import AutorenewIcon from "@mui/icons-material/Autorenew";
import { themeColors } from "@/lib/theme-constants";
import { NETWORK_MESSAGE } from "@/lib/client-api";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  provider?: string;
  model?: string;
  createdAt: Date;
}

interface AIChatProps {
  conversationId?: string;
  onConversationCreated?: (id: string) => void;
  initialMessages?: Message[];
  preferredProvider?: "ollama" | "claude" | "openai";
}

export function AIChat({
  conversationId: initialConversationId,
  onConversationCreated,
  initialMessages = [],
  preferredProvider,
}: AIChatProps) {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [currentProvider, setCurrentProvider] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | undefined>(
    initialConversationId,
  );
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamingContent, scrollToBottom]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: "user",
      content: input.trim(),
      createdAt: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);
    setStreamingContent("");
    setCurrentProvider(null);

    try {
      const response = await fetch("/api/ai/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          message: userMessage.content,
          preferredProvider,
        }),
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || "Failed to get response");
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No reader available");

      const decoder = new TextDecoder();
      let fullContent = "";
      let provider = "";
      let model = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk
          .split("\n")
          .filter((line) => line.startsWith("data: "));

        for (const line of lines) {
          let data;
          try {
            data = JSON.parse(line.slice(6));
          } catch {
            continue; // a half-sent line; the rest arrives in the next chunk
          }
          if (data.type === "start") {
            if (!conversationId && data.conversationId) {
              setConversationId(data.conversationId);
              onConversationCreated?.(data.conversationId);
            }
          } else if (data.type === "chunk") {
            fullContent += data.content;
            setStreamingContent(fullContent);
            provider = data.provider;
            model = data.model;
            setCurrentProvider(data.provider);
          } else if (data.type === "done") {
            const assistantMessage: Message = {
              id: `assistant-${Date.now()}`,
              role: "assistant",
              content: fullContent,
              provider,
              model,
              createdAt: new Date(),
            };
            setMessages((prev) => [...prev, assistantMessage]);
            setStreamingContent("");
          } else if (data.type === "error") {
            throw new Error(data.error);
          }
        }
      }
    } catch (error) {
      const errorMessage: Message = {
        id: `error-${Date.now()}`,
        role: "assistant",
        content:
          error instanceof TypeError
            ? NETWORK_MESSAGE
            : error instanceof Error && error.message
              ? error.message
              : "Sorry, I encountered an error. Please try again.",
        createdAt: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      setStreamingContent("");
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        maxHeight: "100%",
        bgcolor: themeColors.background,
      }}
    >
      {/* Messages Area */}
      <Box
        sx={{
          flex: 1,
          overflow: "auto",
          p: 2,
          display: "flex",
          flexDirection: "column",
          gap: 2,
        }}
      >
        {messages.length === 0 && !streamingContent && (
          <Box
            sx={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              color: themeColors.textSecondary,
            }}
          >
            <SmartToyIcon
              sx={{ fontSize: 64, mb: 2, color: themeColors.primary }}
            />
            <Typography
              variant="h5"
              sx={{ mb: 1, color: themeColors.textPrimary }}
            >
              AI adviser
            </Typography>
            <Typography variant="body2">
              Ask me about your portfolio, retirement planning, or financial
              goals.
            </Typography>
          </Box>
        )}

        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} />
        ))}

        {streamingContent && (
          <MessageBubble
            message={{
              id: "streaming",
              role: "assistant",
              content: streamingContent,
              provider: currentProvider || undefined,
              createdAt: new Date(),
            }}
            isStreaming
          />
        )}

        <div ref={messagesEndRef} />
      </Box>

      {/* Provider Indicator */}
      {currentProvider && isLoading && (
        <Box sx={{ px: 2, pb: 1 }}>
          <Chip
            size="small"
            icon={
              <AutorenewIcon sx={{ animation: "spin 1s linear infinite" }} />
            }
            label={`Using ${currentProvider}`}
            sx={{
              bgcolor: themeColors.surface,
              color: themeColors.textSecondary,
              "& .MuiChip-icon": { color: themeColors.primary },
            }}
          />
        </Box>
      )}

      {/* Input Area */}
      <Paper
        component="form"
        onSubmit={handleSubmit}
        sx={{
          p: 2,
          display: "flex",
          gap: 1,
          alignItems: "flex-end",
          bgcolor: themeColors.surfaceRaised,
          borderTop: `1px solid ${themeColors.surface}`,
          borderRadius: 0,
        }}
      >
        <TextField
          fullWidth
          multiline
          maxRows={4}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          inputRef={inputRef}
          placeholder="Ask about your finances..."
          disabled={isLoading}
          sx={{
            "& .MuiOutlinedInput-root": {
              bgcolor: themeColors.background,
              color: themeColors.textPrimary,
              "& fieldset": { borderColor: themeColors.surface },
              "&:hover fieldset": { borderColor: themeColors.primary },
              "&.Mui-focused fieldset": { borderColor: themeColors.primary },
            },
            "& .MuiInputBase-input::placeholder": {
              color: themeColors.textSecondary,
              opacity: 1,
            },
          }}
        />
        <Tooltip title="Send message">
          <span>
            <IconButton
              type="submit"
              disabled={!input.trim() || isLoading}
              sx={{
                bgcolor: themeColors.primary,
                color: themeColors.background,
                "&:hover": { bgcolor: themeColors.primarySoft },
                "&.Mui-disabled": { bgcolor: themeColors.surface },
              }}
            >
              {isLoading ? (
                <CircularProgress
                  size={24}
                  sx={{ color: themeColors.background }}
                />
              ) : (
                <SendIcon />
              )}
            </IconButton>
          </span>
        </Tooltip>
      </Paper>
    </Box>
  );
}

// Message Bubble Component
interface MessageBubbleProps {
  message: Message;
  isStreaming?: boolean;
}

function MessageBubble({ message, isStreaming }: MessageBubbleProps) {
  const isUser = message.role === "user";

  return (
    <Box
      sx={{
        display: "flex",
        gap: 1.5,
        alignItems: "flex-start",
        flexDirection: isUser ? "row-reverse" : "row",
      }}
    >
      <Avatar
        sx={{
          bgcolor: isUser ? themeColors.primary : themeColors.surface,
          color: isUser ? themeColors.background : themeColors.primary,
          width: 36,
          height: 36,
        }}
      >
        {isUser ? <PersonIcon /> : <SmartToyIcon />}
      </Avatar>

      <Box sx={{ maxWidth: "75%" }}>
        <Paper
          sx={{
            p: 2,
            bgcolor: isUser ? themeColors.primary : themeColors.surface,
            color: isUser ? themeColors.background : themeColors.textPrimary,
            borderRadius: 2,
            borderTopLeftRadius: isUser ? 16 : 4,
            borderTopRightRadius: isUser ? 4 : 16,
          }}
        >
          <Typography
            variant="body1"
            sx={{
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {message.content}
            {isStreaming && (
              <Box
                component="span"
                sx={{
                  display: "inline-block",
                  width: 8,
                  height: 16,
                  bgcolor: themeColors.primary,
                  ml: 0.5,
                  animation: "blink 1s infinite",
                  "@keyframes blink": {
                    "0%, 50%": { opacity: 1 },
                    "51%, 100%": { opacity: 0 },
                  },
                }}
              />
            )}
          </Typography>
        </Paper>

        {!isUser && message.provider && (
          <Typography
            variant="caption"
            sx={{
              display: "block",
              mt: 0.5,
              ml: 1,
              color: themeColors.textSecondary,
            }}
          >
            {message.provider}
            {message.model && `, ${message.model}`}
          </Typography>
        )}
      </Box>
    </Box>
  );
}

export default AIChat;
