"use client";
// The bot check's box above "Send request" (#145, docs/DESIGN.md "What customers see") and a customer's "Sign up" (#479): Cloudflare Turnstile's on the
// live site, else a stand-in tick box. Either gives the form its token in the field botCheck. Cloudflare's script is
// loaded only here, so only on those pages.
import { useEffect, useRef, useState } from "react";
import { BOX_UNREACHABLE, STAND_IN_PASS, type BotCheckKind } from "@/features/web-form/bot-check";
import { FieldError } from "./fields";

type Turnstile = {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      size: "flexible" | "compact";
      "response-field": boolean;
      callback(token: string): void;
      "expired-callback"(): void;
      "error-callback"(code: string): boolean;
      "unsupported-callback"(): void;
    },
  ): string | undefined;
  remove(widgetId: string): void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

/** Cloudflare asks that it is always loaded from here, never from a copy. */
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** Cloudflare's codes for a box that can't work: wrong keys or site name (1101, 1102, 400), or it can't load (200). */
const CANT_WORK = /^(1101|1102|200|400)/;
/** The narrowest Cloudflare's ordinary box can be; below it, its small one is shown. */
const ORDINARY_WIDTH = 300;

const ERROR_ID = "botCheck-error";

let loading: Promise<Turnstile> | null = null;
/** Loads Cloudflare's script once. After a failure, the next call tries again. */
function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      script.remove();
      loading = null;
      reject(new Error("Cloudflare Turnstile didn't load"));
    };
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : fail());
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}

/**
 * refusal: the message under the box, shown only while the box isn't ticked: Cloudflare's can tick itself at any moment, even
 * while a send is on its way (#414). To start the check afresh, give it another key: a token works once.
 */
export function BotCheckBox({ box, refusal }: { box: BotCheckKind; refusal?: string }) {
  const [ticked, setTicked] = useState(false);
  if (box.kind === "none") return <input type="hidden" name="botCheck" value={BOX_UNREACHABLE} />;
  const error = ticked ? undefined : refusal;
  return (
    <div className="flex flex-col gap-1.5">
      {box.kind === "stand-in" ? <StandInBox error={error} onTicked={setTicked} /> : <TurnstileBox siteKey={box.siteKey} error={error} onTicked={setTicked} />}
      {error && <FieldError id={ERROR_ID}>{error}</FieldError>}
    </div>
  );
}

/** onTicked: whether the box is ticked now. */
type BoxProps = { error?: string; onTicked: (ticked: boolean) => void };

function StandInBox({ error, onTicked }: BoxProps) {
  const input = useRef<HTMLInputElement>(null);
  // As Cloudflare's does, it starts afresh when the page is left: Next keeps the page behind as it was.
  useEffect(() => {
    const box = input.current!;
    return () => {
      box.checked = false;
      onTicked(false);
    };
  }, [onTicked]);
  return (
    <label className="flex min-h-11 items-center gap-3 text-base text-ink">
      <input
        ref={input}
        type="checkbox"
        name="botCheck"
        value={STAND_IN_PASS}
        onChange={(event) => onTicked(event.target.checked)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? ERROR_ID : undefined}
        className="size-5 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
      />
      I&apos;m not a robot
    </label>
  );
}

function TurnstileBox({ siteKey, error, onTicked }: BoxProps & { siteKey: string }) {
  const container = useRef<HTMLDivElement>(null);
  // Unreachable until the box is really there, so a send meanwhile isn't told to tick a box that can't be seen.
  const [token, setToken] = useState(BOX_UNREACHABLE);
  const ticked = token !== "" && token !== BOX_UNREACHABLE;
  useEffect(() => onTicked(ticked), [ticked, onTicked]);

  useEffect(() => {
    const element = container.current!;
    let left = false;
    let remove = () => {};
    loadTurnstile().then(
      (turnstile) => {
        if (left) return;
        setToken("");
        const id = turnstile.render(element, {
          sitekey: siteKey,
          size: element.clientWidth < ORDINARY_WIDTH ? "compact" : "flexible",
          "response-field": false,
          callback: setToken,
          "expired-callback": () => setToken(""),
          "error-callback": (code) => {
            console.error("Cloudflare Turnstile:", code);
            setToken(CANT_WORK.test(String(code)) ? BOX_UNREACHABLE : "");
            return true;
          },
          "unsupported-callback": () => setToken(BOX_UNREACHABLE),
        });
        if (id) remove = () => turnstile.remove(id);
        else setToken(BOX_UNREACHABLE);
      },
      () => {
        if (!left) setToken(BOX_UNREACHABLE);
      },
    );
    return () => {
      left = true;
      remove();
    };
  }, [siteKey]);

  return (
    <>
      <div
        ref={container}
        role="group"
        tabIndex={-1}
        data-invalid={error ? true : undefined}
        aria-labelledby={error ? ERROR_ID : undefined}
        className="min-h-16.25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
      />
      <input type="hidden" name="botCheck" value={token} />
    </>
  );
}
