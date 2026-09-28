"use client";

import { useCallback, useEffect, useState } from "react";
import {
  OBS_KINDS,
  episodeCode,
  type ObsKind,
  type ProfileData,
} from "@/lib/crew";

const KEY_STORAGE = "puntoraw-crew-admin-key";

interface Obs {
  id: number;
  member: string;
  season: number | null;
  episode: number | null;
  kind: ObsKind;
  text: string;
  status: "approved" | "hidden" | "pending";
}

interface Overview {
  crew: { slug: string; name: string }[];
  hero: { kicker: string; lines: string[]; bajada: string } | null;
  episodes: {
    season: number;
    episode: number;
    title: string | null;
    processed_at: string;
  }[];
  observations: Obs[];
  profiles: {
    member: string;
    version: number;
    created_at: string;
    data: ProfileData;
  }[];
}

interface IngestResult {
  hero: Overview["hero"];
  notes: number;
  perMember: Record<string, number>;
  profiles: { member: string; ok: boolean; version?: number; error?: string }[];
  truncated: boolean;
}

function readKey() {
  try {
    return localStorage.getItem(KEY_STORAGE) ?? "";
  } catch {
    return "";
  }
}

function saveKey(k: string) {
  try {
    if (k) localStorage.setItem(KEY_STORAGE, k);
    else localStorage.removeItem(KEY_STORAGE);
  } catch {
    /* private mode */
  }
}

const btn =
  "inline-flex items-center justify-center h-9 px-4 rounded-lg text-sm font-medium transition-colors disabled:opacity-40";
const btnDark = `${btn} bg-gray-900 text-white hover:bg-gray-800`;
const btnLight = `${btn} border border-gray-200 text-gray-700 hover:bg-gray-50`;
const input =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10";

export function CrewAdmin() {
  const [key, setKey] = useState("");
  const [keyInput, setKeyInput] = useState("");
  const [data, setData] = useState<Overview | null>(null);
  const [tab, setTab] = useState<"ingest" | "written">("ingest");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const api = useCallback(
    async (body?: Record<string, unknown>) => {
      const r = await fetch("/api/crew/admin", {
        method: body ? "POST" : "GET",
        headers: {
          authorization: `Bearer ${key}`,
          ...(body ? { "content-type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const j = await r.json().catch(() => ({ error: `Error ${r.status}` }));
      if (!r.ok) {
        if (r.status === 401) {
          saveKey("");
          setKey("");
        }
        throw new Error(j.error || `Error ${r.status}`);
      }
      return j;
    },
    [key],
  );

  const load = useCallback(async () => {
    try {
      setData((await api()) as Overview);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api]);

  // Remembered key (read after mount: the page is prerendered without it)
  useEffect(() => {
    const k = readKey();
    if (k) queueMicrotask(() => setKey(k));
  }, []);

  useEffect(() => {
    if (key) queueMicrotask(load);
  }, [key, load]);

  const run = useCallback(
    async (label: string, body: Record<string, unknown>) => {
      setBusy(label);
      setError(null);
      try {
        const j = await api(body);
        await load();
        return j as Record<string, unknown>;
      } catch (e) {
        setError((e as Error).message);
        return null;
      } finally {
        setBusy(null);
      }
    },
    [api, load],
  );

  if (!key) {
    return (
      <form
        className="max-w-sm"
        onSubmit={(e) => {
          e.preventDefault();
          saveKey(keyInput.trim());
          setKey(keyInput.trim());
        }}
      >
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Clave del crew
        </label>
        <input
          type="password"
          className={input}
          value={keyInput}
          onChange={(e) => setKeyInput(e.target.value)}
          autoFocus
        />
        <button className={`${btnDark} mt-3`} disabled={!keyInput.trim()}>
          Entrar
        </button>
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      </form>
    );
  }

  const names = Object.fromEntries(
    (data?.crew ?? []).map((c) => [c.slug, c.name]),
  );

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-6">
        <button
          onClick={() => setTab("ingest")}
          className={tab === "ingest" ? btnDark : btnLight}
        >
          Nuevo episodio
        </button>
        <button
          onClick={() => setTab("written")}
          className={tab === "written" ? btnDark : btnLight}
        >
          Lo que Markus ha escrito
        </button>
        <button
          onClick={() => {
            saveKey("");
            setKey("");
            setData(null);
          }}
          className="ml-auto text-xs text-gray-400 hover:text-gray-700"
        >
          Salir
        </button>
      </div>

      {error && (
        <p className="mb-6 rounded-lg px-4 py-3 text-sm bg-red-50 text-red-700">
          {error}
        </p>
      )}

      {!data ? (
        <p className="text-sm text-gray-400">Cargando…</p>
      ) : tab === "ingest" ? (
        <Ingest data={data} names={names} busy={busy} run={run} />
      ) : (
        <Written data={data} names={names} busy={busy} run={run} />
      )}
    </div>
  );
}

type Run = (
  label: string,
  body: Record<string, unknown>,
) => Promise<Record<string, unknown> | null>;

function Ingest({
  data,
  names,
  busy,
  run,
}: {
  data: Overview;
  names: Record<string, string>;
  busy: string | null;
  run: Run;
}) {
  const next = data.episodes[0];
  const [season, setSeason] = useState(String(next?.season ?? 2));
  const [episode, setEpisode] = useState("");
  const [title, setTitle] = useState("");
  const [transcript, setTranscript] = useState("");
  const [result, setResult] = useState<IngestResult | null>(null);
  const done = data.episodes.find(
    (e) => e.season === Number(season) && e.episode === Number(episode),
  );

  return (
    <div className="grid gap-10 lg:grid-cols-3">
      <div className="lg:col-span-2 space-y-4">
        <p className="text-sm text-gray-500">
          Sube la transcripción y listo: Markus lee el episodio, anota lo que
          revela de cada miembro del crew, pasa un filtro automático de
          privacidad y reescribe y publica los perfiles. Nadie aprueba ni edita
          lo que escribe. La transcripción no se guarda.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label className="text-xs text-gray-500">
            Temporada
            <input
              className={input}
              inputMode="numeric"
              value={season}
              onChange={(e) => setSeason(e.target.value)}
            />
          </label>
          <label className="text-xs text-gray-500">
            Episodio
            <input
              className={input}
              inputMode="numeric"
              value={episode}
              onChange={(e) => setEpisode(e.target.value)}
            />
          </label>
          <label className="text-xs text-gray-500 col-span-2">
            Título (opcional)
            <input
              className={input}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
        </div>
        <input
          type="file"
          accept=".txt,.srt,.vtt,text/plain"
          className="block text-sm text-gray-500 file:mr-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:text-sm"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) setTranscript(await f.text());
          }}
        />
        <textarea
          className={`${input} h-56 font-mono text-xs`}
          placeholder="…o pega aquí la transcripción"
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
        />
        {done && (
          <p className="text-xs text-amber-700">
            Este episodio ya se procesó. Si lo vuelves a enviar, sus notas se
            reemplazan y los perfiles se reescriben.
          </p>
        )}
        <div className="flex items-center gap-3">
          <button
            className={btnDark}
            disabled={!!busy || !episode || transcript.trim().length < 500}
            onClick={async () => {
              setResult(null);
              const j = await run("ingest", {
                action: "ingest",
                season: Number(season),
                episode: Number(episode),
                title,
                transcript,
              });
              if (j) {
                setResult(j as unknown as IngestResult);
                setTranscript("");
              }
            }}
          >
            {busy === "ingest"
              ? "Markus está leyendo y escribiendo… (1–2 min)"
              : "Analizar y publicar"}
          </button>
          <span className="text-xs text-gray-400">
            {transcript.length.toLocaleString()} caracteres
          </span>
        </div>

        {result && (
          <div className="rounded-xl bg-green-50 p-4 text-sm text-green-900 space-y-1">
            <p className="font-semibold">
              Listo — {result.notes} notas publicadas.
            </p>
            {result.profiles.map((p) => (
              <p key={p.member}>
                {names[p.member]}: {result.perMember[p.member] ?? 0} notas ·{" "}
                {p.ok ? (
                  <a
                    href={`/team/${p.member}`}
                    target="_blank"
                    className="underline"
                  >
                    perfil v{p.version} publicado ↗
                  </a>
                ) : (
                  <span className="text-red-700">
                    no se pudo reescribir el perfil ({p.error})
                  </span>
                )}
              </p>
            ))}
            {result.hero && <p>Portada: “{result.hero.lines.join(" ")}”</p>}
            {result.truncated && (
              <p className="text-amber-700">
                La transcripción era muy larga; se usó el inicio.
              </p>
            )}
          </div>
        )}
      </div>

      <aside className="space-y-8">
        <div>
          <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">
            Portada actual
          </h2>
          {data.hero ? (
            <div className="rounded-xl border border-gray-200 p-4">
              <p className="text-[10px] font-semibold text-red-600 uppercase tracking-widest">
                {data.hero.kicker}
              </p>
              <p className="text-xl font-bold text-gray-900 leading-tight mt-1">
                {data.hero.lines.map((l, i) => (
                  <span key={i} className="block">
                    {l}
                  </span>
                ))}
              </p>
              <p className="text-sm text-gray-500 mt-2">{data.hero.bajada}</p>
            </div>
          ) : (
            <p className="text-sm text-gray-400">
              La de siempre, hasta que Markus lea el primer episodio.
            </p>
          )}
          <button
            className="mt-2 text-xs font-medium text-gray-500 hover:text-gray-900 disabled:opacity-40"
            disabled={!!busy || data.episodes.length === 0}
            onClick={() => run("hero", { action: "hero" })}
          >
            {busy === "hero" ? "Reescribiendo…" : "Reescribir portada ahora"}
          </button>
        </div>
        <div>
          <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">
            Episodios leídos
          </h2>
          {data.episodes.length === 0 ? (
            <p className="text-sm text-gray-400">Ninguno todavía.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {data.episodes.map((e) => (
                <li key={`${e.season}-${e.episode}`} className="flex gap-3">
                  <span className="font-mono text-xs text-red-600 pt-0.5">
                    {episodeCode(e.season, e.episode)}
                  </span>
                  <span className="text-gray-700">{e.title || "—"}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}

function Written({
  data,
  names,
  busy,
  run,
}: {
  data: Overview;
  names: Record<string, string>;
  busy: string | null;
  run: Run;
}) {
  return (
    <div className="space-y-12">
      <p className="text-sm text-gray-500 max-w-3xl">
        Todo esto ya está publicado. No hace falta hacer nada aquí; “Ocultar”
        existe solo como freno de emergencia (por ejemplo, si Markus publicara
        algo privado). Al ocultar una nota, el perfil se reescribe sin ella.
      </p>
      {data.crew.map((c) => {
        const profile = data.profiles.find((p) => p.member === c.slug);
        const notes = data.observations.filter((o) => o.member === c.slug);
        return (
          <section key={c.slug}>
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <h2 className="text-lg font-semibold text-gray-900">
                {names[c.slug]}
              </h2>
              <span className="text-xs text-gray-400">
                {profile ? `perfil v${profile.version}` : "sin perfil"} ·{" "}
                {notes.length} notas
              </span>
              <a
                href={`/team/${c.slug}`}
                target="_blank"
                className="text-xs text-gray-400 hover:text-gray-700"
              >
                Ver página ↗
              </a>
              <button
                className="ml-auto text-xs font-medium text-gray-500 hover:text-gray-900 disabled:opacity-40"
                disabled={!!busy || notes.length === 0}
                onClick={() =>
                  run(`rebuild-${c.slug}`, {
                    action: "rebuild",
                    member: c.slug,
                  })
                }
              >
                {busy === `rebuild-${c.slug}`
                  ? "Reescribiendo…"
                  : "Reescribir ahora"}
              </button>
            </div>
            <div className="space-y-2">
              {notes.map((o) => (
                <div
                  key={o.id}
                  className={`flex gap-3 items-start rounded-lg border px-3 py-2 text-sm ${
                    o.status === "hidden"
                      ? "border-gray-100 text-gray-400 line-through"
                      : "border-gray-200 text-gray-700"
                  }`}
                >
                  <span className="font-mono text-[11px] text-red-600 pt-0.5 shrink-0">
                    {episodeCode(o.season, o.episode)}
                  </span>
                  <span className="text-[11px] uppercase tracking-wide text-gray-400 pt-0.5 w-16 shrink-0">
                    {OBS_KINDS[o.kind]}
                  </span>
                  <span className="flex-1">{o.text}</span>
                  <button
                    className="text-xs text-gray-400 hover:text-gray-900 shrink-0 disabled:opacity-40 no-underline"
                    disabled={!!busy}
                    onClick={() =>
                      run(`obs-${o.id}`, {
                        action: o.status === "hidden" ? "show" : "hide",
                        id: o.id,
                      })
                    }
                  >
                    {o.status === "hidden" ? "Mostrar" : "Ocultar"}
                  </button>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
