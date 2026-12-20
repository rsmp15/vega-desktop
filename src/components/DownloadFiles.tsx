import React, {useEffect, useMemo, useRef, useState} from "react";
import type {Stream} from "../lib/providers/types";
import {FocusableButton} from "./layout/FocusableButton";
import {SearchSubtitlesModal} from "./SearchSubtitlesModal";
import {toast} from "../lib/zustand/toastStore";

export interface DownloadedSubtitleItem {
  id: string;
  title: string;
  language?: string;
  filePath?: string;
}

export interface StreamSubtitleItem {
  uri: string;
  title: string;
  language?: string;
  type?: string;
}

interface DownloadFilesProps {
  subtitlesFirst?: boolean;
  onClose: () => void;
  streams: Stream[];
  episodeTitle: string;
  onSelect: (stream: Stream) => void;
  loading?: boolean;
  error?: string | null;
  downloaded?: boolean;
  downloadedServer?: string;
  onDelete?: () => void;
  downloadedSubtitles?: DownloadedSubtitleItem[];
  onSelectSubtitle?: (sub: StreamSubtitleItem) => void;
  onDeleteSubtitle?: (subIdOrTitle: string) => void;
  subtitleSearchContext?: {
    query: string;
    season?: string;
    episode?: string;
  };
}

export const DownloadFiles: React.FC<DownloadFilesProps> = ({
  subtitlesFirst,
  onClose,
  streams,
  episodeTitle,
  onSelect,
  loading = false,
  error,
  downloaded,
  downloadedServer,
  onDelete,
  downloadedSubtitles = [],
  onSelectSubtitle,
  onDeleteSubtitle,
  subtitleSearchContext,
}) => {

  const [subtitleSearchOpen, setSubtitleSearchOpen] = useState(() =>
    subtitlesFirst && !streams.some(stream => stream.subtitles?.length)
  );
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (subtitleSearchOpen) return;
    section.current?.focus({preventScroll:true});
    section.current?.scrollIntoView({block:"nearest"});
  }, [episodeTitle, subtitleSearchOpen]);

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast({type:"success", message:"Link copied"});
    } catch {
      toast({type:"error", message:"Could not copy link"});
    }
  };
  const rawSubtitles = useMemo(
    () => streams.flatMap((server) => server.subtitles || []).filter(Boolean),
    [streams],
  );

  const streamSubtitles: StreamSubtitleItem[] = useMemo(() => {
    return rawSubtitles
      .filter(
        (sub, index, self) =>
          index ===
          self.findIndex(
            (s: any) =>
              (s.uri || s.url) === (sub.uri || (sub as any).url) ||
              (s.title === sub.title && s.language === sub.language),
          ),
      )
      .map((sub: any) => ({
        uri: sub.uri || sub.url,
        title: sub.title || sub.language || "Subtitle",
        language: sub.language || "Unknown",
        type: sub.type?.includes("vtt") || (sub.uri || sub.url || "").includes(".vtt") ? "vtt" : "srt",
      }));
  }, [rawSubtitles]);

  const undownloadedStreamSubs = useMemo(() => {
    return streamSubtitles.filter(
      (item) =>
        !downloadedSubtitles.some(
          (d) =>
            d.title.toLowerCase().trim() === item.title.toLowerCase().trim(),
        ),
    );
  }, [streamSubtitles, downloadedSubtitles]);

  return (
    <section className="download-files" ref={section} tabIndex={-1} aria-label="Download files"
      onKeyDown={event => {
        if (event.key === "Escape" && !subtitleSearchOpen) {
          event.stopPropagation();
          onClose();
        }
      }}>
      <header>
        <h2>{subtitlesFirst ? "Subtitles" : episodeTitle}</h2>
        <FocusableButton onClick={onClose}>Close</FocusableButton>
      </header>
      {loading && <p role="status">Checking availability…</p>}
      {error && <p role="alert">{error}</p>}
      {!subtitlesFirst && (downloaded ?
        <div><span>{downloadedServer || "Downloaded"}</span>
          <FocusableButton onClick={onDelete}>Remove download</FocusableButton>
        </div> :
        streams.map((stream, i) => (
          <div key={i}>
            <FocusableButton onClick={() => onSelect(stream)}>
              {stream.server || "Download"} {stream.quality}
            </FocusableButton>
            <FocusableButton onClick={() => copy(stream.link)}>Copy link</FocusableButton>
          </div>
        )))}
      {downloadedSubtitles.map(sub => (
        <div key={sub.id}><span>{sub.title}</span>
          <FocusableButton onClick={() => onDeleteSubtitle?.(sub.id)}>Remove subtitle</FocusableButton>
        </div>
      ))}
      {undownloadedStreamSubs.map(sub => (
        <div key={sub.uri}>
          <FocusableButton onClick={() => onSelectSubtitle?.(sub)}>Download {sub.title}</FocusableButton>
          <FocusableButton onClick={() => copy(sub.uri)}>Copy link</FocusableButton>
        </div>
      ))}
      <FocusableButton onClick={() => setSubtitleSearchOpen(true)}>Search subtitles online</FocusableButton>
      {subtitleSearchOpen && onSelectSubtitle && (
        <SearchSubtitlesModal
          initialSearchQuery={subtitleSearchContext?.query || episodeTitle}
          initialSeason={subtitleSearchContext?.season}
          initialEpisode={subtitleSearchContext?.episode}
          onClose={() => setSubtitleSearchOpen(false)}
          onSelectSubtitle={(url, title, format, language) => {
            onSelectSubtitle({
              uri: url,
              title,
              language: language || title,
              type: format?.toLowerCase().includes("vtt") || url.includes(".vtt") ? "vtt" : "srt",
            });
            setSubtitleSearchOpen(false);
            onClose();
          }}
        />
      )}
    </section>
  );
};
