// Homepage hero copy. Markus rewrites it after each episode he reads (see functions/api/crew/admin.ts);
// the static text below is the fallback until then, and for `next dev`.

export interface HeroData {
  /** Small red line above the title, e.g. "S02//EP007 · Vernos desde fuera" */
  kicker: string;
  /** 2–3 short lines, shown stacked on desktop */
  lines: string[];
  /** One or two sentences under the title */
  bajada: string;
}

export const DEFAULT_HERO: HeroData = {
  kicker: "Podcast & Livestream",
  lines: ["Intenciones", "Auténticas.", "Crecimiento."],
  bajada:
    "Un podcast mastermind mensual donde cortamos el ruido y tenemos conversaciones honestas sobre lo que realmente se necesita para crecer — de verdad.",
};

declare global {
  interface Window {
    /** Injected into the homepage HTML by functions/index.ts */
    __HERO__?: HeroData;
  }
}
