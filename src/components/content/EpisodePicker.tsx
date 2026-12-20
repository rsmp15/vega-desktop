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
  episodes,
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
  const qualities = [
    ...new Set(
      available
        .filter((s) => matches(s, "Auto", language))
        .flatMap((s) => (s.quality ? [s.quality] : [])),
    ),
  ].sort((a, b) => Number(b) - Number(a));
  const langs = [
    ...new Set(
      available
        .filter((s) => matches(s, quality, "Auto"))
        .flatMap((s) => s.languages),
    ),
  ].sort();
  const visible = episodes
    .map((ep, i) => ({
      ep,
      i,
      options: (sources.get(ep.link) ?? []).filter((s) =>
        matches(s, quality, language),
      ),
    }))
    .filter((row) => row.options.length);
  const chosen = visible.filter(({ ep }) => selected.has(ep.link));
  const all = visible.length > 0 && chosen.length === visible.length;
  const busy = !!progress || checking;
  const filter = (q: string, l: string) => {
    setQuality(q);
    setLanguage(l);
    onReset?.();
    setSelected(
      new Set(
        chosen
          .filter(({ ep, options }) => {
            const pick = picks.get(ep.link);
            return pick
              ? matches(pick, q, l)
              : options.some((s) => matches(s, q, l));
          })
          .map(({ ep }) => ep.link),
      ),
    );
    setPicks(new Map([...picks].filter(([, source]) => matches(source, q, l))));
  };
  const start = () => {
    const streams = new Map<string, Stream>();
    for (const { ep, options } of chosen) {
      const pick = picks.get(ep.link) ?? options[0];
      if (options.includes(pick)) streams.set(ep.link, pick.stream);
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
    el.showModal();
    return () => el.close();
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
          <h2 id="picker-title">Select episodes</h2>
          <button disabled={!!progress} aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="picker-filters">{providerFilter}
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
        {providerDetails}
        <div className="picker-grid">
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
        </div>
        {checking && (
          <div role="status">
            Checking sources{" "}
            {episodes.filter((ep) => sources.has(ep.link)).length}/
            {episodes.length}
          </div>
        )}
        {!checking && failed.length > 0 && (
          <div role="status">
            Lookup failed:{" "}
            {failed.map((ep) => "E" + (episodes.indexOf(ep) + 1)).join(", ")}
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
            No downloadable sources:{" "}
            {unavailable
              .map((ep) => "E" + (episodes.indexOf(ep) + 1))
              .join(", ")}
          </small>
        )}
        {!checking && chosen.length > 0 && (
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
          <button
            disabled={busy || !visible.length}
            onClick={() => {
              onReset?.();
              setSelected(new Set(all ? [] : visible.map(({ ep }) => ep.link)));
            }}
          >
            {all ? "Clear all" : "Select all"}
          </button>
          {busy ? (
            <button onClick={checking ? onClose : onCancel}>Cancel</button>
          ) : (
            <button disabled={!chosen.length} onClick={start}>
              {isTauriRuntime() ? "Download" : "Download links"} (
              {chosen.length})
            </button>
          )}
        </footer>
      </div>
    </dialog>
  );
}
