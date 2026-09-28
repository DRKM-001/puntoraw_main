// "/" — serve the static homepage with Markus's latest hero copy already in the HTML
// (no flash of the old title, and search engines see the current one). The same data is set on
// window.__HERO__ so the React hydration matches (see components/hero-copy.tsx).
import { getHero, type CrewEnv } from "../lib/crew-server";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const onRequestGet: PagesFunction<CrewEnv> = async ({ next, env }) => {
  const res = await next();
  if (!res.headers.get("content-type")?.includes("text/html")) return res;

  const hero = await getHero(env);
  if (!hero) return res;

  const payload = JSON.stringify(hero).replace(/</g, "\\u003c");
  const out = new HTMLRewriter()
    .on('[data-hero="kicker"]', { element: (el) => void el.setInnerContent(hero.kicker) })
    .on('[data-hero="bajada"]', { element: (el) => void el.setInnerContent(hero.bajada) })
    .on('[data-hero="title-inline"]', { element: (el) => void el.setInnerContent(hero.lines.join(" ")) })
    .on('[data-hero="title-lines"]', {
      element: (el) =>
        void el.setInnerContent(hero.lines.map((l) => `<span class="block">${esc(l)}</span>`).join(""), { html: true }),
    })
    .on("head", { element: (el) => void el.append(`<script>window.__HERO__=${payload}</script>`, { html: true }) })
    .transform(res);

  const headers = new Headers(out.headers);
  headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  return new Response(out.body, { status: out.status, headers });
};
