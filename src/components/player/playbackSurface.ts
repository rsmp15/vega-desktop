import { useEffect, useMemo, useState, type RefObject } from "react";

type Surface = HTMLVideoElement | HTMLCanvasElement;

// Libmedia hides the React video anchor and mounts its own output beside it.
// A track change can replace that output without remounting the player.
export function usePlaybackSurface(anchor: RefObject<HTMLVideoElement | null>, engine: string) {
  const [output, setOutput] = useState<Surface | null>(null);
  useEffect(() => {
    const wrapper = anchor.current?.parentElement;
    if (!wrapper || engine !== "libmedia") {
      setOutput(anchor.current);
      return;
    }
    const sync = () => {
      const root = wrapper.querySelector(".libmedia-surface");
      const video = root?.querySelector<HTMLVideoElement>("video:not([hidden])");
      const canvas = root?.querySelector<HTMLCanvasElement>("canvas:not(.JASSUB):not([hidden])");
      setOutput(video ?? canvas ?? null);
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(wrapper, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    return () => observer.disconnect();
  }, [anchor, engine]);

  useEffect(() => () => {
    const pip = document.pictureInPictureElement;
    if (pip && (pip === output || mirrors.get(pip) === output)) {
      void document.exitPictureInPicture().catch(() => {});
    }
  }, [output]);
  return useMemo(() => ({ current: output }), [output]);
}

const mirrors = new WeakMap<Element, HTMLCanvasElement>();

export async function toggleBrowserPip(surface: Surface | null) {
  if (document.pictureInPictureElement) {
    await document.exitPictureInPicture();
    return;
  }
  if (!document.pictureInPictureEnabled || !surface) throw new Error("PiP unavailable");
  if (surface instanceof HTMLVideoElement) {
    await surface.requestPictureInPicture();
    return;
  }

  // Browser PiP requires a video. Mirror only the canvas frames, leaving audio
  // and playback ownership with Libmedia.
  const stream = surface.captureStream(30);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  mirrors.set(video, surface);
  const release = () => {
    stream.getTracks().forEach(track => track.stop());
    video.srcObject = null;
    mirrors.delete(video);
  };
  video.addEventListener("leavepictureinpicture", release, { once: true });
  const timeout = window.setTimeout(release, 3000);
  try {
    await video.play();
    if (!surface.isConnected) throw new Error("Player closed");
    await video.requestPictureInPicture();
  } catch (error) {
    release();
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}
