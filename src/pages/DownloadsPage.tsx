import {motionTime} from "../lib/motion";
import {LuCircleAlert as AlertCircle, LuClock3 as Clock, LuX as X} from "react-icons/lu";
import {DownloadsHeader, DownloadSummary, TransferTabs} from "./DownloadControls";
import React, { useEffect, useMemo, useState } from "react";
import {
  LuChevronDown as ChevronDown,
  LuChevronUp as ChevronUp,
  LuDownload as Download,
  LuHardDrive as HardDrive,
  LuPause as Pause,
  LuPlay as Play,
  LuRocket as Rocket,
  LuTrash2 as Trash2,
} from "react-icons/lu";
import { useFocusable } from "@noriginmedia/norigin-spatial-navigation-react";
import { useNavigate } from "react-router-dom";
import { DownloadDeleteDialog } from "../components/ui/DownloadDeleteDialog";
import { FocusableButton } from "../components/layout/FocusableButton";
import { DownloadConnectionsPanel } from "../components/DownloadConnectionsPanel";
import { settingsStorage } from "../lib/storage";
import {
  type DownloadItem,
  isVideoDownloadItem,
  useDownloadStore,
} from "../lib/zustand/downloadStore";
import { useDownloadConnectionsStore } from "../lib/zustand/downloadConnectionsStore";
import { getDownloadedVideoThumbnail } from "../lib/downloadThumbnailCache";
import { syncFromSharedFolder } from "../lib/sync/syncService";
import { isWindowsPlatform } from "../components/layout/WindowControls";
import "./DownloadsPage.css";
import "./DownloadsReference.css";

type CompletedGroup = {
  showName: string;
  poster: string;
  type: "movie" | "series";
  items: DownloadItem[];
  totalBytes: number;
  addedAt: number;
};

const formatBytes = (bytes: number) => {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const unit = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  return `${Number((bytes / 1024 ** unit).toFixed(1))} ${units[unit]}`;
};

const getCleanTitle = (item: DownloadItem) => {
  if (item.type === "series") return item.episodeName || item.title;
  return item.showName || item.title || "Unknown video";
};

const statusCopy: Record<DownloadItem["status"], string> = {
  queued: "Queued",
  downloading: "Downloading",
  paused: "Paused",
  completed: "Completed",
  error: "Failed",
};

function TransferRing({id, progress}: {id: string; progress: number}) {
  const ring = React.useRef<SVGSVGElement>(null);
  React.useLayoutEffect(() => {
    const el = ring.current;
    return () => {
      // Completed rows move to a different tab immediately. Finish the cue at the old ring.
      const duration = motionTime(500);
      if (!duration || !el || useDownloadStore.getState().downloads[id]?.status !== "completed") return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || rect.bottom < 0 || rect.top > innerHeight) return;
      const check = document.createElement("span");
      check.className = "transfer-done";
      check.setAttribute("aria-hidden", "true");
      check.textContent = "✓";
      check.style.left = rect.left + rect.width/2 + "px";
      check.style.top = rect.top + rect.height/2 + "px";
      document.body.append(check);
      const animation = check.animate([
        {scale:.75, color:"transparent"}, {scale:1.2, offset:.45}, {scale:1, opacity:0},
      ], {duration, easing:"ease-out"});
      animation.onfinish = animation.oncancel = () => check.remove();
    };
  }, [id]);
  return (
    <svg ref={ring} className="transfer-ring" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
      <circle cx="10" cy="10" r="8" opacity=".22" />
      <circle cx="10" cy="10" r="8" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - progress} />
    </svg>
  );
}

export const DownloadsPage = () => {
  const { downloads, pauseDownload, resumeDownload, cancelDownload, startNow } =
    useDownloadStore();
  const navigate = useNavigate();
  const compact = isWindowsPlatform() && !settingsStorage.isTvModeEnabled();
  const [search, setSearch] = useState("");
  const connectionDetails = useDownloadConnectionsStore((state) => state.details);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const allDownloads = useMemo(() => Object.values(downloads), [downloads]);
  const counts = useMemo(() => {
    const result = { completed: 0, failed: 0, inProgress: 0 };
    for (const item of allDownloads) {
      if (!isVideoDownloadItem(item)) continue;
      if (item.status === "completed") result.completed++;
      else if (item.status === "error") result.failed++;
      else if (item.status === "queued" || item.status === "downloading" || item.status === "paused") result.inProgress++;
    }
    return result;
  }, [allDownloads]);
  // Show waiting for delete confirmation; removing a whole show is not undoable.
  const [pendingDelete, setPendingDelete] = useState<CompletedGroup | null>(null);

  useEffect(() => {
    syncFromSharedFolder().catch((err) =>
      console.warn("[VegaSync] Downloads page sync failed:", err),
    );
  }, []);

  const activeDownloads = useMemo(
    () =>
      allDownloads.filter((item) =>
        ["downloading", "queued", "paused", "error"].includes(item.status),
      ),
    [allDownloads],
  );

  const completedGroups = useMemo(() => {
    const groups: Record<string, CompletedGroup> = {};
    allDownloads
      .filter(
        (item) =>
          item.status === "completed" &&
          !item.isSubtitle &&
          !item.id.includes("_subtitle_") &&
          item.videoType !== "vtt" &&
          item.videoType !== "srt",
      )
      .forEach((item) => {
        const key = item.showName || item.title;
        groups[key] ??= {
          showName: key,
          poster: item.poster || "",
          type: item.type || "movie",
          items: [],
          totalBytes: 0,
          addedAt: 0,
        };
        groups[key].items.push(item);
        groups[key].totalBytes += item.totalBytes || 0;
        groups[key].addedAt = Math.max(groups[key].addedAt, item.completedAt ?? item.createdAt ?? 0);
      });
    return Object.values(groups);
  }, [allDownloads]);

  const handlePlay = (item: DownloadItem) => {
    navigate("/player", {
      state: {
        episodeList: [
          {
            id: item.id,
            title: item.title,
            link: item.filePath,
            localFile: true,
            sourceLink: item.sourceLink,
            skip: item.skip,
          },
        ],
        linkIndex: 0,
        type: "movie",
        primaryTitle: item.showName || item.title,
        poster: { poster: item.poster },
        providerValue: item.provider || "",
        infoUrl: item.infoUrl || item.filePath,
        doNotTrack: !item.infoUrl,
      },
    });
  };

  const openGroup = (group: CompletedGroup) => {
    if (
      !compact && group.type === "movie" &&
      group.items.length === 1 &&
      !group.items[0].seasonTitle
    ) {
      handlePlay(group.items[0]);
      return;
    }
    navigate(`/downloads/series/${encodeURIComponent(group.showName)}`);
  };

  const query = compact ? search.trim().toLowerCase() : "";
  const visibleCompleted = compact ? completedGroups.filter(group => group.showName.toLowerCase().includes(query)).sort((a, b) => b.addedAt - a.addedAt) : completedGroups;
  const visibleActive = query ? activeDownloads.filter(item => [item.showName, getCleanTitle(item)].some(title => title?.toLowerCase().includes(query))) : activeDownloads;
  const [selectedTab,setTab] = useState<string>();
  const tab = selectedTab ?? (activeDownloads.length || !completedGroups.length ? "running" : "downloaded");
  const tv = settingsStorage.isTvModeEnabled();
  const isEmpty = activeDownloads.length === 0 && completedGroups.length === 0;

  return (
    <main className={compact ? "downloads-page downloads-reference" : "downloads-page"}>
      {compact ? <DownloadsHeader search={search} setSearch={setSearch} /> : <header className="page-header">
        <div className="page-header-copy">
          <h1 className="page-title">Downloads</h1>
          <p className="page-subtitle">
            {allDownloads.length
              ? `${allDownloads.length} ${allDownloads.length === 1 ? "item" : "items"} stored or in progress`
              : "Movies and episodes for offline playback"}
          </p>
        </div>
      </header>}

      <DownloadSummary counts={counts} />
      {!tv && <TransferTabs tab={tab} setTab={setTab}/>}
      {isEmpty ? (
        <section className="empty-view" aria-labelledby="downloads-empty-title">
          <HardDrive size={40} className="empty-view-icon" aria-hidden="true" />
          <h2 id="downloads-empty-title" className="empty-view-title">
            Nothing downloaded yet
          </h2>
          <p className="empty-view-text">
            Download a movie or episode and its progress will appear here.
          </p>
        </section>
      ) : (
        <div key={tab} className="downloads-content">
          {(tv || tab === "running") && visibleActive.length > 0 && (
            <section
              className="downloads-section"
              aria-labelledby="active-downloads-title"
            >
              <div className="downloads-section-heading">
                <h2 id="active-downloads-title" className="section-title">
                  Active downloads
                </h2>
                <span className="downloads-count-chip">
                  {visibleActive.length}
                </span>
              </div>

              <div className="active-downloads-list">
                {visibleActive.map((item) => {
                  const progress = item.totalBytes
                    ? Math.min(
                        100,
                        Math.round(
                          (item.downloadedBytes / item.totalBytes) * 100,
                        ),
                      )
                    : 0;
                  const details =
                    item.status === "downloading" && item.totalBytes > 0
                      ? connectionDetails[item.id]
                      : undefined;
                  const expanded = Boolean(details) && expandedId === item.id;
                  const toggleExpanded = () =>
                    setExpandedId(expanded ? null : item.id);

                  return (
                    <article className="active-download-card" key={item.id}>
                      <div
                        className="download-row-poster"
                        style={{
                          backgroundImage: item.poster
                            ? `url(${item.poster})`
                            : undefined,
                        }}
                        aria-hidden="true"
                      >
                        {!item.poster && <Download size={24} />}
                      </div>

                      <div
                        className={`download-row-copy${details ? " is-expandable" : ""}`}
                        onClick={details ? toggleExpanded : undefined}
                      >
                        <div className="download-row-title-line">
                          <div>
                            <h3 title={item.episodeName || item.title}>
                              {getCleanTitle(item)}
                            </h3>
                            {item.type === "series" && item.showName && (
                              <p>
                                {item.showName}
                                {item.seasonTitle
                                  ? ` · ${item.seasonTitle}`
                                  : ""}
                              </p>
                            )}
                          </div>
                          <span
                            className={`download-status-chip status-${item.status}`}
                          >
                            {item.status === "downloading" && item.totalBytes > 0 ? (
                              <TransferRing id={item.id} progress={progress} />
                            ) : item.status === "error" ? (
                              <AlertCircle size={14} />
                            ) : (
                              <Clock size={14} />
                            )}
                            {statusCopy[item.status]}
                          </span>
                        </div>

                        <div
                          className={`download-progress-track ${item.status === "queued" ? "is-indeterminate" : ""}`}
                          role="progressbar"
                          aria-label={`${getCleanTitle(item)} download progress`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={
                            item.status === "queued" ? undefined : progress
                          }
                        >
                          <span
                            style={{
                              width: `${item.status === "queued" ? 34 : progress}%`,
                            }}
                          />
                        </div>

                        <div className="download-row-meta">
                          {item.status === "queued" ? (
                            <span>Waiting for an available download slot</span>
                          ) : item.status === "paused" ? (
                            <span>
                              {formatBytes(item.downloadedBytes)} of{" "}
                              {formatBytes(item.totalBytes)}
                            </span>
                          ) : item.status === "error" ? (
                            <span
                              style={{
                                color: "var(--error, #ef4444)",
                                fontWeight: 500,
                              }}
                              title={item.error}
                            >
                              {item.error || "Download failed. Resume to retry."}
                            </span>
                          ) : (
                            <>
                              <span>
                                {formatBytes(item.downloadedBytes)} of{" "}
                                {formatBytes(item.totalBytes)}
                              </span>
                              <span className="download-speed">
                                {formatBytes(item.speed)}/s
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div
                        className="download-row-actions"
                        aria-label={`Actions for ${getCleanTitle(item)}`}
                      >
                        {item.status === "queued" && (
                          <FocusableButton
                            className="download-action-button is-primary"
                            onClick={() => startNow(item.id)}
                            title="Start now"
                          >
                            <Rocket size={19} />
                          </FocusableButton>
                        )}
                        {details && (
                          <FocusableButton
                            className="download-action-button"
                            onClick={toggleExpanded}
                            title={expanded ? "Hide connections" : "Show connections"}
                            aria-expanded={expanded}
                          >
                            {expanded ? (
                              <ChevronUp size={19} />
                            ) : (
                              <ChevronDown size={19} />
                            )}
                          </FocusableButton>
                        )}
                        {item.status === "downloading" && (
                          <FocusableButton
                            className="download-action-button"
                            onClick={() => pauseDownload(item.id)}
                            title="Pause download"
                          >
                            <Pause size={19} />
                          </FocusableButton>
                        )}
                        {(item.status === "paused" ||
                          item.status === "error") && (
                          <FocusableButton
                            className="download-action-button is-primary"
                            onClick={() => resumeDownload(item.id)}
                            title="Resume download"
                          >
                            <Play size={19} />
                          </FocusableButton>
                        )}
                        <FocusableButton
                          className="download-action-button is-danger"
                          onClick={() => cancelDownload(item.id)}
                          title="Cancel download"
                        >
                          <X size={19} />
                        </FocusableButton>
                      </div>
                      {expanded && details && (
                        <DownloadConnectionsPanel
                          details={details}
                          totalBytes={item.totalBytes}
                        />
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {(tv ? !visibleActive.length && !visibleCompleted.length : !(tab === "running" ? visibleActive : visibleCompleted).length) && <p className="downloads-reference-no-results" role="status">{query ? "No matching downloads." : tab === "running" ? "No downloads in progress." : "No completed downloads."}</p>}
          {(tv || tab === "downloaded") && visibleCompleted.length > 0 && (
            <section
              className="downloads-section"
              aria-labelledby="completed-downloads-title"
            >
              <div className={compact ? "downloads-section-heading downloads-reference-visually-hidden" : "downloads-section-heading"}>
                <h2 id="completed-downloads-title" className="section-title">
                  Downloaded
                </h2>
                <span className="downloads-count-chip">
                  {visibleCompleted.length}
                </span>
              </div>

              <div className="download-library-grid">
                {visibleCompleted.map((group) => (
                  <DownloadedLibraryCard
                    key={group.showName}
                    group={group}
                    onOpen={() => openGroup(group)}
                    onDelete={() => setPendingDelete(group)}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      <DownloadDeleteDialog
          files={pendingDelete?.items.map(item => item.episodeName || item.title)}
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={`Delete ${pendingDelete?.showName ?? "download"}?`}
        description={
          pendingDelete && pendingDelete.items.length > 1
            ? `All ${pendingDelete.items.length} downloaded files (${formatBytes(pendingDelete.totalBytes)}) will be removed from this device.`
            : `The downloaded file${pendingDelete?.totalBytes ? ` (${formatBytes(pendingDelete.totalBytes)})` : ""} will be removed from this device.`
        }
        confirmLabel="Delete"
        focusKeyPrefix="DOWNLOAD_DELETE_CONFIRM"
        restoreFocusKey={
          pendingDelete
            ? `DOWNLOAD_GROUP_${pendingDelete.showName.replace(/[^a-zA-Z0-9_-]/g, "_")}`
            : undefined
        }
        onConfirm={() => {
          pendingDelete?.items.forEach((item) => void cancelDownload(item.id));
          setPendingDelete(null);
        }}
      />
    </main>
  );
};

const DownloadedLibraryCard: React.FC<{
  group: CompletedGroup;
  onOpen: () => void;
  onDelete: () => void;
}> = ({ group, onOpen, onDelete }) => {
  const tvMode = settingsStorage.isTvModeEnabled();

  const cardFocusKey = `DOWNLOAD_GROUP_${group.showName.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
  const deleteFocusKey = `${cardFocusKey}_DELETE`;

  const {
    ref: deleteRef,
    focused: deleteFocused,
    focusSelf: focusDelete,
  } = useFocusable({
    focusKey: deleteFocusKey,
    focusable: tvMode,
    onEnterPress: onDelete,
    onArrowPress: (direction) => {
      if (direction === "down") {
        focusCard();
        return false;
      }
      return true;
    },
    onFocus: (layout) => {
      layout.node.scrollIntoView({ behavior: "smooth", block: "nearest" });
    },
  });

  const {
    ref: cardRef,
    focused: cardFocused,
    focusSelf: focusCard,
  } = useFocusable({
    focusKey: cardFocusKey,
    focusable: tvMode,
    onEnterPress: onOpen,
    onArrowPress: (direction) => {
      if (direction === "up") {
        focusDelete();
        return false;
      }
      return true;
    },
    onFocus: (layout) => {
      layout.node.scrollIntoView({ behavior: "smooth", block: "nearest" });
    },
  });

  const [extractedThumb, setExtractedThumb] = useState<string | null>(null);
  const firstVideoPath = group.items[0]?.filePath;

  useEffect(() => {
    if (!group.poster && firstVideoPath) {
      void getDownloadedVideoThumbnail(firstVideoPath).then((thumb) => {
        if (thumb) setExtractedThumb(thumb);
      });
    }
  }, [group.poster, firstVideoPath]);

  const displayPoster = group.poster || extractedThumb;

  return (
    <article
      className={`download-library-card ${cardFocused ? "is-focused" : ""} ${deleteFocused ? "is-child-focused" : ""}`}
    >
      <div
        ref={cardRef as any}
        className={`download-library-poster ${cardFocused ? "tv-focus" : ""} ${deleteFocused ? "child-focused" : ""}`}
        data-artwork={displayPoster ? true : undefined}
        style={{ backgroundImage: displayPoster ? `url(${displayPoster})` : undefined }}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (!tvMode && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onOpen(); return; }
          if (
            e.key === "Delete" ||
            e.key === "Backspace" ||
            e.key === "x" ||
            e.key === "X"
          ) {
            e.preventDefault();
            e.stopPropagation();
            onDelete();
          }
        }}
        role="button"
        aria-label={`Play or open ${group.showName}`}
        tabIndex={tvMode ? -1 : 0}
      >
        {!displayPoster && <Download size={30} />}
        <span className="download-library-play" aria-hidden="true">
          <Play size={22} fill="currentColor" />
        </span>
      </div>

      <div className="download-library-copy">
        <h3 title={group.showName}>{group.showName}</h3>
        <p>
          {group.items.length > 1
            ? `${group.items.length} episodes · `
            : ""}
          {formatBytes(group.totalBytes)}
        </p>
      </div>

      <button
        ref={deleteRef as any}
        type="button"
        className={`download-library-delete ${deleteFocused ? "tv-focus focused" : ""}`}
        onClick={(event: React.MouseEvent) => {
          event.stopPropagation();
          onDelete();
        }}
        title={`Delete ${group.showName}`}
        aria-label={`Delete ${group.showName}`}
        tabIndex={tvMode ? -1 : 0}
      >
        <Trash2 size={18} />
      </button>
    </article>
  );
};
