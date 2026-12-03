// Cloudflare Pages Function — episode metadata CRUD via D1
import { fetchFeed, mergeEpisodes } from "../../lib/podcast-feed";

interface Env {
  DB: D1Database;
  PUBLISH_KEY?: string; // optional: when set, POST must carry X-Publish-Key (the studio's wrap-up sends it)
}

function slugify(text: string, season: number, episode: number): string {
  const clean = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `s${season}-e${episode}-${clean}`;
}

// GET /api/episodes — list all episodes
// Published list = podcast RSS feed (auto-updates when you publish on Spotify) merged with D1 (hand-edited details).
// Other statuses (?status=draft) come straight from D1.
export const onRequestGet: PagesFunction<Env> = async (context) => {
  try {
    const url = new URL(context.request.url);
    const status = url.searchParams.get("status") || "published";

    if (status !== "published") {
      const { results } = await context.env.DB.prepare(
        "SELECT * FROM episodes WHERE status = ? ORDER BY season DESC, season_episode DESC"
      )
        .bind(status)
        .all();
      const episodes = (results || []).map((ep: Record<string, unknown>) => ({
        ...ep,
        topics: ep.topics ? JSON.parse(ep.topics as string) : [],
      }));
      return Response.json({ episodes });
    }

    const [db, feed] = await Promise.all([
      context.env.DB.prepare("SELECT * FROM episodes")
        .all()
        .then((r) => (r.results || []) as Record<string, unknown>[])
        .catch(() => [] as Record<string, unknown>[]),
      fetchFeed(),
    ]);

    return Response.json(
      { episodes: mergeEpisodes(db, feed) },
      { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } }
    );
  } catch (err) {
    console.error("List episodes error:", err);
    return Response.json({ error: "Failed to list episodes" }, { status: 500 });
  }
};

// POST /api/episodes — create (or update) an episode.
// Used by /upload and by the studio console's end-of-session "Publish" (studio.puntoraw.org), which sends
// the AI summary, topics, quote, transcript and duration. Same season+episode = update, not a 409.
// Set the PUBLISH_KEY secret on the Pages project to require X-Publish-Key on this route.
export const onRequestPost: PagesFunction<Env> = async (context) => {
  try {
    if (context.env.PUBLISH_KEY && context.request.headers.get("X-Publish-Key") !== context.env.PUBLISH_KEY) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await context.request.json<{
      title: string;
      description?: string;
      speaker?: string;
      season: number;
      seasonEpisode: number;
      spotifyId?: string;
      audioUrl?: string;
      summary?: string;
      topics?: string[];
      quote?: string;
      transcript?: string;
      duration?: string;
      date?: string;
      status?: "draft" | "published" | "archived";
    }>();

    const season = Number(body.season), seasonEpisode = Number(body.seasonEpisode);
    if (!body.title || !season || !seasonEpisode) {
      return Response.json(
        { error: "Missing required fields: title, season, seasonEpisode" },
        { status: 400 }
      );
    }
    const speaker = body.speaker || "Punto Raw";
    const status = body.status === "draft" || body.status === "archived" ? body.status : "published";
    const topics = Array.isArray(body.topics) ? JSON.stringify(body.topics.map(String).slice(0, 20)) : null;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || "")) ? body.date : null;

    const existing = await context.env.DB.prepare(
      "SELECT slug, episode_number FROM episodes WHERE season = ? AND season_episode = ?"
    ).bind(season, seasonEpisode).first<{ slug: string; episode_number: number }>();

    if (existing) {
      await context.env.DB.prepare(
        `UPDATE episodes SET title = ?, description = COALESCE(?, description), speaker = ?,
           spotify_id = COALESCE(?, spotify_id), audio_url = COALESCE(?, audio_url),
           summary = COALESCE(?, summary), topics = COALESCE(?, topics), quote = COALESCE(?, quote),
           transcript = COALESCE(?, transcript), duration = COALESCE(?, duration), date = COALESCE(?, date),
           status = ?, updated_at = datetime('now')
         WHERE season = ? AND season_episode = ?`
      )
        .bind(
          body.title, body.description || null, speaker,
          body.spotifyId || null, body.audioUrl || null,
          body.summary || null, topics, body.quote || null,
          body.transcript || null, body.duration || null, date,
          status, season, seasonEpisode
        )
        .run();
      return Response.json({ ok: true, slug: existing.slug, episodeNumber: existing.episode_number, updated: true, status, url: `https://puntoraw.org/episodes/${existing.slug}` });
    }

    const slug = slugify(body.title, season, seasonEpisode);

    // Calculate total episode number
    const countResult = await context.env.DB.prepare(
      "SELECT COUNT(*) as count FROM episodes"
    ).first<{ count: number }>();
    const episodeNumber = (countResult?.count || 0) + 1;

    await context.env.DB.prepare(
      `INSERT INTO episodes (slug, title, description, speaker, season, season_episode, episode_number, spotify_id, audio_url, summary, topics, quote, transcript, duration, date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, date('now')), ?)`
    )
      .bind(
        slug,
        body.title,
        body.description || null,
        speaker,
        season,
        seasonEpisode,
        episodeNumber,
        body.spotifyId || null,
        body.audioUrl || null,
        body.summary || body.description || null,
        topics,
        body.quote || null,
        body.transcript || null,
        body.duration || null,
        date,
        status
      )
      .run();

    return Response.json({
      ok: true,
      slug,
      episodeNumber,
      status,
      url: `https://puntoraw.org/episodes/${slug}`,
      message: "Episode created successfully",
    });
  } catch (err: unknown) {
    console.error("Create episode error:", err);
    const message = err instanceof Error ? err.message : "Failed to create episode";
    return Response.json({ error: message }, { status: 500 });
  }
};
