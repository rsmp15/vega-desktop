import { useState } from "react";
import { LuDownload, LuExternalLink } from "react-icons/lu";
import {
  useBrowserDownloads,
  canSaveFile,
  saveBrowserFile,
} from "../lib/zustand/browserDownloads";
import {
  DownloadsHeader,
  DownloadSummary,
  TransferTabs,
} from "./DownloadControls";
import "./DownloadsPage.css";
import "./DownloadsReference.css";

export function BrowserDownloads() {
  const links = useBrowserDownloads();
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("ready");
  const counts = {
    completed: links.filter((item) => item.status === "downloaded").length,
    failed: links.filter((item) => item.status === "failed").length,
    inProgress: links.filter((item) => item.status === "running").length,
  };
  const visible = links.filter(
    (item) =>
      (item.status === tab || (tab === "ready" && item.status === "failed")) &&
      item.title.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <main className="downloads-page downloads-reference browser-downloads">
      <DownloadsHeader search={search} setSearch={setSearch} />
      <DownloadSummary counts={counts} />
      <TransferTabs tab={tab} setTab={setTab} showReady />
      <div key={tab} className="downloads-content">
        {!visible.length && (
          <section className="browser-download-empty">
            <LuDownload size={32} aria-hidden />
            <h2>
              {search.trim()
                ? "No matching downloads"
                : tab === "running"
                  ? "No downloads in progress"
                  : tab === "downloaded"
                    ? "No files saved this session"
                    : "No links ready"}
            </h2>
            {!search.trim() && tab === "ready" && (
              <p>
                Choose Download on a movie or Download episodes on a series to
                see the links here.
              </p>
            )}
          </section>
        )}
        {!!visible.length && (
          <div className="download-library-grid">
            {visible.map((item) => (
              <article key={item.url} className="download-library-card">
                <a
                  className="download-library-poster"
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={"Open source for " + item.title}
                >
                  {item.poster ? (
                    <img src={item.poster} alt="" loading="lazy" />
                  ) : (
                    <LuExternalLink size={26} />
                  )}
                </a>
                <h2 title={item.title}>{item.title}</h2>
                {item.status === "running" ? (
                  <button onClick={() => item.controller?.abort()}>
                    Cancel
                  </button>
                ) : item.status === "downloaded" ? (
                  <small>{item.fileName}</small>
                ) : (
                  <div className="browser-file-actions">
                    {canSaveFile && item.mp4 && (
                      <button onClick={() => void saveBrowserFile(item)}>
                        {item.status === "failed" ? "Retry" : "Save MP4"}
                      </button>
                    )}
                    <a href={item.url} target="_blank" rel="noreferrer">
                      Open link
                    </a>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
        <p className="browser-download-note">
          {canSaveFile ? "Vega tracks direct MP4 saves in this tab. " : ""}Files
          opened by link are managed by your browser. Refreshing clears this
          list.
        </p>
      </div>
    </main>
  );
}
