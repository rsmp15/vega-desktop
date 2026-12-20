import { isVideoDownloadItem, useDownloadStore, type DownloadItem } from "./zustand/downloadStore";
import { toast } from "./zustand/toastStore";

const titleOf = (item: DownloadItem) => item.episodeName || item.showName || item.title;
type Kind = "queued" | "completed" | "failed";

/** Report state transitions, not progress ticks or historical downloads on launch. */
export function observeDownloadNotifications() {
  const pending = new Map<string, {kind: Kind; item: DownloadItem}>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    timer = undefined;
    const current = useDownloadStore.getState().downloads;
    const batches: Record<Kind, DownloadItem[]> = {queued: [], completed: [], failed: []};
    for (const [id, {kind, item}] of pending) {
      if (current[id]) batches[kind].push(item);
    }
    pending.clear();
    for (const kind of ["queued", "completed", "failed"] as const) {
      const items = batches[kind];
      if (items.length === 0) continue;
      const label = kind === "failed" ? "failed" : kind === "completed" ? "completed" : "queued";
      toast({
        type: kind === "completed" ? "success" : kind === "failed" ? "error" : "info",
        title: items.length === 1 ? "Download " + label : items.length + " downloads " + label,
        message: items.length === 1 ? titleOf(items[0]) : kind === "failed" ? "Open Downloads to retry." : "See Downloads for details.",
      });
    }
  };

  const stop = useDownloadStore.subscribe((state, previous) => {
    if (state.downloads === previous.downloads) return;
    for (const item of Object.values(state.downloads)) {
      if (!isVideoDownloadItem(item)) continue;
      const before = previous.downloads[item.id];
      if (before?.status === item.status) continue;
      if (before && item.status === "completed") pending.set(item.id, {kind: "completed", item});
      else if (before && item.status === "error") pending.set(item.id, {kind: "failed", item});
      else if (!before && (item.status === "queued" || item.status === "downloading"))
        pending.set(item.id, {kind: "queued", item});
    }
    if (pending.size && timer === undefined) timer = setTimeout(flush, 400);
  });

  return () => {
    stop();
    if (timer !== undefined) clearTimeout(timer);
    pending.clear();
  };
}
