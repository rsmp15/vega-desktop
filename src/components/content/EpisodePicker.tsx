import {motionTime} from "../../lib/motion";
import { OptionGroup } from "../ui/OptionGroup";
import { describeSource, matches, type Source } from "./episodeSources";
import { GlassDropdownMenu } from "../liquid-glass/glass-dropdown-menu";
import { useEffect, useRef, useState } from "react";
import { Download } from "../BitChordIcons";
import type { EpisodeLink, Stream } from "../../lib/providers/types";
import { isTauriRuntime } from "../../platform/host";

export interface EpisodeChoice {
  selected: Set<string>;
  streams: Map<string, Stream>;
  quality: string;
  language: string;
}

interface Props {
  movieTitle?: string;
  onSubtitles?: (stream?: Stream) => void;
  providerFilter?: React.ReactNode;
  providerDetails?: React.ReactNode;
  lookup: (ep: EpisodeLink, signal: AbortSignal) => Promise<Stream[]>;
  onReset?: () => void;
  episodes: EpisodeLink[];
  progress: string | null;
  result: string;
  links: { title: string; url: string }[];
  onStart: (choice: EpisodeChoice) => void;
  onCancel: () => void;
  onClose: () => void;
}

export function EpisodePicker({
  episodes, movieTitle, onSubtitles,
  providerFilter, providerDetails,
  lookup,
  onReset,
  progress,
  result,
  links,
  onStart,
  onCancel,
  onClose,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState(new Set<string>());
  const [quality, setQuality] = useState("Auto");
  const [subtitle, setSubtitle] = useState<string[]>([]);
  const [language, setLanguage] = useState("Auto");
  const [sources, setSources] = useState(new Map<string, Source[] | null>());
  const [picks, setPicks] = useState(new Map<string, Source>());
  const [checking, setChecking] = useState(true);
  const scan = useRef<AbortController | null>(null);
  const initial = useRef({ episodes, lookup });
  const check = async (pending: EpisodeLink[]) => {
    scan.current?.abort();
    const controller = new AbortController();
    scan.current = controller;
    const { signal } = controller;
    setChecking(true);
    const queue = [
      ...new Map(pending.map((ep) => [ep.link, ep])).values(),
    ].values();
    async function worker() {
      for (const ep of queue) {
        if (signal.aborted) return;
        let found: Source[] | null = null;
        try {
          const streams = await initial.current.lookup(ep, signal);
          found = streams
            .filter(
              (s) =>
                s &&
                !s.drm &&
                (/^https?:\/\//i.test(s.link) ||
                  (isTauriRuntime() && /^magnet:\?/i.test(s.link))),
            )
            .map(describeSource);
        } catch {
          // A failed lookup remains retryable, unlike a successful empty result.
        }
        if (signal.aborted) return;
        setSources((prev) => new Map(prev).set(ep.link, found));
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    if (!signal.aborted) setChecking(false);
  };
  useEffect(() => {
    void check(initial.current.episodes);
    return () => scan.current?.abort();
  }, []);
  const failed = episodes.filter((ep) => sources.get(ep.link) === null);
  const unavailable = episodes.filter(
    (ep) => sources.get(ep.link)?.length === 0,
  );
  const available = [...sources.values()].flatMap((list) => list ?? []);
  const hasSubtitle = (source: Source, value = subtitle) =>
    value.every(label => source.tracks.some(t => t.label === label));
  const subtitleOptions = [...new Set(available
    .filter(s => matches(s, quality, language))
    .flatMap(s => s.tracks.flatMap(t => t.label ? [t.label] : []))
  )].sort();
  const qualities = [
    ...new Set(
      available
        .filter((s) => hasSubtitle(s) && matches(s, "Auto", language))
        .flatMap((s) => (s.quality ? [s.quality] : [])),
    ),
  ].sort((a, b) => Number(b) - Number(a));
  const langs = [
    ...new Set(
      available
        .filter((s) => hasSubtitle(s) && matches(s, quality, "Auto"))
        .flatMap((s) => s.languages),
    ),
  ].sort();
  const visible = episodes
    .map((ep, i) => ({
      ep,
      i,
      options: (sources.get(ep.link) ?? []).filter((s) =>
        hasSubtitle(s) && matches(s, quality, language),
      ),
    }))
    .filter((row) => row.options.length);
  const movieSources = movieTitle ? visible.flatMap(row => row.options.map(option => ({row, option}))) : [];
  const moviePick = movieSources.find(({row, option}) => picks.get(row.ep.link) === option) ?? movieSources[0];
  const servers = movieSources.filter(({option}) =>
    option.quality === moviePick.option.quality && option.languages.join(",") === moviePick.option.languages.join(","));
  const [copyStatus, setCopyStatus] = useState("");
  const chosen = movieTitle ? (moviePick ? [moviePick.row] : []) : visible.filter(({ ep }) => selected.has(ep.link));
  const all = visible.length > 0 && chosen.length === visible.length;
  const busy = !!progress || checking;
  const filter = (q: string, l: string, sub = subtitle) => {
    setSubtitle(sub);
    setCopyStatus("");
    setQuality(q);
    setLanguage(l);
    onReset?.();
    setSelected(
      new Set(
        chosen
          .filter(({ ep, options }) => {
            const pick = picks.get(ep.link);
            return pick
              ? hasSubtitle(pick, sub) && matches(pick, q, l)
              : options.some((s) => hasSubtitle(s, sub) && matches(s, q, l));
          })
          .map(({ ep }) => ep.link),
      ),
    );
    setPicks(new Map([...picks].filter(([, source]) => hasSubtitle(source, sub) && matches(source, q, l))));
  };
  const start = () => {
    const streams = new Map<string, Stream>();
    for (const { ep, options } of chosen) {
      const pick = moviePick?.option ?? picks.get(ep.link) ?? options[0];
      if (!options.includes(pick)) continue;
      const tracks = subtitle.flatMap(label => {
        const track = pick.tracks.find(t => t.label === label);
        return track ? [{...track, title: label}] : [];
      });
      if (tracks.length !== subtitle.length) continue;
      streams.set(ep.link, {...pick.stream, subtitles: tracks});
    }
    if (streams.size)
      onStart({
        selected: new Set(streams.keys()),
        streams,
        quality,
        language,
      });
  };
  useEffect(() => {
    const el = dialog.current!;
    const origin = document.querySelector(movieTitle ? ".content-episode-download .episode-action-button" : ".picker-launch");
    const from = origin?.getBoundingClientRect();
    el.showModal();
    const to = el.getBoundingClientRect();
    const duration = motionTime(550);
    const animation = duration && from?.width && to.width ? el.animate([
      {transform: "translate(" + (from.left + from.width/2 - to.left - to.width/2) + "px," +
        (from.top + from.height/2 - to.top - to.height/2) + "px) scale(" +
        from.width/to.width + "," + from.height/to.height + ")", opacity: .25, borderRadius: "70px"},
      {transform:"none", opacity:1, borderRadius:"28px"}
    ], {duration, easing:"cubic-bezier(.2,.8,.2,1)"}) : null;
    return () => { animation?.cancel(); el.close(); };
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="picker-title"
      className="episode-picker"
      onCancel={(event) => {
        event.preventDefault();
        if (progress) onCancel();
        else onClose();
      }}
      onClick={(event) => {
        if (!progress && event.target === dialog.current) onClose();
      }}
    >
      <div className="episode-picker-body">
        <header>
          <h2 id="picker-title">{movieTitle ? "Download movie" : "Select episodes"}</h2>
          <button disabled={!!progress} aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        {movieTitle && <p className="picker-movie-title">{movieTitle}</p>}
        <div className="picker-filters" data-series={!movieTitle || undefined}>{providerFilter}
          <div>
            Quality{" "}
            <GlassDropdownMenu
              label="Quality"
              align="start"
              disabled={busy}
              value={quality}
              onChange={(q) => filter(q, language)}
              options={["Auto", ...qualities].map((q) => ({
                value: q,
                label: q === "Auto" ? q : q + "p",
              }))}
            />
          </div>
          <div>
            Language{" "}
            <GlassDropdownMenu
              label="Language"
              disabled={busy}
              value={language}
              onChange={(l) => filter(quality, l)}
              options={["Auto", ...langs].map((lang) => ({
                value: lang,
                label: lang,
              }))}
            />
          </div>
        </div>
        <div className="subtitle-languages" role="group" aria-label="Subtitles">
            <span>Subtitles</span>
            {subtitleOptions.length ? <>
              <button type="button" disabled={busy} aria-pressed={!subtitle.length}
                onClick={() => filter(quality, language, [])}>Off</button>
              {subtitleOptions.map(label => {
                const selected = subtitle.includes(label);
                const next = selected ? subtitle.filter(item => item !== label) : [...subtitle, label];
                const compatible = available.some(source => matches(source, quality, language) && hasSubtitle(source, next));
                return <button key={label} type="button" aria-pressed={selected}
                  disabled={busy || (!selected && !compatible)}
                  onClick={() => filter(quality, language, next)}>{selected && <span aria-hidden="true">✓ </span>}{label}</button>;
              })}
              <small>Choose one or more. {movieTitle ? "The source must include every selected language." : "Episodes must have every selected language."}</small>
            </> : <small>{checking ? "Checking languages…" : failed.length ? "No languages found in checked sources." : "No subtitle languages available."}</small>}
        </div>
        {providerDetails}
        {movieTitle ? (
          servers.length > 1 && moviePick && (
            <label className="movie-server">Server
              <select disabled={busy} value={servers.indexOf(moviePick)}
                onChange={event => {
                  const {row, option} = servers[Number(event.target.value)];
                  setCopyStatus("");
                  setPicks(new Map([[row.ep.link, option]]));
                  onReset?.();
                }}>
                {servers.map(({option}, index) => (
                  <option value={index} key={index}>
                    {index + 1}. {option.stream.server || option.stream.type || "Server"}
                  </option>
                ))}
              </select>
            </label>
          )
        ) : <div className="picker-grid">
          {visible.map(({ ep, i }) => (
            <button
              key={ep.link}
              disabled={busy}
              title={ep.title}
              aria-label={`Episode ${i + 1} · ${ep.title}`}
              aria-pressed={selected.has(ep.link)}
              onClick={() => {
                const next = new Set(selected);
                if (next.has(ep.link)) next.delete(ep.link);
                else next.add(ep.link);
                onReset?.();
                setSelected(next);
              }}
            >
              {i + 1}
              <Download width={13} height={13} aria-hidden />
            </button>
          ))}
        </div>}
        {checking && (
          <div role="status">
            Checking sources{" "}
            {episodes.filter((ep) => sources.has(ep.link)).length}/
            {episodes.length}
          </div>
        )}
        {!checking && failed.length > 0 && (
          <div role="status">
            {movieTitle ? "Lookup failed " : "Lookup failed: "}
            {!movieTitle && failed.map((ep) => "E" + (episodes.indexOf(ep) + 1)).join(", ")}
            <button
              className="picker-retry"
              disabled={busy}
              onClick={() => {
                setSources(
                  (prev) => new Map([...prev].filter(([, v]) => v !== null)),
                );
                void check(failed);
              }}
            >
              Retry
            </button>
          </div>
        )}
        {!checking && unavailable.length > 0 && (
          <small>
            {movieTitle ? "No downloadable sources" : "No downloadable sources: "}
            {!movieTitle && unavailable
              .map((ep) => "E" + (episodes.indexOf(ep) + 1))
              .join(", ")}
          </small>
        )}
        {!movieTitle && !checking && chosen.length > 0 && (
          <OptionGroup title="Download sources">
            {chosen.map(({ ep, i, options }) => (
              <label key={ep.link} className="picker-source">
                E{i + 1}
                <select
                  aria-label={"Source for episode " + (i + 1)}
                  disabled={busy}
                  value={options.indexOf(picks.get(ep.link) ?? options[0])}
                  onChange={(event) => {
                    setPicks(
                      new Map(picks).set(
                        ep.link,
                        options[Number(event.target.value)],
                      ),
                    );
                    onReset?.();
                  }}
                >
                  {options.map(({ stream, quality, languages }, index) => (
                    <option key={index} value={index}>
                      {[
                        "Source " + (index + 1),
                        stream.server,
                        quality && quality + "p",
                        languages.join(", "),
                        stream.type,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </OptionGroup>
        )}
        <div role="status">{progress || result}</div>
        {links.map((link, index) => (
          <a key={index} href={link.url} target="_blank" rel="noreferrer">
            {link.title} ↗
          </a>
        ))}
        <footer>
          {movieTitle ? <div className="movie-tools">
            {onSubtitles && <button disabled={busy} onClick={() => onSubtitles(moviePick?.option.stream)}>Find subtitles</button>}
            {moviePick && <button disabled={busy} onClick={async () => {
              try {
                await navigator.clipboard.writeText(moviePick.option.stream.link);
                setCopyStatus("Link copied");
              } catch { setCopyStatus("Could not copy link"); }
            }}>Copy link</button>}
            <small role="status">{copyStatus}</small>
          </div> : <button
            disabled={busy || !visible.length}
            onClick={() => {
              onReset?.();
              setSelected(new Set(all ? [] : visible.map(({ ep }) => ep.link)));
            }}
          >
            {all ? "Clear all" : "Select all"}
          </button>}
          {busy ? (
            <button onClick={checking ? onClose : onCancel}>Cancel</button>
          ) : (
            <button disabled={!chosen.length} onClick={start}>
              {movieTitle ? (isTauriRuntime() ? "Download" : subtitle.length ? "Get links" : "Get link") :
                (isTauriRuntime() ? "Download" : "Download links") + " (" + chosen.length + ")"}
            </button>
          )}
        </footer>
      </div>
    </dialog>
  );
}
