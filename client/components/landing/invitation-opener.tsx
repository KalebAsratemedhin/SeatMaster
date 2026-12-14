"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { HeroActions } from "./hero-actions";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const CARD_ASPECT = 1.6;

/**
 * Scroll-driven opener: an envelope sits on the page; scrolling breaks the seal, lifts the flap,
 * draws the invitation out and brings it up to full size.
 */
export function InvitationOpener() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0);
  /** sw: width of the animation stage (full width on small screens, right column on large). */
  const [view, setView] = useState<{ sw: number; vh: number; hh: number; split: boolean } | null>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMq = () => setReduced(mq.matches);
    onMq();
    mq.addEventListener("change", onMq);

    let raf = 0;
    const measure = () => {
      // The site header is sticky too; the stage pins just below it and fills the rest of the screen.
      const hh = document.querySelector("header")?.getBoundingClientRect().height ?? 0;
      setView({
        sw: stageRef.current?.clientWidth ?? window.innerWidth,
        vh: window.innerHeight - hh,
        hh,
        split: window.matchMedia("(min-width: 1024px)").matches,
      });
      update();
    };
    const update = () => {
      raf = 0;
      const el = sectionRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const hh = document.querySelector("header")?.getBoundingClientRect().height ?? 0;
      const range = r.height - (window.innerHeight - hh);
      setP(range > 0 ? clamp((hh - r.top) / range) : 1);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    measure();
    const ro = new ResizeObserver(measure);
    if (stageRef.current) ro.observe(stageRef.current);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      mq.removeEventListener("change", onMq);
      ro.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", measure);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // The pinned scroll ends the moment the card is fully out, so both columns then scroll away together.
  const GROW_END = 0.82;
  const progress = reduced ? 1 : p * GROW_END;

  // Geometry
  const sw = view?.sw ?? 1440;
  const vh = view?.vh ?? 900;
  const W = Math.min(540, sw * 0.8); // envelope width
  const H = W / 1.6; // envelope height
  const hh = view?.hh ?? 0;
  const CF = Math.min(880, sw * 0.86, (vh - 80) * CARD_ASPECT); // card at full size
  const s0 = (W * 0.9) / CF; // card scale while inside the envelope

  // Timeline
  const tIntro = seg(progress, 0, 0.1);
  const tSeal = seg(progress, 0.02, 0.14);
  const tFlap = ease(seg(progress, 0.06, 0.26));
  const tRise = ease(seg(progress, 0.26, 0.5));
  const tGrow = ease(seg(progress, 0.5, GROW_END));
  const tReply = seg(progress, 0.7, 0.82);

  const split = view?.split ?? false;
  // Centre the envelope block (intro line, envelope, scroll cue) vertically; on large screens pull it towards the text.
  const envY0 = -15;
  const xShift = split ? -((sw - W) / 2) * 0.8 : 0;
  // The envelope drifts down as the flap opens and the card rises, so neither leaves the frame.
  const envRise = envY0 + tFlap * 0.25 * H + tRise * 0.3 * H;
  const envY = envRise + tGrow * vh * 0.85;
  const envOpacity = 1 - seg(progress, 0.55, 0.8);
  const flapAngle = 180 * tFlap;

  const cardInEnvelope = envRise + 0.05 * H - 0.75 * H * tRise;
  const cardY = lerp(cardInEnvelope, 0, tGrow);
  const cardScale = lerp(s0, 1, tGrow);
  const cardFront = tGrow > 0;

  const center = (y: number, extra = "") => `translate(-50%, -50%) translate3d(${xShift}px, ${y}px, 0)${extra}`;

  return (
    <section
      ref={sectionRef}
      aria-label="An invitation from SeatMaster"
      className={`relative ${reduced ? "h-[100svh]" : "h-[232svh]"}`}
    >
      <div
        className="sticky overflow-hidden transition-opacity duration-500"
        style={{
          opacity: view ? 1 : 0,
          top: hh,
          height: `calc(100svh - ${hh}px)`,
        }}
      >
        {/* Left column: brand and a few words (large screens) */}
        <div
          className="absolute inset-y-0 left-0 hidden w-[45%] flex-col justify-center xl:w-1/2 pl-[calc(5rem+2vw)] pr-6 lg:flex"
        >
          <div className="max-w-[30rem]">
            <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              {/* <span className="h-px w-10 bg-[var(--brand-amber)]" aria-hidden /> */}
              Event planning, by invitation
            </p>
            <h2 className="mt-6 font-display text-5xl font-medium leading-[1.05] tracking-tight text-[var(--brand-navy)] dark:text-white xl:text-6xl">
              Every good evening starts with{" "}
              <em className="whitespace-nowrap font-normal italic text-[var(--brand-amber)]">an envelope.</em>
            </h2>
            <p className="mt-6 max-w-[26rem] text-lg leading-relaxed text-slate-600 dark:text-slate-300">
              SeatMaster is where hosts send the invitations, gather the replies, set the tables and
              welcome guests at the door. Open this one to see how it works.
            </p>
            <HeroActions className="mt-9" />
          </div>
        </div>

        {/* Animation stage: full width on small screens, the right column on large */}
        <div ref={stageRef} className="absolute inset-y-0 right-0 w-full lg:right-[max(1rem,calc(4rem-5vw))] lg:w-[calc(55%-4rem)] xl:right-[calc(8rem-5vw)] xl:w-[calc(55%-8rem)]" style={{ perspective: "1400px" }}>
        {/* Intro line above the envelope */}
        <p
          className="absolute left-1/2 top-1/2 whitespace-nowrap font-display text-2xl italic text-[var(--brand-navy)] dark:text-white md:text-3xl"
          style={{ transform: center(envY0 - H / 2 - 56 - tIntro * 20), opacity: 1 - tIntro }}
        >
          Something arrived for you.
        </p>

        {/* Envelope back */}
        <div
          className="absolute left-1/2 top-1/2 rounded-[3px] bg-[#e9e0d1] shadow-[0_30px_60px_-30px_rgba(15,23,41,0.45)]"
          style={{ width: W, height: H, transform: center(envY), opacity: envOpacity, zIndex: 10 }}
        />

        {/* Flap: closed it sits in front of the card; once past 90° it folds back behind it */}
        <svg
          className="absolute left-1/2 top-1/2 overflow-visible"
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          style={{
            transform: center(envY, ` rotateX(${flapAngle}deg)`),
            transformOrigin: `50% 0`,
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

        {/* The invitation card */}
        <div
          className="absolute left-1/2 top-1/2 @container"
          style={{
            width: CF,
            height: CF / CARD_ASPECT,
            transform: center(cardY, ` scale(${cardScale})`),
            zIndex: cardFront ? 50 : 20,
          }}
        >
          <div
            className="relative h-full w-full bg-[#fbf8f2] text-[var(--brand-navy)]"
            style={{ boxShadow: `0 ${10 + tGrow * 30}px ${30 + tGrow * 50}px -${20 + tGrow * 10}px rgba(15,23,41,${0.25 + tGrow * 0.15})` }}
          >
            <div className="absolute inset-[1.6cqw] border border-[#d6cfc3]" />
            <div className="absolute inset-[2.3cqw] border border-[#d6cfc3]" />
            <div className="relative flex h-full flex-col items-center justify-center px-[8cqw] text-center">
              <p className="font-semibold uppercase text-slate-500" style={{ fontSize: "max(9px, 1.4cqw)", letterSpacing: "0.32em" }}>
                SeatMaster
              </p>
              <p className="mt-[1.6cqw] italic text-slate-600" style={{ fontSize: "max(11px, 2cqw)" }}>
                requests the pleasure of your company
              </p>
              <h2 className="mt-[2.2cqw] font-display font-medium leading-[1.05] tracking-tight" style={{ fontSize: "6.4cqw" }}>
                to host the evening
                <br />
                <em className="font-normal italic text-[var(--brand-amber)]">everyone remembers.</em>
              </h2>
              <div className="my-[2.6cqw] h-px w-[6cqw] bg-[var(--brand-amber)]" />
              <p className="font-semibold uppercase text-slate-500" style={{ fontSize: "max(9px, 1.3cqw)", letterSpacing: "0.24em" }}>
                Invitations &middot; Replies &middot; Seating &middot; The door
              </p>
              <a
                href="#hero"
                className="mt-[3cqw] inline-flex items-center gap-[0.8cqw] italic text-[var(--brand-navy)] underline decoration-[var(--brand-amber)] decoration-1 underline-offset-4 transition-opacity hover:decoration-2"
                style={{ fontSize: "max(11px, 1.8cqw)", opacity: tReply, pointerEvents: tReply > 0.5 ? "auto" : "none" }}
                tabIndex={tReply > 0.5 ? 0 : -1}
              >
                Kindly reply below
                <ArrowDown className="size-[max(12px,1.8cqw)]" aria-hidden />
              </a>
            </div>
          </div>
        </div>

        {/* Envelope front pocket, notched where the flap meets it */}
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
            For the host
          </text>
        </svg>

        {/* Wax seal on the flap tip */}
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
            S
          </span>
        </div>

        {/* Scroll cue */}
        <p
          className="absolute left-1/2 top-1/2 flex flex-col items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.25em] text-slate-500"
          style={{ transform: center(envY0 + H / 2 + 64), opacity: 1 - tIntro }}
        >
          Scroll to open
          <span className="block h-8 w-px bg-slate-400" />
        </p>
        </div>
      </div>
    </section>
  );
}
