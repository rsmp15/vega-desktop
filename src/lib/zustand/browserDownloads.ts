import { create } from "zustand";
import { toast } from "./toastStore";

type Transfer = {
  title: string;
  url: string;
  poster?: string;
  mp4: boolean;
  status: "ready" | "running" | "downloaded" | "failed";
  controller?: AbortController;
  fileName?: string;
};

// Provider URLs can expire and contain credentials. Never persist them.
export const useBrowserDownloads = create<Transfer[]>(() => []);
export function rememberLink(
  title: string,
  url: string,
  poster?: string,
  type = "",
) {
  if (!/^https?:\/\//i.test(url)) return;
  const mp4 = /^(video\/)?mp4$/i.test(type) || /\.mp4(?:[?#]|$)/i.test(url);
  useBrowserDownloads.setState(
    (previous) =>
      previous.some((item) => item.url === url)
        ? previous
        : [{ title, url, poster, mp4, status: "ready" as const }, ...previous],
    true,
  );
}

const picker = (
  window as Window & {
    showSaveFilePicker?: (options: {
      suggestedName: string;
    }) => Promise<FileSystemFileHandle>;
  }
).showSaveFilePicker?.bind(window);
export const canSaveFile = !!picker;

export async function saveBrowserFile(item: Transfer) {
  if (!picker || !item.mp4 || item.controller || item.status === "downloaded")
    return;
  const update = (patch: Partial<Transfer>) =>
    useBrowserDownloads.setState(
      (items) =>
        items.map((entry) =>
          entry.url === item.url ? { ...entry, ...patch } : entry,
        ),
      true,
    );
  const controller = new AbortController();
  const { signal } = controller;
  try {
    const filename = item.title.replace(/[<>:"/\\|?*]/g, "-").slice(0, 100);
    const handle = await picker({ suggestedName: filename + ".mp4" });
    if (
      useBrowserDownloads.getState().find((entry) => entry.url === item.url) !==
      item
    )
      return;
    update({ controller, status: "running" });
    const response = await fetch(item.url, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (
      response.status !== 200 ||
      !response.body ||
      !/^video\/mp4(?:;|$)/i.test(response.headers.get("content-type") || "")
    ) {
      await response.body?.cancel();
      throw Error("No direct MP4 file");
    }
    signal.throwIfAborted();
    const writer = await handle.createWritable();
    await response.body.pipeTo(writer, { signal });
    update({
      status: "downloaded",
      controller: undefined,
      fileName: handle.name,
    });
    toast({
      type: "success",
      title: "Download complete",
      message: handle.name,
    });
  } catch (error) {
    if (
      signal.aborted ||
      (error instanceof DOMException && error.name === "AbortError")
    ) {
      update({ status: "ready", controller: undefined });
      return;
    }
    update({ status: "failed", controller: undefined });
    toast({
      type: "error",
      title: "Could not save file",
      message: "Check the destination or open the source link directly.",
    });
  }
}
