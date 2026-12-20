import { useEffect, useMemo, useState } from "react";
import {
  LuArrowDownNarrowWide as ArrowDownNarrowWide,
  LuArrowDownWideNarrow as ArrowDownWideNarrow,
  LuArrowLeft as ArrowLeft,
  LuDownload as Download,
  LuCircleCheck as CircleCheck,
  LuEllipsis as Ellipsis,
  LuSearch as Search,
  LuTrash2 as Trash2,
  LuX as X,
} from "react-icons/lu";
import { useNavigate, useParams } from "react-router-dom";
import { CustomSelect } from "../components/CustomSelect";
import { DownloadedVideoThumbnail } from "../components/DownloadedVideoThumbnail";
import { FocusableButton } from "../components/layout/FocusableButton";
import { sortDownloadedEpisodes } from "../lib/downloadLibrary";
import { getDownloadedVideoThumbnail } from "../lib/downloadThumbnailCache";
import {
  type DownloadItem,
  useDownloadStore,
} from "../lib/zustand/downloadStore";
import "./DownloadsPage.css";
import "./DownloadsReference.css";
import * as Menu from "@radix-ui/react-dropdown-menu";
import * as Dialog from "../components/liquid-glass/glass-dialog";
import { DownloadDeleteDialog } from "../components/ui/DownloadDeleteDialog";
import { LibraryCollectionDialog } from "../components/library/LibraryCollectionDialog";
import { isWindowsPlatform } from "../components/layout/WindowControls";
import { settingsStorage } from "../lib/storage";
import { readEpisodeProgress, writeEpisodeProgress } from "../lib/utils/episodeProgress";

const formatBytes = (bytes: number) => {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const unit = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  return `${Number((bytes / 1024 ** unit).toFixed(1))} ${units[unit]}`;
};

export const DownloadsSeriesPage = () => {
  const { showName } = useParams<{ showName: string }>();
  const navigate = useNavigate();
  const { downloads, cancelDownload } = useDownloadStore();
  const decodedShowName = showName || "";
  const compact = isWindowsPlatform() && !settingsStorage.isTvModeEnabled();
  const [pendingDelete, setPendingDelete] = useState<DownloadItem[]>([]);
  const [properties, setProperties] = useState<DownloadItem[] | null>(null);
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [watchRevision, setWatchRevision] = useState(0);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const showDownloads = useMemo(
    () =>
      Object.values(downloads).filter(
        (item) =>
          item.status === "completed" &&
          !item.isSubtitle &&
          !item.id.includes("_subtitle_") &&
          item.videoType !== "vtt" &&
          item.videoType !== "srt" &&
          (item.showName === decodedShowName || item.title === decodedShowName),
      ),
    [downloads, decodedShowName],
  );

  const seasons = useMemo(() => {
    const values = new Set<string>();
    showDownloads.forEach((item) => values.add(item.seasonTitle || "Extras"));
    return Array.from(values).sort();
  }, [showDownloads]);

  const [activeSeason, setActiveSeason] = useState("Extras");
  const [episodeSearch, setEpisodeSearch] = useState("");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  useEffect(() => {
    if (seasons.length && !seasons.includes(activeSeason)) {
      setActiveSeason(seasons[0]);
    }
  }, [activeSeason, seasons]);

  useEffect(() => {
    if (!showDownloads.length) {
      navigate("/downloads", { replace: true });
    }
  }, [navigate, showDownloads.length]);

  const poster = showDownloads[0]?.poster;
  const [extractedThumb, setExtractedThumb] = useState<string | null>(null);
  const firstVideoPath = showDownloads[0]?.filePath;

  useEffect(() => {
    if (!poster && firstVideoPath) {
      void getDownloadedVideoThumbnail(firstVideoPath).then((thumb) => {
        if (thumb) setExtractedThumb(thumb);
      });
    }
  }, [poster, firstVideoPath]);

  const displayPoster = poster || extractedThumb;

  const chronologicalSeasonDownloads = useMemo(
    () =>
      sortDownloadedEpisodes(
        showDownloads.filter(
          (item) => (item.seasonTitle || "Extras") === activeSeason,
        ),
      ),
    [showDownloads, activeSeason],
  );

  const currentSeasonDownloads = useMemo(() => {
    let list = chronologicalSeasonDownloads;
    if (episodeSearch.trim()) {
      const query = episodeSearch.trim().toLowerCase();
      list = list.filter((item) =>
        (item.episodeName || item.title || "").toLowerCase().includes(query),
      );
    }
    if (sortOrder === "desc") {
      list = [...list].reverse();
    }
    return list;
  }, [chronologicalSeasonDownloads, episodeSearch, sortOrder]);

  if (!showDownloads.length) return null;

  const handlePlay = (item: DownloadItem, _index: number) => {
    const episodeList = chronologicalSeasonDownloads.map((episode) => ({
      id: episode.id,
      title: episode.episodeName || episode.title,
      link: episode.filePath,
      localFile: true,
      sourceLink: episode.sourceLink,
      skip: episode.skip,
    }));
    const playIndex = Math.max(
      0,
      chronologicalSeasonDownloads.findIndex((episode) => episode.id === item.id),
    );

    navigate("/player", {
      state: {
        episodeList,
        linkIndex: playIndex,
        type: item.type || "series",
        primaryTitle: item.showName || item.title,
        secondaryTitle: item.seasonTitle,
        poster: { poster: item.poster },
        providerValue: item.provider || "",
        infoUrl: item.infoUrl || item.filePath,
        doNotTrack: !item.infoUrl,
      },
    });
  };

  const lead = showDownloads[0];
  const isSeries = lead.type === "series";
  const totalSize = formatBytes(showDownloads.reduce((sum, item) => sum + (item.totalBytes || 0), 0));
  const alias = (item: DownloadItem) => ({id: item.id, sourceLink: item.sourceLink, link: item.filePath});
  const isWatched = (item: DownloadItem) => {
    const progress = readEpisodeProgress(alias(item));
    return !!progress && progress.position / progress.duration >= settingsStorage.getWatchedFraction();
  };
  const watchedIds = new Set(showDownloads.filter(isWatched).map(item => item.id));
  const markWatched = (items: DownloadItem[]) => {
    for (const item of items) {
      const current = readEpisodeProgress(alias(item));
      const duration = current?.duration || 1; // Same completion sentinel as provider details.
      writeEpisodeProgress(alias(item), duration, duration);
    }
    setWatchRevision(watchRevision + 1);
    setNotice(items.length > 1 ? "Episodes marked as watched" : "Marked as watched");
  };
  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); setNotice("Title copied"); }
    catch { setNotice("Clipboard unavailable"); }
  };
  const posterNode = <div className="series-downloads-poster" role="img" aria-label={decodedShowName + " poster"}
    style={{backgroundImage: displayPoster ? "url(" + displayPoster + ")" : undefined}}>{!displayPoster && <Download size={38} />}</div>;
  const playlistItem = lead.infoUrl && lead.provider ? {title: decodedShowName, poster: poster || "", link: lead.infoUrl, provider: lead.provider} : undefined;

  return (
    <main className={compact ? "downloads-series-page downloads-reference-detail" : "downloads-series-page"}>
      {compact ? <header className="downloads-reference-hero">
        <button type="button" className="downloads-reference-icon downloads-reference-back" aria-label="Back to downloads" onClick={() => navigate("/downloads")}><ArrowLeft size={18} /></button>
        {posterNode}
        <div className="downloads-reference-title">
          <h1>{decodedShowName}</h1>
          <p>{isSeries ? "TV Show" : "Movie"} · Downloaded</p>
          <p>{isSeries && (seasons.length + (seasons.length === 1 ? " Season · " : " Seasons · "))}{totalSize}</p>
          <div className="downloads-reference-title-actions">
            <span className="downloads-reference-downloaded" role="img" aria-label="Available offline" title="Available offline"><CircleCheck size={18} /></span>
            <Menu.Root>
              <Menu.Trigger className="downloads-reference-icon" aria-label="Downloaded title options"><Ellipsis size={21} /></Menu.Trigger>
              <Menu.Portal><Menu.Content className="downloads-reference-menu" side="right" align="start" sideOffset={8} collisionPadding={12}>
                {playlistItem && <Menu.Item onSelect={() => setPlaylistOpen(true)}>Add to New Playlist</Menu.Item>}
                <Menu.Item onSelect={() => setProperties(showDownloads)}>Properties</Menu.Item>
                <Menu.Item disabled={watchedIds.size === showDownloads.length} onSelect={() => markWatched(showDownloads)}>Mark as Watched</Menu.Item>
                <Menu.Item onSelect={() => void copy(decodedShowName)}>Copy</Menu.Item>
                <Menu.Item onSelect={() => setPendingDelete(showDownloads)}>Delete Download{showDownloads.length > 1 ? "s" : ""}</Menu.Item>
              </Menu.Content></Menu.Portal>
            </Menu.Root>
          </div>
          <span className="downloads-reference-status" role="status">{notice}</span>
        </div>
      </header> : <header className="downloads-series-header">
        <FocusableButton
          className="downloads-series-back"
          onClick={() => navigate("/downloads")}
          title="Back to downloads"
        >
          <ArrowLeft size={22} />
        </FocusableButton>
        <div className="downloads-series-header-copy">
          <h1 className="page-title">{decodedShowName}</h1>
          <p className="page-subtitle">
            {showDownloads.length} downloaded{" "}
            {showDownloads.length === 1 ? "episode" : "episodes"}
          </p>
        </div>
      </header>}

      <div className="series-downloads-layout">
        {!compact && <aside className="series-downloads-summary">
          <div
            className="series-downloads-poster"
            style={{ backgroundImage: displayPoster ? `url(${displayPoster})` : undefined }}
            aria-label={`${decodedShowName} poster`}
          >
            {!displayPoster && <Download size={38} />}
          </div>
          <div className="series-downloads-stats">
            <span>
              {seasons.length} {seasons.length === 1 ? "season" : "seasons"}
            </span>
            <span>
              {formatBytes(
                showDownloads.reduce(
                  (sum, item) => sum + (item.totalBytes || 0),
                  0,
                ),
              )}
            </span>
          </div>
        </aside>}

        <section
          className="series-episodes-section"
          aria-labelledby="downloaded-episodes-title"
        >
          <div className="series-episodes-toolbar">
            <h2 id="downloaded-episodes-title" className="section-title">
              {compact ? isSeries ? (activeSeason === "Extras" ? "Episodes" : activeSeason) : "Videos" : "Episodes"}
            </h2>
            {seasons.length > (compact ? 1 : 0) && (
              <CustomSelect
                options={seasons.map((season) => ({
                  value: season,
                  label: season,
                }))}
                value={activeSeason}
                onChange={setActiveSeason}
                className="season-selector-custom"
              />
            )}
            {(!compact || chronologicalSeasonDownloads.length > 1) && <div className="episode-tools">
              <div className="episode-search-field">
                <Search size={21} />
                <input
                  aria-label="Find episode"
                  placeholder="Find episode"
                  value={episodeSearch}
                  onChange={(e) => setEpisodeSearch(e.target.value)}
                />
                {episodeSearch && (
                  <button
                    type="button"
                    className="episode-search-clear"
                    onClick={() => setEpisodeSearch("")}
                    aria-label="Clear episode search"
                  >
                    <X size={18} />
                  </button>
                )}
              </div>
              <FocusableButton
                className="episode-sort-button"
                aria-label={
                  sortOrder === "asc"
                    ? "Sort episodes descending"
                    : "Sort episodes ascending"
                }
                title={
                  sortOrder === "asc"
                    ? "Sort episodes descending"
                    : "Sort episodes ascending"
                }
                onClick={() =>
                  setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
                }
              >
                {sortOrder === "asc" ? (
                  <ArrowDownNarrowWide size={22} />
                ) : (
                  <ArrowDownWideNarrow size={22} />
                )}
              </FocusableButton>
            </div>}
          </div>

          <div className="downloaded-episodes-list">
            {currentSeasonDownloads.length === 0 ? (
              <div className="downloaded-episodes-empty">
                <p>
                  No downloaded episodes found
                  {episodeSearch ? ` for "${episodeSearch}"` : ""}.
                </p>
              </div>
            ) : (
              currentSeasonDownloads.map((item, index) => (
                <article className="downloaded-episode-row" key={item.id}>
                  <FocusableButton
                    className="downloaded-episode-main"
                    onClick={() => handlePlay(item, index)}
                  >
                    <DownloadedVideoThumbnail
                      filePath={item.filePath}
                      title={item.episodeName || item.title}
                    />
                    <span className="downloaded-episode-copy">
                      {compact && isSeries && <span className="downloads-reference-episode-label">Episode {(item.episodeIndex ?? chronologicalSeasonDownloads.indexOf(item)) + 1}</span>}
                      <strong>{item.episodeName || item.title}</strong>
                      <small>{(() => {
                        const duration = compact ? readEpisodeProgress(alias(item))?.duration : undefined;
                        return duration && duration >= 60 ? Math.round(duration / 60) + "m" : formatBytes(item.totalBytes);
                      })()}</small>
                    </span>
                  </FocusableButton>
                  <div className="downloaded-episode-actions">
                    {compact ? <>
                      <span className="downloads-reference-offline" role="img" aria-label={watchedIds.has(item.id) ? "Watched, available offline" : "Available offline"}><CircleCheck size={16} /></span>
                      <Menu.Root>
                        <Menu.Trigger className="downloads-reference-icon" aria-label={`Options for ${item.episodeName || item.title}`}><Ellipsis size={18} /></Menu.Trigger>
                        <Menu.Portal><Menu.Content className="downloads-reference-menu" align="end" sideOffset={5} collisionPadding={12}>
                          <Menu.Item onSelect={() => setProperties([item])}>Properties</Menu.Item>
                          <Menu.Item disabled={watchedIds.has(item.id)} onSelect={() => markWatched([item])}>Mark as Watched</Menu.Item>
                          <Menu.Item onSelect={() => setPendingDelete([item])}>Delete Download</Menu.Item>
                        </Menu.Content></Menu.Portal>
                      </Menu.Root>
                    </> : <FocusableButton
                      className="episode-download-action is-danger"
                      onClick={(event: React.MouseEvent) => {
                        event.stopPropagation();
                        void cancelDownload(item.id);
                      }}
                      title="Delete download"
                    >
                      <Trash2 size={18} />
                    </FocusableButton>}
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      </div>
      {compact && <>
        {playlistItem && <LibraryCollectionDialog open={playlistOpen} onOpenChange={setPlaylistOpen} item={playlistItem} createForItem />}
        <DownloadDeleteDialog
          files={pendingDelete.map(item => item.episodeName || item.title)} open={pendingDelete.length > 0} onOpenChange={open => {if (!open) setPendingDelete([]);}}
          title={pendingDelete.length > 1 ? "Delete downloads?" : "Delete download?"}
          description={"This permanently removes " + (pendingDelete.length > 1 ? pendingDelete.length + " downloaded files" : "the downloaded file") + " from this device."}
          confirmLabel="Delete" focusKeyPrefix="DOWNLOAD_EPISODE_DELETE" onConfirm={() => {
            pendingDelete.forEach(item => void cancelDownload(item.id)); setPendingDelete([]);
          }} />
        <Dialog.Root open={!!properties} onOpenChange={open => {if (!open) setProperties(null);}}>
          <Dialog.Portal><Dialog.Overlay /><Dialog.Content className="downloads-reference-properties">
            <Dialog.Title>Properties</Dialog.Title>
            <Dialog.Description>{properties?.length === 1 ? properties[0].episodeName || properties[0].title : decodedShowName}</Dialog.Description>
            <dl><dt>Files</dt><dd>{properties?.length ?? 0}</dd><dt>Size</dt><dd>{formatBytes((properties || []).reduce((sum, item) => sum + item.totalBytes, 0))}</dd>
              {properties?.length === 1 && <><dt>File</dt><dd>{properties[0].filePath.split(/[\\/]/).pop()}</dd></>}
            </dl>
            <Dialog.Close asChild><button type="button">Done</button></Dialog.Close>
          </Dialog.Content></Dialog.Portal>
        </Dialog.Root>
      </>}
    </main>
  );
};
