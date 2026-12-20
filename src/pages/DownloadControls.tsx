import { useState, useEffect, useRef } from "react";
import { Tabs } from "@heroui/react/tabs";
import {
  LuCircleAlert as AlertCircle,
  LuCircleCheck as CheckCircle,
  LuClock3 as Clock,
  LuSearch as Search,
  LuX as X,
} from "react-icons/lu";

export function DownloadsHeader({
  search,
  setSearch,
}: {
  search: string;
  setSearch: (query: string) => void;
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (searchOpen) searchInput.current?.focus();
  }, [searchOpen]);

  return (
    <>
      {" "}
      <header className="downloads-reference-bar">
        <h1>Recently Added</h1>
        <button
          ref={searchButton}
          className="downloads-reference-icon"
          type="button"
          aria-expanded={searchOpen}
          aria-label={
            searchOpen ? "Close downloads search" : "Search downloads"
          }
          onClick={() => {
            setSearchOpen(!searchOpen);
            if (searchOpen) setSearch("");
          }}
        >
          {searchOpen ? <X size={20} /> : <Search size={20} />}
        </button>
      </header>
      {searchOpen && (
        <div className="downloads-reference-search">
          <input
            ref={searchInput}
            type="search"
            aria-label="Filter downloads"
            placeholder="Search downloads"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setSearch("");
                setSearchOpen(false);
                searchButton.current?.focus();
              }
            }}
          />
        </div>
      )}
    </>
  );
}

export function DownloadSummary({
  counts,
}: {
  counts: { completed: number; failed: number; inProgress: number };
}) {
  return (
    <div
      className="download-summary"
      role="status"
      aria-label="Download summary"
    >
      <span className="download-summary-count is-complete">
        <CheckCircle size={15} aria-hidden="true" /> Completed{" "}
        <strong>{counts.completed}</strong>
      </span>
      <span className="download-summary-count is-failed">
        <AlertCircle size={15} aria-hidden="true" /> Failed{" "}
        <strong>{counts.failed}</strong>
      </span>
      <span
        className="download-summary-count is-in-progress"
        title="Includes downloading, queued, and paused files"
      >
        <Clock size={15} aria-hidden="true" /> In progress{" "}
        <strong>{counts.inProgress}</strong>
      </span>
    </div>
  );
}

export function TransferTabs({
  tab,
  setTab,
  showReady = false,
}: {
  tab: string;
  setTab: (tab: string) => void;
  showReady?: boolean;
}) {
  return (
    <Tabs
      className="transfer-tabs"
      selectedKey={tab}
      onSelectionChange={(key) => setTab(String(key))}
    >
      <Tabs.ListContainer>
        <Tabs.List aria-label="Downloads">
          {showReady && (
            <Tabs.Tab id="ready">
              Ready links
              <Tabs.Indicator />
            </Tabs.Tab>
          )}
          <Tabs.Tab id="running">
            Running
            <Tabs.Indicator />
          </Tabs.Tab>
          <Tabs.Tab id="downloaded">
            Downloaded
            <Tabs.Indicator />
          </Tabs.Tab>
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  );
}
