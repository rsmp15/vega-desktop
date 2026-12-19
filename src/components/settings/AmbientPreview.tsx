import { useEffect, useRef, useState } from "react";
import { LuPause, LuPlay } from "react-icons/lu";
import type { AmbientConfig } from "../../lib/player/ambient";
import { AmbientBackground } from "../player/AmbientBackground";
import { FocusableButton } from "../layout/FocusableButton";
import "./AmbientPreview.css";

const width = 864;
const height = 360;

// A local, wide frame gives the renderer real pixels to sample without a stream.
function paintScene(ctx: CanvasRenderingContext2D, seconds: number) {
  const phase = seconds * Math.PI / 5;
  const warmth = (1 + Math.tanh(3 * Math.cos(phase))) / 2;
  const sun = 450 + 180 * Math.sin(phase);
  const horizon = 228;
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#142454");
  sky.addColorStop(.42, "#23a8c9");
  sky.addColorStop(.63, "#b9ffff");
  sky.addColorStop(1, "#1463ac");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  const dusk = ctx.createLinearGradient(0, 0, 0, height);
  dusk.addColorStop(0, "#603595");
  dusk.addColorStop(.38, "#ff626f");
  dusk.addColorStop(.63, "#ffc672");
  dusk.addColorStop(1, "#b32b67");
  ctx.globalAlpha = warmth;
  ctx.fillStyle = dusk;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = 1;

  const halo = ctx.createRadialGradient(sun, 149, 28, sun, 149, 210);
  halo.addColorStop(0, "#fff9cfbb");
  halo.addColorStop(1, "#ffe39e00");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#fffbe1";
  ctx.beginPath();
  ctx.arc(sun, 149, 37, 0, Math.PI * 2);
  ctx.fill();

  // Mountain silhouettes and their reflections.
  for (let layer = 0; layer < 3; layer++) {
    const ridge = new Path2D();
    ridge.moveTo(0, horizon);
    for (let x = 0; x <= width; x += 3) {
      const t = x + layer * 132 + seconds * (layer + 1);
      const slope = Math.abs(x - width / 2) / (width / 2);
      const y = 198 + 12 * layer - slope * (110 - 19 * layer +
        38 * Math.sin(t / 65) + 17 * Math.cos(t / 21) + 4 * Math.sin(t / 3));
      ridge.lineTo(x, y);
    }
    ridge.lineTo(width, horizon);
    ctx.fillStyle = ["#433d7199", "#272847cc", "#10182e"][layer];
    ctx.fill(ridge);
    ctx.save();
    ctx.translate(0, horizon * 1.62);
    ctx.scale(1, -.62);
    ctx.globalAlpha = .48;
    ctx.fill(ridge);
    ctx.restore();
  }
  for (let i = 0; i < 78; i++) {
    const wave = Math.sin(seconds * 2 + i * 17);
    ctx.fillStyle = i % 3 ? "#fff8d974" : "#fff8d928";
    ctx.fillRect(sun + wave * i * .56 - i / 3, horizon + i * 1.7, 8 + i * .65, 1.2);
  }
}

export function AmbientPreview({enabled, intensity, spread, responseMs}: AmbientConfig) {
  const frame = useRef<HTMLCanvasElement>(null);
  const time = useRef(0);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const canvas = frame.current!;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const ctx = frame.current?.getContext("2d");
    if (!ctx || !visible) return;
    paintScene(ctx, time.current);
    if (paused) return;
    let last = performance.now();
    let id: number;
    const animate = (now: number) => {
      if (now - last >= 1000 / 30) {
        time.current += Math.min(now - last, 80) / 1000;
        last = now;
        paintScene(ctx, time.current);
      }
      id = requestAnimationFrame(animate);
    };
    id = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(id);
  }, [visible, paused]);

  return (
    <figure className="ambient-preview">
      <figcaption>
        <span>Live preview</span>
        <FocusableButton className="ambient-preview-toggle" aria-label={paused ? "Play preview" : "Pause preview"}
          onClick={() => setPaused(value => !value)}>
          {paused ? <LuPlay size={16} /> : <LuPause size={16} />}
        </FocusableButton>
      </figcaption>
      <div className="ambient-screen">
        {enabled && visible && <AmbientBackground videoRef={frame} sourceKey="preview"
          cropped={false} zoomLevel={100} paused={false}
          intensity={intensity} spread={spread} responseMs={responseMs} />}
        <canvas ref={frame} width={width} height={height} aria-label="Mountain lake shifting between warm and cool light" />
      </div>
      <small>{enabled ? "Watch the light above and below the picture." : "Turn on ambient lighting to fill the black bars with color."}</small>
    </figure>
  );
}
