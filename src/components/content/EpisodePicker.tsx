import { GlassDropdownMenu } from "../liquid-glass/glass-dropdown-menu";
import { useEffect, useRef, useState } from "react";
import { Download } from "../BitChordIcons";
import type { EpisodeLink, Stream } from "../../lib/providers/types";
import { isTauriRuntime } from "../../platform/host";

export interface EpisodeChoice {
  selected: Set<string>;
  quality: string;
  language: string;
}

const languages: Record<string, string[]> = {
  English: ["eng"], Hindi: ["hin"], Tamil: ["tam"], Telugu: ["tel"],
  Malayalam: ["mal"], Kannada: ["kan"], Bengali: ["ben"], Marathi: ["mar"],
  Japanese: ["jpn", "jap"], Korean: ["kor"], Spanish: ["spa"], French: ["fre", "fra"],
};

export function matchesChoice(stream: Stream, choice?: EpisodeChoice) {
  if (!choice) return true;
  const labels = [stream.server, stream.tag, ...(stream.tags ?? [])].join(" ").toLowerCase().split(/[^a-z0-9]+/);
  const quality = String(stream.quality || "").toLowerCase().replace(/p$/, "");
  const levels = [choice.quality, choice.quality + "p"];
  if (choice.quality === "2160") levels.push("4k");
  if (choice.quality !== "Auto" && !levels.some(level => quality === level || (!quality && labels.includes(level)))) return false;
  return choice.language === "Auto" || [choice.language.toLowerCase(), ...(languages[choice.language] ?? [])].some(lang => labels.includes(lang));
}

interface Props {
  episodes: EpisodeLink[];
  progress: string | null;
  result: string;
  links: {title: string; url: string}[];
  onStart: (choice: EpisodeChoice) => void;
  onCancel: () => void;
  onClose: () => void;
}

export function EpisodePicker({episodes, progress, result, links, onStart, onCancel, onClose}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState(new Set<string>());
  const [quality, setQuality] = useState("Auto");
  const [language, setLanguage] = useState("Auto");
  const all = episodes.every(ep => selected.has(ep.link));
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog ref={dialog} aria-labelledby="picker-title" className="episode-picker"
    onCancel={event => {event.preventDefault(); if (progress) onCancel(); else onClose();}}
    onClick={event => {if (!progress && event.target === dialog.current) onClose();}}>
    <div className="episode-picker-body">
      <header><h2 id="picker-title">Select episodes</h2>
        <button disabled={!!progress} aria-label="Close" onClick={onClose}>×</button>
      </header>
      <div className="picker-filters">
        <div>Quality <GlassDropdownMenu label="Quality" align="start" disabled={!!progress} value={quality} onChange={setQuality}
          options={["Auto","2160","1080","720","480","360"].map(q => ({value:q,label:q === "Auto" ? q : q+"p"}))} /></div>
        <div>Language <GlassDropdownMenu label="Language" disabled={!!progress} value={language} onChange={setLanguage}
          options={["Auto", ...Object.keys(languages)].map(lang => ({value:lang,label:lang}))} /></div>
      </div>
      <div className="picker-grid">
        {episodes.map((ep, i) => <button key={ep.link} disabled={!!progress} title={ep.title}
          aria-label={`Episode ${i+1} · ${ep.title}`} aria-pressed={selected.has(ep.link)}
          onClick={() => {
            const next = new Set(selected);
            if (next.has(ep.link)) next.delete(ep.link); else next.add(ep.link);
            setSelected(next);
          }}>{i+1}<Download width={13} height={13} aria-hidden /></button>)}
      </div>
      {language !== "Auto" || quality !== "Auto" ? <small>Episodes without a matching source will be skipped.</small> : null}
      <div role="status">{progress || result}</div>
      {links.map((link, index) => <a key={index} href={link.url} target="_blank" rel="noreferrer">{link.title} ↗</a>)}
      <footer>
        <button disabled={!!progress} onClick={() => setSelected(new Set(all ? [] : episodes.map(ep => ep.link)))}>{all ? "Clear all" : "Select all"}</button>
        {progress ? <button onClick={onCancel}>Cancel</button> :
          <button disabled={!selected.size} onClick={() => onStart({selected, quality, language})}>
            {isTauriRuntime() ? "Download" : "Download links"} ({selected.size})
          </button>}
      </footer>
    </div>
  </dialog>;
}
