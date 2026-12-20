import {isWebBrowser} from "../../platform/deviceLayout";
import {BlurredBackdrop} from "./BlurredBackdrop";
import {useHeroActivity} from "../../lib/hooks/useHeroActivity";
import React from "react";
import { LuCheck, LuChevronLeft, LuChevronRight, LuPlay as Play, LuPlus } from "react-icons/lu";
import {
  isPosterLikeArtwork,
  useHeroMetadata,
  useHeroRotation,
} from "../../lib/hooks/useHomePageData";
import { prefetchArtworkPalette, useArtworkPalette } from "../../lib/hooks/useArtworkPalette";
import { useNavigate } from "react-router-dom";
import useContentStore from "../../lib/zustand/contentStore";
import useWatchListStore from "../../lib/zustand/watchListStore";
import { useFocusable } from "@noriginmedia/norigin-spatial-navigation-react";
import { settingsStorage } from "../../lib/storage";
import { Skeleton } from "../ui/skeleton";
import type { Post } from "../../lib/providers/types";
import { HomeAmbienceContext } from "../layout/HomeAmbienceContext";
import { toast } from "../../lib/zustand/toastStore";
import "./Hero.css";

interface HeroProps {
  /** Heroes to rotate through; empty shows the loading skeleton. */
  posts: Post[];
  fullWidth?: boolean;
}

const usePageVisible = () => {
  const [visible, setVisible] = React.useState(
    () => document.visibilityState === "visible",
  );
  React.useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
};

// Retain only the outgoing artwork during the slide. Play and the dots keep focus.
function SlideArtwork({ children }: { children: React.ReactElement }) {
  const last = React.useRef(children);
  const [outgoing, setOutgoing] = React.useState<React.ReactElement>();
  React.useLayoutEffect(() => {
    if (last.current.key !== children.key) {
      setOutgoing(document.documentElement.dataset.motion === "Off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? undefined : last.current);
    }
    last.current = children;
  }, [children]);
  return (
    <div className="hero-track" aria-hidden="true">
      {outgoing && <div key={`outgoing-${outgoing.key}`} className="hero-slide departing"
        onAnimationEnd={event => { if (event.target === event.currentTarget) setOutgoing(undefined); }}>
        {outgoing}
      </div>}
      <div key={children.key} className={outgoing ? "hero-slide arriving" : "hero-slide"}>{children}</div>
    </div>
  );
}

export const Hero: React.FC<HeroProps> = ({ posts, fullWidth = false }) => {
  const heroRef = React.useRef<HTMLDivElement>(null);
  const {inViewport, scrolling} = useHeroActivity(heroRef);
  const navigate = useNavigate();
  const { provider } = useContentStore();
  const tvMode = settingsStorage.isTvModeEnabled();
  const pageVisible = usePageVisible();
  const [hovered, setHovered] = React.useState(false);
  const [carouselFocused, setCarouselFocused] = React.useState(false);
  const [playFocusedState, setPlayFocusedState] = React.useState(false);
  const dragRef = React.useRef<{ id: number; x: number; y: number; horizontal: boolean } | null>(null);
  const touchPair = React.useRef<{starts: React.Touch[]; dx: number} | null>(null);
  const [pointerHeld, setPointerHeld] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const stopDrag = (pointerId: number) => {
    if (dragRef.current?.id !== pointerId) return;
    dragRef.current = null;
    setPointerHeld(false);
    setIsDragging(false);
  };
  const {
    post: shownPost,
    direction: slideDirection,
    selectSlide,
    readyLinks,
  } = useHeroRotation(
    posts,
    provider?.value || "",
    hovered || pointerHeld || carouselFocused || playFocusedState || !pageVisible || !inViewport || scrolling,
  );
  const isSaved = useWatchListStore(state => Boolean(fullWidth && shownPost && state.watchList.some(item => item.link === shownPost.link)));
  const addToLibrary = useWatchListStore(state => state.addItem);
  const { data: meta, isLoading: metaLoading } = useHeroMetadata(
    shownPost?.link || "",
    provider?.value || "",
  );
  const heroArtwork = meta?.background || meta?.image || shownPost?.image;
  const setHomeAmbience = React.useContext(HomeAmbienceContext);
  React.useEffect(() => {
    if (tvMode || (!fullWidth && !isWebBrowser()) || !setHomeAmbience || metaLoading) return;
    let current = true;
    // Keep the previous tint until the newly visible artwork has been sampled.
    // Stale image requests must not recolor the shell after a fast slide change.
    void prefetchArtworkPalette(heroArtwork).then(palette => {
      if (current) setHomeAmbience(palette?.["--artwork-accent"] ?? null);
    });
    return () => { current = false; };
  }, [fullWidth, heroArtwork, metaLoading, setHomeAmbience, tvMode]);
  // Posters and small images are shown blurred with the poster beside them,
  // instead of stretched sharp across the hero.
  const [artworkSize, setArtworkSize] = React.useState<{
    url: string;
    posterLike: boolean;
    image: HTMLImageElement;
  }>();
  React.useEffect(() => {
    if (!heroArtwork) return;
    let active = true;
    const image = new window.Image();
    image.decoding = "async";
    image.onload = async () => {
      await image.decode().catch(() => undefined);
      if (!active) return;
      setArtworkSize({
        url: heroArtwork,
        image,
        posterLike: isPosterLikeArtwork(image.naturalWidth, image.naturalHeight),
      });
    };
    image.onerror = () => setArtworkSize({ url: heroArtwork, image, posterLike: false });
    image.src = heroArtwork;
    return () => {
      active = false;
      image.onload = null;
      image.onerror = null;
    };
  }, [heroArtwork]);
  const posterLike =
    artworkSize?.url === heroArtwork && artworkSize?.posterLike === true;
  const artworkPaletteStyle = useArtworkPalette(heroArtwork);
  const heroButtonStyle = {
    "--primary": "#ffffff",
    "--on-primary": "#171717",
    ...artworkPaletteStyle,
  } as React.CSSProperties;

  React.useEffect(() => {
    if (shownPost?.image && settingsStorage.isInfoPageDynamicThemeEnabled()) {
      void prefetchArtworkPalette(shownPost.image);
    }
  }, [shownPost?.image]);

  const handlePlayClick = () => {
    if (shownPost) {
      const params = new URLSearchParams();
      if (provider?.value) params.set("provider", provider.value);
      if (shownPost.image) params.set("poster", shownPost.image);
      navigate(
        `/content/${encodeURIComponent(shownPost.link)}?${params.toString()}`,
      );
    }
  };

  const { ref: playRef, focused: playFocused } = useFocusable({
    focusable: tvMode && !!shownPost,
    onEnterPress: handlePlayClick,
    onFocus: (layout) => {
      layout.node.scrollIntoView({ behavior: "smooth", block: "nearest" });
    },
  });

  // The rotation pauses while the TV focus is on Play.
  React.useEffect(() => setPlayFocusedState(playFocused), [playFocused]);

  const readySlides = React.useMemo(() => posts.flatMap((item, index) =>
    readyLinks.includes(item.link) ? [{item, index}] : []), [posts, readyLinks]);
  const moveSlide = React.useCallback((direction: number) => {
    if (!shownPost || readySlides.length < 2) return;
    const current = Math.max(0, readySlides.findIndex(({item}) => item.link === shownPost.link));
    selectSlide(readySlides[(current + direction + readySlides.length) % readySlides.length].index, direction);
  }, [readySlides, selectSlide, shownPost]);
  const canDrag = !tvMode && readySlides.length > 1;
  const swipe = React.useRef({last: 0, distance: 0, direction: 0, fired: 0, speed: 0});
  React.useEffect(() => {
    const hero = heroRef.current;
    if (!hero || !canDrag || !shownPost) return;
    // Precision touchpads emit a burst of wheel events, including momentum after release.
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || dragRef.current ||
          Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 1.3) return;
      event.preventDefault();
      const gesture = swipe.current;
      const now = performance.now();
      const dx = event.deltaX * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? hero.clientWidth : 1);
      const speed = Math.abs(dx);
      // A fresh push can start before the previous momentum events have stopped.
      const renewed = now - gesture.fired > 120 && speed >= 12 && speed > gesture.speed * 2;
      if (now - gesture.last > 100 || renewed || Math.sign(dx) !== gesture.direction) {
        gesture.distance = 0;
        gesture.direction = Math.sign(dx);
      }
      gesture.speed = speed;
      gesture.last = now;
      if (gesture.distance >= 60) return;
      gesture.distance += speed;
      if (gesture.distance < 60) return;
      gesture.fired = now;
      moveSlide(gesture.direction);
    };
    hero.addEventListener("wheel", onWheel, {passive: false});
    return () => hero.removeEventListener("wheel", onWheel);
  }, [canDrag, metaLoading, moveSlide, shownPost]);

  if (!shownPost || metaLoading) {
    return (
      <div className={fullWidth ? "feature-stage feature-stage-full" : "feature-stage"}>
      <div ref={heroRef} className="hero-container skeleton">
        {shownPost ? (
          <div
            className="hero-background"
            style={{ backgroundImage: `url(${shownPost.image})` }}
          />
        ) : (
          <Skeleton className="hero-skeleton-bg" />
        )}
        <div className="hero-vignette" />
        <div className="hero-content">
          <Skeleton className="hero-skeleton-title" />
          <Skeleton className="hero-skeleton-copy hero-skeleton-copy-wide" />
          <Skeleton className="hero-skeleton-copy" />
          <Skeleton className="hero-skeleton-button" />
        </div>
      </div>
      </div>
    );
  }

  // Prefer enriched artwork when requested, then provider metadata and the post.
  const bgImage = meta?.background || meta?.image || shownPost.image;
  // Use logo if available, otherwise just text
  const logoUrl = meta?.logo;
  const slideIndex = posts.findIndex(item => item.link === shownPost.link);
  const titleStyle = ["editorial", "poster", "geometric", "classic"][Math.max(0, slideIndex) % 4];
  const displayTitle = meta?.name || meta?.title || shownPost.title;
  const previews = fullWidth ? [] : posts.filter(item => item.image && item.link !== shownPost.link).slice(0, 2);
  const dots = readySlides.length > 1 && <div className="hero-dots">
    {readySlides.map(({item, index}) => <button key={item.link} type="button"
      className={`hero-dot ${item.link === shownPost.link ? "active" : ""}`} aria-label={`Show ${item.title}`}
      aria-current={item.link === shownPost.link ? "true" : undefined}
      onKeyDown={event => {
        if (tvMode || event.key !== "Enter") return;
        event.preventDefault();
        event.stopPropagation();
        selectSlide(index);
      }}
      onClick={() => selectSlide(index)} />)}
  </div>;
  const description = meta?.description || meta?.plot || meta?.synopsis || "";
  const saveFeatured = () => {
    if (!provider?.value) return;
    try {
      if (isSaved) {
        useWatchListStore.getState().removeItem(shownPost.link);
        toast({type: "success", title: "Removed from Library", message: displayTitle});
        return;
      }
      addToLibrary({title: displayTitle, poster: shownPost.image || "", link: shownPost.link, provider: provider.value});
      toast({type: "success", title: "Saved to Library", message: displayTitle});
    } catch {
      toast({type: "error", title: isSaved ? "Could not remove from Library" : "Could not save to Library", message: "Try again."});
    }
  };

  return (
    <div className={fullWidth ? "feature-stage feature-stage-full" : "feature-stage"}>
    <div
      ref={heroRef}
      className="hero-container"
      role="region" aria-roledescription="carousel" aria-label="Featured titles"
      data-hero-draggable={canDrag || undefined}
      data-slide-direction={slideDirection < 0 ? "right" : "left"}
      data-hero-dragging={isDragging || undefined}
      onDragStart={canDrag ? event => {
        if (event.target instanceof HTMLImageElement) event.preventDefault();
      } : undefined}
      onTouchStart={canDrag ? event => {
        if (event.touches.length < 2) return;
        // A second contact can cancel the primary pointer. Track both touches instead.
        if (dragRef.current) stopDrag(dragRef.current.id);
        touchPair.current = event.touches.length === 2
          ? {starts: Array.from(event.touches), dx: 0} : null;
        setPointerHeld(!!touchPair.current);
      } : undefined}
      onTouchMove={event => {
        const pair = touchPair.current;
        if (!pair || event.touches.length !== 2) return;
        const deltas = Array.from(event.touches, touch => {
          const start = pair.starts.find(item => item.identifier === touch.identifier);
          if (!start) return 0;
          const dx = touch.clientX - start.clientX;
          return Math.abs(dx) > Math.abs(touch.clientY - start.clientY) * 1.2 ? dx : 0;
        });
        // Both fingers must travel horizontally together. Leave pinch and scroll alone.
        pair.dx = deltas[0] * deltas[1] > 0
          ? Math.sign(deltas[0]) * Math.min(...deltas.map(Math.abs)) : 0;
      }}
      onTouchEnd={() => {
        const pair = touchPair.current;
        if (!pair) return;
        touchPair.current = null;
        setPointerHeld(false);
        if (canDrag && Math.abs(pair.dx) >= 60) moveSlide(pair.dx < 0 ? 1 : -1);
      }}
      onTouchCancel={() => {
        touchPair.current = null;
        setPointerHeld(false);
      }}
      onPointerDown={canDrag ? event => {
        if (!event.isPrimary || event.button !== 0 || dragRef.current) return;
        if (event.target instanceof Element && event.target.closest(
          "button, a, input, select, textarea, [role='button'], [contenteditable='true']",
        )) return;
        dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, horizontal: false };
        event.currentTarget.setPointerCapture(event.pointerId);
        setPointerHeld(true);
      } : undefined}
      onPointerMove={canDrag ? event => {
        const drag = dragRef.current;
        if (!drag || drag.id !== event.pointerId || drag.horizontal) return;
        const x = Math.abs(event.clientX - drag.x);
        const y = Math.abs(event.clientY - drag.y);
        if (y >= 12 && y > x) {
          stopDrag(event.pointerId);
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        } else if (x >= 10 && x > y * 1.2) {
          drag.horizontal = true;
          setIsDragging(true);
        }
      } : undefined}
      onPointerUp={canDrag ? event => {
        const drag = dragRef.current;
        if (!drag || drag.id !== event.pointerId) return;
        const x = event.clientX - drag.x;
        const y = event.clientY - drag.y;
        const threshold = Math.min(96, Math.max(48, event.currentTarget.clientWidth * 0.08));
        stopDrag(event.pointerId);
        if (Math.abs(x) >= threshold && Math.abs(x) > Math.abs(y) * 1.2) {
          moveSlide(x < 0 ? 1 : -1);
        }
      } : undefined}
      onPointerCancel={event => stopDrag(event.pointerId)}
      onLostPointerCapture={event => stopDrag(event.pointerId)}
      onMouseEnter={fullWidth ? () => setHovered(true) : undefined}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={fullWidth ? () => setCarouselFocused(true) : undefined}
      onBlurCapture={fullWidth ? event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setCarouselFocused(false);
      } : undefined}
      onKeyDown={fullWidth ? event => {
        if (readySlides.length < 2 || event.ctrlKey || event.altKey || event.metaKey) return;
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          moveSlide(event.key === "ArrowLeft" ? -1 : 1);
        }
      } : undefined}
    >
      <SlideArtwork>
      <React.Fragment key={shownPost.link}>
      <div
        key={bgImage}
        className={`hero-background ${posterLike ? "poster-like" : ""}`}
        style={{ backgroundImage: posterLike ? undefined : `url(${bgImage})` }}
      >
        {posterLike && artworkSize?.image && <BlurredBackdrop image={artworkSize.image}
          active={inViewport && pageVisible && !scrolling} />}
      </div>
      <div className="hero-vignette" />
      {posterLike && (
        <img
          key={`poster-${bgImage}`}
          src={bgImage}
          alt=""
          className="hero-poster"
          decoding="async"
        />
      )}

      </React.Fragment>
      </SlideArtwork>
      <div className="hero-content">
        <div key={shownPost.link} className="hero-slide-copy">
          {logoUrl ? (
            <img src={logoUrl} alt={displayTitle} className="hero-logo" />
          ) : (
            <h1 className="hero-title display-lg" data-typeface={titleStyle}>{displayTitle}</h1>
          )}

          {description && (
            <p className="hero-description body-lg">{description}</p>
          )}
        </div>

        <div className="hero-actions">
          <button
            onMouseEnter={fullWidth ? undefined : () => setHovered(true)}
            onMouseLeave={fullWidth ? undefined : () => setHovered(false)}
            ref={playRef}
            className={`btn-play ${playFocused ? "tv-focus" : ""}`}
            style={heroButtonStyle}
            onClick={handlePlayClick}
          >
            <Play size={18} fill="currentColor" />
            <span>Play</span>
          </button>
          {fullWidth && provider?.value && <button type="button" className="hero-save"
            onClick={saveFeatured} aria-label={isSaved ? "Remove from Library" : "Save to Library"}
            aria-pressed={isSaved} title={isSaved ? "Remove from Library" : "Save to Library"}>
            {isSaved ? <LuCheck aria-hidden="true" size={21} /> : <LuPlus aria-hidden="true" size={21} />}
          </button>}
        </div>

        {!fullWidth && dots}
      </div>
      {fullWidth && readySlides.length > 1 && <>
        <button type="button" className="hero-step hero-step-prev" aria-label="Previous featured title" onClick={() => moveSlide(-1)}>
          <LuChevronLeft aria-hidden="true" size={22} />
        </button>
        <button type="button" className="hero-step hero-step-next" aria-label="Next featured title" onClick={() => moveSlide(1)}>
          <LuChevronRight aria-hidden="true" size={22} />
        </button>
        {dots}
      </>}
    </div>
    {!tvMode && previews.length === 2 && previews.map(item => (
      <button className="feature-preview" key={item.link} onClick={() => {
        const params = new URLSearchParams({ provider: provider?.value || "", poster: item.image });
        navigate("/content/" + encodeURIComponent(item.link) + "?" + params);
      }}>
        <img loading="lazy" src={item.image} alt="" />
        <span>{item.title}</span>
      </button>
    ))}
    </div>
  );
};
