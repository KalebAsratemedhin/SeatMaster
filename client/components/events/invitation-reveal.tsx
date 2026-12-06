"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { useSelector } from "react-redux";
import type { EventResponse, InvitationCardResponse } from "@/lib/api/eventsApi";
import type { RootState } from "@/lib/store";
import { InvitationCardViewer, artboardSize, fitScale } from "@/components/events/invitation-card-viewer";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** The nearest scrolling ancestor (the app shell's <main>), or null for the page itself. */
export function scrollParent(el: HTMLElement | null): HTMLElement | null {
  let node = el?.parentElement ?? null;
  while (node) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll") return node;
    node = node.parentElement;
  }
  return null;
}

/**
 * Scroll-driven opener, the same method as the landing page hero: the envelope sits pinned on
 * screen and scrolling breaks the seal, lifts the flap, draws the guest's card out and brings it
 * up to full size. Scrolling on lets the card go and brings up the reply section below.
 */
export function InvitationScrollOpener({
  event,
  card,
  onReplyClick,
  onDark = false,
}: {
  event: EventResponse;
  card: InvitationCardResponse | null | undefined;
  onReplyClick: () => void;
  /** The page behind is dark (a dimmed photo or dark colour): use light text. */
  onDark?: boolean;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const [p, setP] = useState(0);
  /** sw/vh: size of the pinned stage (the visible part of the scroll area). */
  const [view, setView] = useState<{ sw: number; vh: number } | null>(null);
  const [reduced, setReduced] = useState(false);
  const user = useSelector((s: RootState) => s.auth.user);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMq = () => setReduced(mq.matches);
    onMq();
    mq.addEventListener("change", onMq);

    let raf = 0;
    let scroller = scrollParent(sectionRef.current);
    const viewport = () => {
      const r = scroller?.getBoundingClientRect();
      return { top: r?.top ?? 0, height: scroller?.clientHeight ?? window.innerHeight };
    };
    const update = () => {
      raf = 0;
      const el = sectionRef.current;
      if (!el) return;
      const { top, height } = viewport();
      const r = el.getBoundingClientRect();
      const range = r.height - height;
      setP(range > 0 ? clamp((top - r.top) / range) : 1);
    };
    const measure = () => {
      scroller = scrollParent(sectionRef.current);
      const { height } = viewport();
      setView({ sw: sectionRef.current?.clientWidth ?? window.innerWidth, vh: height });
      update();
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    measure();
    const ro = new ResizeObserver(measure);
    if (sectionRef.current) ro.observe(sectionRef.current);
    // Scroll events don't bubble; listen in the capture phase to hear the app shell's <main>.
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", measure);
    return () => {
      mq.removeEventListener("change", onMq);
      ro.disconnect();
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", measure);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // The pinned scroll ends once the card is out at full size; then it scrolls away with the page.
  const GROW_END = 0.84;
  const progress = reduced ? 1 : p * GROW_END;

  /* ------------------------------------------------------------ geometry */

  const sw = view?.sw ?? 1200;
  const vh = view?.vh ?? 800;
  const art = artboardSize(card);
  const fullW = Math.min(620, sw * 0.88);
  const fullH = vh - 150; // leaves room for the reply cue
  const fs = fitScale(art.width, art.height, fullW, fullH);
  const Wc = art.width * fs; // card at full size
  const Hc = art.height * fs;

  const W = Math.min(460, sw * 0.8, vh * 0.48); // envelope
  const H = W / 1.6;
  const s0 = (W * 0.84) / Wc; // card scale while inside the envelope
  const Hin = Hc * s0;

  /* ------------------------------------------------------------ timeline */

  const tIntro = seg(progress, 0, 0.1);
  const tSeal = seg(progress, 0.02, 0.14);
  const tFlap = ease(seg(progress, 0.06, 0.26));
  const tRise = ease(seg(progress, 0.26, 0.52));
  const tGrow = ease(seg(progress, 0.52, GROW_END));
  const tReply = seg(progress, 0.74, GROW_END);

  // Envelope: starts centred, then sinks just enough for the card to come all the way out.
  const envY0 = -10;
  const envYRisen = Math.max(envY0, -vh / 2 + 28 + Hin - 0.16 * H + H / 2);
  const envRise = lerp(envY0, envYRisen, Math.max(tFlap * 0.35, tRise));
  const envY = envRise + tGrow * vh * 0.9;
  const envOpacity = 1 - seg(progress, 0.58, 0.8);
  const flapAngle = 180 * tFlap;
  const envTop = envRise - H / 2;

  // Card: tucked inside, drawn out (foot still in the pocket), then centred at full size.
  const cardInside = envTop + 0.06 * H + Hin / 2;
  const cardOut = envTop + 0.16 * H - Hin / 2;
  const cardRisen = lerp(cardInside, cardOut, tRise);
  const cardFinal = -24;
  const cardY = lerp(cardRisen, cardFinal, tGrow);
  const cardScale = lerp(s0, 1, tGrow);
  const cardFront = tGrow > 0.2;
  const tilt = (1 - tGrow) * tRise * -2.5;

  // Until it is in front, hide whatever part of the card hangs below the envelope.
  const envBottom = envY + H / 2;
  const cardTop = cardY - (Hc * cardScale) / 2;
  const clipBottom = cardFront ? 0 : clamp(Hc - (envBottom - cardTop) / cardScale, 0, Hc);

  const center = (y: number, extra = "") => `translate(-50%, -50%) translate3d(0, ${y}px, 0)${extra}`;
  const initial = (event.name || "?").trim().charAt(0).toUpperCase();
  const firstName = user?.first_name?.trim();

  return (
    <section
      ref={sectionRef}
      aria-label={`Invitation to ${event.name}`}
      className="relative"
      style={{ height: reduced ? vh : vh * 2.5 }}
    >
      <div
        className="sticky top-0 overflow-hidden transition-opacity duration-500"
        style={{ height: vh, opacity: view ? 1 : 0, perspective: "1400px" }}
      >
        {/* Intro line */}
        <div
          className="absolute left-1/2 top-1/2 text-center"
          style={{ transform: center(envY0 - H / 2 - 70 - tIntro * 20), opacity: 1 - tIntro }}
        >
          <p className={`text-[11px] font-semibold uppercase tracking-[0.24em] ${onDark ? "text-[var(--brand-amber-light)]" : "text-[var(--brand-amber)]"}`}>You&apos;re invited</p>
          <p className={`mt-2 whitespace-nowrap font-display text-2xl italic md:text-3xl ${onDark ? "text-white [text-shadow:0_2px_16px_rgba(0,0,0,0.45)]" : "text-[var(--brand-navy)] dark:text-white"}`}>
            Something arrived for you.
          </p>
        </div>

        {/* Envelope back */}
        <div
          className="absolute left-1/2 top-1/2 rounded-[3px] bg-[#e9e0d1] shadow-[0_30px_60px_-30px_rgba(15,23,41,0.45)]"
          style={{ width: W, height: H, transform: center(envY), opacity: envOpacity, zIndex: 10 }}
        />

        {/* Flap: in front of the card while closed, folded back behind it once past 90° */}
        <svg
          className="absolute left-1/2 top-1/2 overflow-visible"
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          style={{
            transform: center(envY, ` rotateX(${flapAngle}deg)`),
            transformOrigin: "50% 0",
            opacity: envOpacity,
            zIndex: flapAngle < 90 ? 40 : 15,
          }}
          aria-hidden
        >
          <path
            d={`M2 0 H${W - 2} L${W / 2} ${H * 0.58} Z`}
            fill={flapAngle < 90 ? "#efe7da" : "#e2d7c5"}
            stroke="#d3c6b1"
            strokeWidth="1"
            strokeLinejoin="round"
          />
        </svg>

        {/* The guest's invitation card */}
        <div
          className="absolute left-1/2 top-1/2"
          style={{
            width: Wc,
            height: Hc,
            transform: center(cardY, ` scale(${cardScale}) rotate(${tilt}deg)`),
            clipPath: clipBottom > 0 ? `inset(0 0 ${clipBottom}px 0)` : undefined,
            zIndex: cardFront ? 50 : 20,
          }}
        >
          <InvitationCardViewer event={event} card={card} maxWidth={fullW} maxHeight={fullH} />
        </div>

        {/* Envelope front pocket */}
        <svg
          className="absolute left-1/2 top-1/2"
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          style={{ transform: center(envY), opacity: envOpacity, zIndex: 30 }}
          aria-hidden
        >
          <path d={`M0 0 L${W / 2} ${H * 0.54} L${W} 0 V${H} H0 Z`} fill="#f3ede3" />
          <path d={`M0 ${H} L${W * 0.44} ${H * 0.5}`} stroke="#ddd2c0" strokeWidth="1" />
          <path d={`M${W} ${H} L${W * 0.56} ${H * 0.5}`} stroke="#ddd2c0" strokeWidth="1" />
          <path d={`M0 0 L${W / 2} ${H * 0.54} L${W} 0`} fill="none" stroke="#ddd2c0" strokeWidth="1" />
          <text x={W * 0.08} y={H * 0.86} className="font-display italic" fill="#8a7c66" fontSize={Math.max(11, W * 0.03)}>
            {firstName ? `For ${firstName}` : "For our guest"}
          </text>
        </svg>

        {/* Wax seal with the event's initial */}
        <div
          className="absolute left-1/2 top-1/2 flex items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[inset_0_-3px_6px_rgba(0,0,0,0.25),0_4px_10px_-4px_rgba(0,0,0,0.5)]"
          style={{
            width: W * 0.13,
            height: W * 0.13,
            transform: center(envY + 0.08 * H, ` scale(${1 + tSeal * 0.5}) rotate(${tSeal * -20}deg)`),
            opacity: (1 - tSeal) * envOpacity,
            zIndex: 45,
          }}
          aria-hidden
        >
          <span className="font-display italic" style={{ fontSize: W * 0.06 }}>
            {initial}
          </span>
        </div>

        {/* Scroll cue */}
        <p
          className={`absolute left-1/2 top-1/2 flex flex-col items-center gap-3 whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.25em] ${onDark ? "text-white/85" : "text-slate-500"}`}
          style={{ transform: center(envY0 + H / 2 + 64), opacity: 1 - tIntro }}
        >
          Scroll to open
          <span className={`block h-8 w-px ${onDark ? "bg-white/70" : "bg-slate-400"}`} />
        </p>

        {/* Reply cue under the finished card */}
        <button
          type="button"
          onClick={onReplyClick}
          className={`absolute left-1/2 top-1/2 z-[60] inline-flex items-center gap-2 whitespace-nowrap font-display text-lg italic underline decoration-[var(--brand-amber)] decoration-1 underline-offset-4 hover:decoration-2 ${onDark ? "text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.5)]" : "text-[var(--brand-navy)] dark:text-white"}`}
          style={{
            transform: center(cardFinal + Hc / 2 + 44 + (1 - tReply) * 12),
            opacity: tReply,
            pointerEvents: tReply > 0.5 ? "auto" : "none",
          }}
          tabIndex={tReply > 0.5 ? 0 : -1}
        >
          Kindly reply below
          <ArrowDown className="size-4" aria-hidden />
        </button>
      </div>
    </section>
  );
}
