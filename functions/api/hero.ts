// GET /api/hero — the homepage hero Markus wrote after the latest episode (null until the first one)
import { getHero, json, type CrewEnv } from "../../lib/crew-server";

export const onRequestGet: PagesFunction<CrewEnv> = async ({ env }) =>
  json({ hero: await getHero(env) }, 200, { "Cache-Control": "public, max-age=60, s-maxage=120" });
