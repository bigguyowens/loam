'use client';

import { useState } from "react";
import { useRouter } from "next/navigation";
import { sendQuoteAction } from "@/app/actions/quotes";

export function SendQuoteButton({ quoteId }: { quoteId: number }) {
  const router = useRouter();
  const [sending, setSending] = useState(false);

  async function handleSend() {
    setSending(true);
    await sendQuoteAction(quoteId);
    router.refresh();
    setSending(false);
  }

  return (
    <button
      onClick={handleSend}
      disabled={sending}
      style={{ padding: "8px 18px", borderRadius: "var(--radius)", background: sending ? "var(--ink-faint)" : "var(--color-accent)", color: "var(--paper)", border: "none", fontWeight: 700, fontSize: 13, cursor: sending ? "not-allowed" : "pointer" }}
    >
      {sending ? "Sending…" : "💌 Send to Customer"}
    </button>
  );
}
