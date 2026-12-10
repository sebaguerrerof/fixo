"use client";
import { Droplets, KeyRound, PaintRoller, Wrench, Zap, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

interface TileSpec {
  readonly icon: LucideIcon;
  readonly tone: "primary" | "success";
  /** Position and size; the inner two are hidden on small screens so the text stays clear. */
  readonly className: string;
  readonly delay: string;
  readonly float: string;
  readonly tilt: string;
}

const tiles: readonly TileSpec[] = [
  { icon: Wrench, tone: "primary", className: "left-[4%] top-[5%] size-12 sm:left-[7%] sm:top-[16%] sm:size-20 lg:size-24", delay: "0s", float: "7s", tilt: "10s" },
  { icon: Zap, tone: "success", className: "right-[4%] top-[4%] size-11 sm:right-[8%] sm:top-[10%] sm:size-16 lg:size-20", delay: "-2s", float: "8s", tilt: "11s" },
  { icon: Droplets, tone: "success", className: "bottom-[4%] left-[5%] size-11 sm:bottom-[14%] sm:left-[12%] sm:size-16", delay: "-4s", float: "6.5s", tilt: "9s" },
  { icon: KeyRound, tone: "primary", className: "bottom-[5%] right-[5%] size-12 sm:bottom-[12%] sm:right-[11%] sm:size-20 lg:size-24", delay: "-1s", float: "7.5s", tilt: "12s" },
  { icon: PaintRoller, tone: "primary", className: "hidden sm:block sm:left-[22%] sm:top-[6%] sm:size-12 lg:left-[24%]", delay: "-3s", float: "9s", tilt: "10.5s" },
];

const LAYERS = [-12, -8, -4] as const;

function Tile({ spec }: { readonly spec: TileSpec }) {
  const Icon = spec.icon;
  return (
    <div className={cn("hero-float absolute", spec.className)} style={{ "--delay": spec.delay, "--float": spec.float, "--tilt": spec.tilt } as React.CSSProperties}>
      <div className="hero-tilt relative size-full">
        {LAYERS.map((z) => <span className="absolute inset-0 rounded-[28%] bg-border" key={z} style={{ transform: `translateZ(${z}px)` }} />)}
        <span className={cn("absolute inset-0 grid place-items-center rounded-[28%] border border-border bg-card shadow-md", spec.tone === "primary" ? "text-primary" : "text-success")}>
          <Icon className="size-1/2" strokeWidth={1.6} />
        </span>
      </div>
    </div>
  );
}

/** Decorative only: hidden from assistive tech, never receives pointer events, and pauses when scrolled out of view. */
export function HeroScene() {
  const root = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const node = root.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setPaused(!entry?.isIntersecting), { threshold: 0 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div aria-hidden="true" className="hero-scene pointer-events-none absolute inset-0 -z-10 overflow-hidden" data-paused={paused} ref={root}>
      {tiles.map((spec, index) => <Tile key={index} spec={spec} />)}
    </div>
  );
}
