"use client";
// What a public reply's mark and its line share (#250): once Send again is pressed the mark says "Sending" at once, before the
// server answers, and takes the focus from the line, which goes.
import { createContext, useContext, useMemo, useRef, useTransition, type ReactNode, type RefObject } from "react";

type ReplyEmailState = {
  /** Send again was pressed, and the screen isn't redrawn yet. */
  sending: boolean;
  startSending: (send: () => Promise<void>) => void;
  mark: RefObject<HTMLButtonElement | null>;
};

const ReplyEmailContext = createContext<ReplyEmailState | null>(null);

/** Around one reply, with its DeliveryMark and its NotSentLine. */
export function ReplyEmail({ children }: { children: ReactNode }) {
  const [sending, startSending] = useTransition();
  const mark = useRef<HTMLButtonElement>(null);
  const state = useMemo(() => ({ sending, startSending, mark }), [sending]);
  return <ReplyEmailContext value={state}>{children}</ReplyEmailContext>;
}

/** Null for a mark by itself, as on /components. */
export const useReplyEmail = () => useContext(ReplyEmailContext);
