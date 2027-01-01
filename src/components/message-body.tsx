import { messageParts } from "@/features/tickets/message-text";
import { linkClass } from "./ui";

/**
 * Plain text with its line breaks; web addresses are links that open in a new tab and tell that page nothing.
 * size: 15 px inside the app, 16 px on a customer's page (#518).
 */
export function MessageBody({ text, size = "app" }: { text: string; size?: "app" | "page" }) {
  return (
    <p className={`${size === "app" ? "text-[15px]" : "text-base"} whitespace-pre-wrap text-ink [overflow-wrap:anywhere]`}>
      {messageParts(text).map((part, i) =>
        part.href ? (
          <a key={i} href={part.href} target="_blank" rel="noopener noreferrer nofollow" className={linkClass}>
            {part.text}
          </a>
        ) : (
          part.text
        ),
      )}
    </p>
  );
}
