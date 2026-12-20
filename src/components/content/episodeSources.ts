import type { Stream } from "../../lib/providers/types";

export interface Source {
  stream: Stream;
  quality?: string;
  languages: string[];
  tracks: ReturnType<typeof subtitleTracks>;
}

// Only recognize explicit metadata. Never infer language from a provider,
// country, subtitle track or the episode name.
const names =
  typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["en"], { type: "language", fallback: "none" })
    : undefined;
const aliases: Record<string, string> = {
  eng: "English",
  hin: "Hindi",
  tam: "Tamil",
  tel: "Telugu",
  mal: "Malayalam",
  kan: "Kannada",
  ben: "Bengali",
  mar: "Marathi",
  jpn: "Japanese",
  kor: "Korean",
  spa: "Spanish",
  fra: "French",
  fre: "French",
};
const known = new Map<string, string>();
for (const name of Object.values(aliases)) known.set(name.toLowerCase(), name);
for (let i = 0; i < 676; i++) {
  const code = String.fromCharCode(97 + Math.floor(i / 26), 97 + (i % 26));
  const name = names?.of(code);
  if (name) known.set(name.toLowerCase(), name);
}

function subtitleTracks(stream: Stream) {
  if (!Array.isArray(stream.subtitles)) return [];
  return stream.subtitles.flatMap(track => {
    const uri = track?.uri || (track as {url?: string})?.url;
    if (!uri || !/^https?:\/\//i.test(uri)) return [];
    const code = String(track.language ?? "").trim().toLowerCase();
    const title = String(track.title ?? "").trim();
    const label = known.get(code) ?? (/^[a-z]{2,3}$/.test(code) ? names?.of(code) : undefined)
      ?? (code || title);
    return [{...track, uri, label, title: title || label || "Subtitle"}];
  });
}

export function describeSource(stream: Stream): Source {
  const labels = [stream.tag, ...(stream.tags ?? []), stream.server]
    .filter(Boolean)
    .join(" ");
  const raw = String(stream.quality ?? "").trim();
  const resolution = (value: string) =>
    value.toLowerCase() === "4k" ? "2160" : value.replace(/p$/i, "");
  const levels = new Set(
    Array.from(labels.matchAll(/\b(\d{3,4}p|4k)\b/gi), (m) => resolution(m[1])),
  );
  const quality = /^(?:\d{3,4}p?|4k)$/i.test(raw)
    ? resolution(raw)
    : !raw && levels.size === 1
      ? [...levels][0]
      : undefined;
  const languages = new Set<string>();
  for (const token of labels.toLowerCase().split(/[^a-z]+/)) {
    const name =
      known.get(token) ??
      (Object.prototype.hasOwnProperty.call(aliases, token)
        ? aliases[token]
        : undefined);
    if (name) languages.add(name);
  }
  const meta = stream as Stream & {
    language?: unknown;
    languages?: unknown;
    audioLanguage?: unknown;
  };
  for (const field of [
    meta.language,
    meta.languages,
    meta.audioLanguage,
  ].flat()) {
    if (typeof field !== "string") continue;
    for (const text of field.split(/[,|/]+/)) {
      const tag = text.trim().toLowerCase();
      const name =
        known.get(tag) ??
        (/^[a-z]{2,3}$/.test(tag) ? names?.of(tag) : undefined);
      if (
        name &&
        ![
          "Unknown language",
          "Multiple languages",
          "No linguistic content",
        ].includes(name)
      )
        languages.add(name);
    }
  }
  return { stream, quality, languages: [...languages], tracks: subtitleTracks(stream) };
}

export function matches(source: Source, quality: string, language: string) {
  return (
    (quality === "Auto" || source.quality === quality) &&
    (language === "Auto" || source.languages.includes(language))
  );
}
