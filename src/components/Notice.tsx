"use client";

import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from "@mui/material";
import { useCallback, useState } from "react";
import { messageOf } from "@/lib/client-api";

/** One error message for a page, shown in the same inline Alert the forms use. */
export function useNotice() {
  const [message, setMessage] = useState<string | null>(null);
  const fail = useCallback((error: unknown, fallback: string) => setMessage(messageOf(error, fallback)), []);
  const clear = useCallback(() => setMessage(null), []);
  return { message, show: setMessage, fail, clear };
}

export function PageNotice({ message, onClose }: { message: string | null; onClose: () => void }) {
  if (!message) return null;
  return (
    <Alert severity="error" role="alert" onClose={onClose} sx={{ mb: 2 }}>
      {message}
    </Alert>
  );
}

/** The second step of a delete: nothing is removed until the person presses the red button here. */
export function ConfirmDelete({
  open,
  title,
  text,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  text: string;
  busy?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onClose={busy ? undefined : onCancel} maxWidth="xs" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{text}</DialogContentText>
        {error && (
          <Alert severity="error" role="alert" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button color="error" variant="contained" onClick={onConfirm} disabled={busy}>
          {busy ? "Deleting..." : "Delete"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
