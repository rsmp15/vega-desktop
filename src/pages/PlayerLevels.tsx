import {useEffect, useRef, useState} from "react";
import {LuSun, LuVolume2, LuVolumeX} from "react-icons/lu";

type Side = "Brightness" | "Volume";
type Engine = {volume: number; setVolumeLevel: (value: number) => unknown};
const excluded = ".inline-menu, .inline-menu-container, .player-shortcuts-overlay, .player-shortcuts-dialog, .search-subtitles-modal, .search-subtitles-container, .player-episode-sidebar, .player-episode-sidebar-list, [data-prevent-wheel-volume], [role=dialog], input, select";
const blocked = (target: EventTarget | null) => target instanceof Element && target.closest(excluded);

export function PlayerLevels({engine, native}: {engine: {current: Engine}; native: boolean}) {
  const shade = useRef<HTMLDivElement>(null);
  const [meter, show] = useState<{side: Side; value: number}>();
  useEffect(() => {
    const page = shade.current!.parentElement!;
    let brightness = 100;
    let volume = engine.current.volume;
    let hide: number;
    let lastWheel = -Infinity;
    let wheelSide: Side = "Volume";
    let touch: {side: Side; y: number} | undefined;
    const sideAt = (x: number): Side => x < page.getBoundingClientRect().left + page.clientWidth / 2 ? "Brightness" : "Volume";
    function adjust(side: Side, delta: number) {
      const light = side === "Brightness";
      const raw = (light ? brightness : volume) + delta;
      const value = Math.max(light ? 5 : 0, Math.min(native && !light ? 200 : 100, raw));
      if (light) {
        brightness = value;
        shade.current!.style.opacity = String(1 - value / 100);
      } else {
        volume = value;
        void engine.current.setVolumeLevel(Math.round(value));
      }
      show({side, value: Math.round(value)});
      clearTimeout(hide);
      hide = window.setTimeout(() => show(undefined), 950);
    }
    function wheel(e: WheelEvent) {
      if (blocked(e.target) || e.ctrlKey || e.metaKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      if (e.timeStamp - lastWheel > 180) {
        wheelSide = e.deltaMode === 0 ? sideAt(e.clientX) : "Volume";
        volume = engine.current.volume;
      }
      lastWheel = e.timeStamp;
      adjust(wheelSide, e.deltaMode === 0 ? -e.deltaY / 5 : -Math.sign(e.deltaY) * 5);
    }
    function start(e: TouchEvent) {
      touch = undefined;
      if (blocked(e.target) || e.touches.length !== 2) return;
      const [a,b] = Array.from(e.touches);
      touch = {side: sideAt((a.clientX + b.clientX) / 2), y: (a.clientY + b.clientY) / 2};
      volume = engine.current.volume;
      e.preventDefault();
    }
    function move(e: TouchEvent) {
      if (!touch || e.touches.length !== 2) return;
      e.preventDefault();
      const y = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      if (touch.y !== y) adjust(touch.side, (touch.y - y) * 150 / page.clientHeight);
      touch.y = y;
    }
    function end() { touch = undefined; }
    page.addEventListener("wheel", wheel, {passive:false});
    page.addEventListener("touchstart", start, {passive:false});
    page.addEventListener("touchmove", move, {passive:false});
    page.addEventListener("touchend", end);
    page.addEventListener("touchcancel", end);
    return () => {
      clearTimeout(hide);
      page.removeEventListener("wheel", wheel);
      page.removeEventListener("touchstart", start);
      page.removeEventListener("touchmove", move);
      page.removeEventListener("touchend", end);
      page.removeEventListener("touchcancel", end);
    };
  }, [engine, native]);
  return <>
    <div ref={shade} className="player-shade" />
    {meter && <div key={meter.side} className="level-hud" role="meter" aria-label={meter.side}
      aria-valuenow={meter.value} aria-valuemax={native && meter.side === "Volume" ? 200 : 100}>
      <div className="level-track">
        <span style={{height: Math.min(100, meter.value) + "%"}} />
        {meter.side === "Brightness" ? <LuSun/> : meter.value ? <LuVolume2/> : <LuVolumeX/>}
      </div>
      {meter.value}%
    </div>}
  </>;
}
