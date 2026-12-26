"use client";

// =============================================================================
// ConversationHistory Component - List of past conversations
// =============================================================================

import { useState, useEffect } from "react";
import {
  Box,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  ListItemIcon,
  IconButton,
  Typography,
  Tooltip,
  CircularProgress,
  Menu,
  MenuItem,
  Divider,
} from "@mui/material";
import ChatIcon from "@mui/icons-material/Chat";
import AddIcon from "@mui/icons-material/Add";
import PushPinIcon from "@mui/icons-material/PushPin";
import ArchiveIcon from "@mui/icons-material/Archive";
import DeleteIcon from "@mui/icons-material/Delete";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import { themeColors } from "@/lib/theme-constants";
import { PageNotice, useNotice } from "@/components/Notice";
import { jsonInit, requestJson } from "@/lib/client-api";
import { formatDistanceToNow } from "date-fns";

interface Conversation {
  id: string;
  title: string;
  summary?: string;
  messageCount: number;
  lastMessage?: string;
  lastMessageAt?: string;
  isPinned: boolean;
  isArchived: boolean;
  createdAt: string;
}

interface ConversationHistoryProps {
  selectedId?: string;
  onSelect: (id: string) => void;
  onNewConversation: () => void;
}

export function ConversationHistory({
  selectedId,
  onSelect,
  onNewConversation,
}: ConversationHistoryProps) {
  const notice = useNotice();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
  const [menuConversation, setMenuConversation] = useState<Conversation | null>(
    null,
  );

  const fetchConversations = async () => {
    try {
      const data = await requestJson<{ conversations: Conversation[] }>("/api/ai/conversations?limit=50", undefined, "Could not load your conversations");
      setConversations(data.conversations);
    } catch (error) {
      notice.fail(error, "Could not load your conversations. Reload the page to try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConversations();
  }, []);

  const handleMenuOpen = (
    event: React.MouseEvent<HTMLElement>,
    conversation: Conversation,
  ) => {
    event.stopPropagation();
    setMenuAnchor(event.currentTarget);
    setMenuConversation(conversation);
  };

  const handleMenuClose = () => {
    setMenuAnchor(null);
    setMenuConversation(null);
  };

  const handlePin = async () => {
    if (!menuConversation) return;

    try {
      await requestJson(`/api/ai/conversations/${menuConversation.id}`, jsonInit("PATCH", { isPinned: !menuConversation.isPinned }), "The conversation was not pinned");
      fetchConversations();
    } catch (error) {
      notice.fail(error, "The conversation was not pinned. Try again.");
    }
    handleMenuClose();
  };

  const handleArchive = async () => {
    if (!menuConversation) return;

    try {
      await requestJson(`/api/ai/conversations/${menuConversation.id}`, jsonInit("PATCH", { isArchived: true }), "The conversation was not archived");
      fetchConversations();
    } catch (error) {
      notice.fail(error, "The conversation was not archived. Try again.");
    }
    handleMenuClose();
  };

  const handleDelete = async () => {
    if (!menuConversation) return;

    try {
      await requestJson(`/api/ai/conversations/${menuConversation.id}`, jsonInit("DELETE"), "The conversation was not deleted");
      fetchConversations();
      if (selectedId === menuConversation.id) {
        onNewConversation();
      }
    } catch (error) {
      notice.fail(error, "The conversation was not deleted. Try again.");
    }
    handleMenuClose();
  };

  const pinnedConversations = conversations.filter((c) => c.isPinned);
  const recentConversations = conversations.filter((c) => !c.isPinned);

  return (
    <Box
      sx={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        bgcolor: themeColors.surfaceRaised,
        borderRight: `1px solid ${themeColors.surface}`,
      }}
    >
      <PageNotice message={notice.message} onClose={notice.clear} />
      {/* Header */}
      <Box
        sx={{
          p: 2,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: `1px solid ${themeColors.surface}`,
        }}
      >
        <Typography variant="h6" sx={{ color: themeColors.textPrimary }}>
          Conversations
        </Typography>
        <Tooltip title="New conversation">
          <IconButton
            onClick={onNewConversation}
            sx={{
              bgcolor: themeColors.primary,
              color: themeColors.background,
              "&:hover": { bgcolor: themeColors.primarySoft },
            }}
          >
            <AddIcon />
          </IconButton>
        </Tooltip>
      </Box>

      {/* Conversations List */}
      <Box sx={{ flex: 1, overflow: "auto" }}>
        {loading ? (
          <Box
            sx={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              height: 200,
            }}
          >
            <CircularProgress sx={{ color: themeColors.primary }} />
          </Box>
        ) : (
          <List disablePadding>
            {pinnedConversations.length > 0 && (
              <>
                <Typography
                  variant="caption"
                  sx={{
                    display: "block",
                    px: 2,
                    py: 1,
                    color: themeColors.textSecondary,
                  }}
                >
                  Pinned
                </Typography>
                {pinnedConversations.map((conv) => (
                  <ConversationItem
                    key={conv.id}
                    conversation={conv}
                    isSelected={selectedId === conv.id}
                    onSelect={() => onSelect(conv.id)}
                    onMenuOpen={(e) => handleMenuOpen(e, conv)}
                  />
                ))}
                <Divider sx={{ bgcolor: themeColors.surface }} />
              </>
            )}

            {recentConversations.length > 0 && (
              <>
                <Typography
                  variant="caption"
                  sx={{
                    display: "block",
                    px: 2,
                    py: 1,
                    color: themeColors.textSecondary,
                  }}
                >
                  Recent
                </Typography>
                {recentConversations.map((conv) => (
                  <ConversationItem
                    key={conv.id}
                    conversation={conv}
                    isSelected={selectedId === conv.id}
                    onSelect={() => onSelect(conv.id)}
                    onMenuOpen={(e) => handleMenuOpen(e, conv)}
                  />
                ))}
              </>
            )}

            {conversations.length === 0 && (
              <Box sx={{ p: 3, textAlign: "center" }}>
                <ChatIcon
                  sx={{ fontSize: 48, color: themeColors.textSecondary, mb: 1 }}
                />
                <Typography
                  variant="body2"
                  sx={{ color: themeColors.textSecondary }}
                >
                  No conversations yet.
                  <br />
                  Start a new chat to ask a question.
                </Typography>
              </Box>
            )}
          </List>
        )}
      </Box>

      {/* Context Menu */}
      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={handleMenuClose}
        slotProps={{
          paper: {
            sx: {
              bgcolor: themeColors.surface,
              color: themeColors.textPrimary,
            },
          },
        }}
      >
        <MenuItem onClick={handlePin}>
          <ListItemIcon>
            <PushPinIcon
              sx={{
                color: menuConversation?.isPinned
                  ? themeColors.primary
                  : themeColors.textSecondary,
              }}
            />
          </ListItemIcon>
          {menuConversation?.isPinned ? "Unpin" : "Pin"}
        </MenuItem>
        <MenuItem onClick={handleArchive}>
          <ListItemIcon>
            <ArchiveIcon sx={{ color: themeColors.textSecondary }} />
          </ListItemIcon>
          Archive
        </MenuItem>
        <Divider sx={{ bgcolor: themeColors.surfaceRaised }} />
        <MenuItem onClick={handleDelete} sx={{ color: themeColors.error }}>
          <ListItemIcon>
            <DeleteIcon sx={{ color: themeColors.error }} />
          </ListItemIcon>
          Delete
        </MenuItem>
      </Menu>
    </Box>
  );
}

// Conversation Item Component
interface ConversationItemProps {
  conversation: Conversation;
  isSelected: boolean;
  onSelect: () => void;
  onMenuOpen: (e: React.MouseEvent<HTMLElement>) => void;
}

function ConversationItem({
  conversation,
  isSelected,
  onSelect,
  onMenuOpen,
}: ConversationItemProps) {
  const timeAgo = conversation.lastMessageAt
    ? formatDistanceToNow(new Date(conversation.lastMessageAt), {
        addSuffix: true,
      })
    : formatDistanceToNow(new Date(conversation.createdAt), {
        addSuffix: true,
      });

  return (
    <ListItem
      disablePadding
      secondaryAction={
        <IconButton
          edge="end"
          onClick={onMenuOpen}
          sx={{ color: themeColors.textSecondary }}
        >
          <MoreVertIcon />
        </IconButton>
      }
    >
      <ListItemButton
        selected={isSelected}
        onClick={onSelect}
        sx={{
          "&.Mui-selected": {
            bgcolor: themeColors.surface,
            "&:hover": { bgcolor: themeColors.surface },
          },
          "&:hover": { bgcolor: `${themeColors.surface}80` },
        }}
      >
        <ListItemIcon sx={{ minWidth: 40 }}>
          {conversation.isPinned ? (
            <PushPinIcon sx={{ color: themeColors.primary, fontSize: 20 }} />
          ) : (
            <ChatIcon sx={{ color: themeColors.textSecondary, fontSize: 20 }} />
          )}
        </ListItemIcon>
        <ListItemText
          primary={conversation.title || "New Conversation"}
          secondary={
            <Typography
              variant="caption"
              component="span"
              sx={{ color: themeColors.textSecondary }}
            >
              {conversation.messageCount} messages, {timeAgo}
            </Typography>
          }
          slotProps={{
            primary: {
              noWrap: true,
              sx: { color: themeColors.textPrimary },
            }
          }}
        />
      </ListItemButton>
    </ListItem>
  );
}

export default ConversationHistory;
