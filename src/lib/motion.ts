import { useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

export const modes = { Off: 0, Fast: .45, Balanced: .72, Cinematic: 1.5 };
export type MotionMode = keyof typeof modes;

export function setMotion(mode: MotionMode) {
  const root = document.documentElement;
  root.dataset.motion = mode;
  root.style.setProperty("--motion", String(modes[mode]));
  localStorage.setItem("vegaMotion", mode);
}

export function motionTime(ms: number) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return 0;
  return ms * (modes[document.documentElement.dataset.motion as MotionMode] ?? 1);
}

const easing = "cubic-bezier(.2,.75,.2,1)";
const detailArt = ".content-hero-portrait-image, .content-hero-artwork";
const heroArt = ".hero-slide:not(.departing) .hero-poster, .hero-slide:not(.departing) .hero-background";

function artwork(node: Element | null) {
  if (!node) return;
  const rect = node.getBoundingClientRect();
  const image = node instanceof HTMLImageElement
    ? 'url(' + JSON.stringify(node.currentSrc || node.src) + ')'
    : getComputedStyle(node).backgroundImage;
  if (!rect.width || !rect.height || image === "none" || rect.bottom <= 0 || rect.top >= innerHeight) return;
  return { rect, image };
}

type Shot = NonNullable<ReturnType<typeof artwork>>;

function morph(from: Shot, to: DOMRect, duration: number) {
  const layer = document.createElement("div");
  layer.className = "motion-artwork";
  Object.assign(layer.style, {
    position: "fixed", pointerEvents: "none", zIndex: "490", top: "0", left: "0",
    backgroundImage: from.image, backgroundSize: "cover", backgroundPosition: "center",
  });
  layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);
  const frame = (r: DOMRect) => ({
    transform: "translate(" + r.left + "px," + r.top + "px)",
    width: r.width + "px", height: r.height + "px",
  });
  const animation = layer.animate([
    {...frame(from.rect), borderRadius: "16px", opacity: 1},
    {opacity: 1, offset: .52},
    {...frame(to), borderRadius: "8px", opacity: 0},
  ], { duration, easing });
  animation.onfinish = animation.oncancel = () => layer.remove();
  return () => animation.cancel();
}

// Wait for asynchronous metadata and restored library cards without delaying navigation.
function whenReady(find: () => Element | null, run: (rect: DOMRect) => () => void) {
  let cancel: (() => void) | undefined;
  const deadline = performance.now() + 1100;
  let frame = 0;
  const check = () => {
    const rect = find()?.getBoundingClientRect();
    if (rect?.width && rect.height && rect.bottom > 0 && rect.top < innerHeight) cancel = run(rect);
    else if (performance.now() < deadline) frame = requestAnimationFrame(check);
  };
  check();
  return () => { cancelAnimationFrame(frame); cancel?.(); };
}

export function RouteMotion() {
  const {pathname} = useLocation();
  const previous = useRef(pathname);
  const origin = useRef<{shot: Shot; link?: string; path: string} | null>(null);
  const detail = useRef<Shot | undefined>(undefined);
  useLayoutEffect(() => {
    const capture = (event: Event) => {
      if (!motionTime(1)) return;
      if (pathname.includes("/content/")) {
        const episode = event.target instanceof Element ? event.target.closest(".episode-play-area") : null;
        detail.current = artwork(episode?.querySelector("img") ?? null) ?? artwork(document.querySelector(detailArt));
        return;
      }
      if (!(event.target instanceof Element)) return;
      const card = event.target.closest<HTMLElement>(".post-card");
      const hero = event.target.closest(".hero-container");
      const shot = artwork(card?.querySelector(".post-image") ??
        hero?.querySelector(".hero-slide:not(.departing) .hero-poster") ?? hero?.querySelector(heroArt) ?? null);
      origin.current = shot ? {shot, link:card?.dataset.motionLink, path:pathname} : null;
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === "Escape" || e.key === "Backspace") capture(e);
    };
    document.addEventListener("click", capture, true);
    document.addEventListener("keydown", key, true);
    window.addEventListener("popstate", capture, true);
    return () => {
      document.removeEventListener("click", capture, true);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("popstate", capture, true);
    };
  }, [pathname]);

  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = pathname;
    if (old === pathname || !motionTime(1)) return;
    const source = origin.current;
    const shot = detail.current;
    const pane = document.querySelector(".layout-content");
    const page = pane?.animate([{opacity:.35, scale:".987"}, {opacity:1, scale:"1"}],
      {duration:motionTime(450), easing});
    let clean: (() => void) | undefined;
    if (pathname === "/player" && shot && old.includes("/content/")) {
      clean = morph(shot, new DOMRect(0,0,innerWidth,innerHeight), motionTime(700));
    } else if (pathname.includes("/content/") && source?.path === old) {
      clean = whenReady(() => document.querySelector(detailArt), r => morph(source.shot,r,motionTime(650)));
    } else if (old.includes("/content/") && source?.path === pathname && shot) {
      clean = whenReady(() => source.link
        ? document.querySelector('[data-motion-link="' + CSS.escape(source.link) + '"] .post-image')
        : document.querySelector(".hero-slide:not(.departing) .hero-poster") ?? document.querySelector(heroArt),
        r => morph(shot,r,motionTime(600)));
    }
    return () => { page?.cancel(); clean?.(); };
  }, [pathname]);
  return null;
}

export function useSlidingIndicator(selector: string, value: string) {
  const last = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const next = document.querySelector<HTMLElement>(selector);
    const before = last.current;
    last.current = next;
    if (!before?.isConnected || !next || next === before || !motionTime(1)) return;
    const a = before.parentElement!.getBoundingClientRect();
    const b = next.parentElement!.getBoundingClientRect();
    if (!b.width || !b.height) return;
    const animation = next.animate([
      {translate:(a.left+a.width/2-b.left-b.width/2)+"px "+(a.top-b.top)+"px", scale:(a.width/b.width)+" 1"},
      {translate:"0 0",scale:"1 1"},
    ], {duration:motionTime(400),easing});
    return () => animation.cancel();
  }, [selector, value]);
}
