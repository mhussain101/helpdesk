"use client";
// Settings' own rule (#140): "Changes saved" is gone when you leave the page and come back.
import { useLayoutEffect, useState } from "react";

/** Whether this answer came while the page has been open, and not before it was left: Next keeps a page you leave, hidden, with its state as it was. */
export function useThisVisit(answer: object): boolean {
  const [left, setLeft] = useState<object | null>(null);
  useLayoutEffect(() => () => setLeft(answer), [answer]);
  return answer !== left;
}
