"use client";

import { useEffect, useState } from "react";
import { DEFAULT_HERO, type HeroData } from "@/lib/hero";

// The first page load gets the current hero straight in the HTML (functions/index.ts rewrites the text and
// sets window.__HERO__, so hydration matches). When someone reaches "/" by client-side navigation, we fetch it.
let cached: HeroData | null = null;

function initial(): HeroData {
  if (cached) return cached;
  if (typeof window !== "undefined" && window.__HERO__) cached = window.__HERO__;
  return cached ?? DEFAULT_HERO;
}

function useHero() {
  const [hero, setHero] = useState<HeroData>(initial);

  useEffect(() => {
    if (cached) return;
    let cancelled = false;
    fetch("/api/hero")
      .then(async (r) => {
        if (!r.ok || !r.headers.get("content-type")?.includes("application/json")) return;
        const { hero } = (await r.json()) as { hero: HeroData | null };
        if (hero && !cancelled) {
          cached = hero;
          setHero(hero);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return hero;
}

export function HeroCopy({ variant }: { variant: "mobile" | "desktop" }) {
  const hero = useHero();

  if (variant === "mobile") {
    return (
      <>
        <p data-hero="kicker" className="text-[10px] font-semibold text-red-600 uppercase tracking-widest mb-1">
          {hero.kicker}
        </p>
        <h1 data-hero="title-inline" className="text-2xl font-bold tracking-tight text-gray-900 leading-[1.15] text-balance">
          {hero.lines.join(" ")}
        </h1>
        <p data-hero="bajada" className="text-sm text-gray-500 leading-relaxed mt-1">
          {hero.bajada}
        </p>
      </>
    );
  }

  return (
    <>
      <p data-hero="kicker" className="text-sm font-semibold text-red-600 uppercase tracking-widest mb-4">
        {hero.kicker}
      </p>
      <h1 data-hero="title-lines" className="text-5xl lg:text-6xl font-bold tracking-tight text-gray-900 leading-[1.1] mb-6">
        {hero.lines.map((l, i) => (
          <span key={i} className="block">
            {l}
          </span>
        ))}
      </h1>
      <p data-hero="bajada" className="text-lg text-gray-600 leading-relaxed mb-8 max-w-md">
        {hero.bajada}
      </p>
    </>
  );
}
