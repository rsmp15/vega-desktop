import { forwardRef, useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";

// Keep menus under their triggers so spatial navigation and outside presses
// share the same boundary, even when the bottom bar wraps.
export const PlaybackMenu = forwardRef<HTMLDivElement, {
  label: string;
  className: string;
  children: ReactNode;
}>(function PlaybackMenu({ label, className, children }, ref) {
  const heading = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const panel = heading.current?.parentElement;
    if (!panel) return;
    const fit = () => {
      panel.style.translate = "none";
      const { left, right, bottom } = panel.getBoundingClientRect();
      const offset = Math.max(10 - left, Math.min(0, window.innerWidth - right - 10));
      panel.style.translate = offset + "px";
      panel.style.setProperty("--menu-space", Math.max(80, bottom - 16) + "px");
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  return (
    <div ref={ref} role="group" aria-label={label}
      className={"inline-menu playback-menu glass-pane " + className}
      onClick={event => event.stopPropagation()}>
      <div className="playback-menu-heading" ref={heading} aria-hidden="true">{label}</div>
      {children}
    </div>
  );
});
