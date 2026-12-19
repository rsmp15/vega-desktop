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
      setOutgoing(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? undefined : last.current);
    }
    last.current = children;
  }, [children]);
  return (
    <div className="hero-track" aria-hidden="true">
      {outgoing && <div key={outgoing.key} className="hero-slide departing"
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
  const {
    post: shownPost,
    selectSlide,
    readyLinks,
  } = useHeroRotation(
    posts,
    provider?.value || "",
    hovered || carouselFocused || playFocusedState || !pageVisible || !inViewport || scrolling,
  );
  const isSaved = useWatchListStore(state => Boolean(fullWidth && shownPost && state.watchList.some(item => item.link === shownPost.link)));
  const addToLibrary = useWatchListStore(state => state.addItem);
  const [saveFailedFor, setSaveFailedFor] = React.useState<string>();
  const { data: meta, isLoading: metaLoading } = useHeroMetadata(
    shownPost?.link || "",
    provider?.value || "",
  );
  const heroArtwork = meta?.background || meta?.image || shownPost?.image;
  const setHomeAmbience = React.useContext(HomeAmbienceContext);
  React.useEffect(() => {
    if (!fullWidth || !setHomeAmbience || metaLoading) return;
    let current = true;
    // Keep the previous tint until the newly visible artwork has been sampled.
    // Stale image requests must not recolor the shell after a fast slide change.
    void prefetchArtworkPalette(heroArtwork).then(palette => {
      if (current) setHomeAmbience(palette?.["--artwork-accent"] ?? null);
    });
    return () => { current = false; };
  }, [fullWidth, heroArtwork, metaLoading, setHomeAmbience]);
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
  const displayTitle = meta?.name || meta?.title || shownPost.title;
  const previews = fullWidth ? [] : posts.filter(item => item.image && item.link !== shownPost.link).slice(0, 2);
  const readySlides = posts.flatMap((item, index) => readyLinks.includes(item.link) ? [{item, index}] : []);
  const moveSlide = (direction: number) => {
    if (readySlides.length < 2) return;
    const current = Math.max(0, readySlides.findIndex(({item}) => item.link === shownPost.link));
    selectSlide(readySlides[(current + direction + readySlides.length) % readySlides.length].index);
  };
  const dots = readySlides.length > 1 && <div className="hero-dots">
    {readySlides.map(({item, index}) => <button key={item.link} type="button"
      className={`hero-dot ${item.link === shownPost.link ? "active" : ""}`} aria-label={`Show ${item.title}`}
      aria-current={item.link === shownPost.link ? "true" : undefined} onClick={() => selectSlide(index)} />)}
  </div>;
  const description = meta?.description || meta?.plot || meta?.synopsis || "";
  const saveFeatured = () => {
    if (!provider?.value || useWatchListStore.getState().watchList.some(item => item.link === shownPost.link)) return;
    try {
      addToLibrary({title: displayTitle, poster: shownPost.image || "", link: shownPost.link, provider: provider.value});
      setSaveFailedFor(undefined);
    } catch {
      setSaveFailedFor(shownPost.link);
    }
  };

  return (
    <div className={fullWidth ? "feature-stage feature-stage-full" : "feature-stage"}>
    <div
      ref={heroRef}
      className="hero-container"
      role="region" aria-roledescription="carousel" aria-label="Featured titles"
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
            <h1 className="hero-title display-lg">{displayTitle}</h1>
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
            onClick={saveFeatured} aria-label={isSaved ? "Saved to Library" : "Save to Library"}
            aria-disabled={isSaved || undefined} title={isSaved ? "Saved to Library" : "Save to Library"}>
            {isSaved ? <LuCheck aria-hidden="true" size={21} /> : <LuPlus aria-hidden="true" size={21} />}
          </button>}
          {saveFailedFor === shownPost.link && <span className="hero-save-error" role="status">Could not save. Try again.</span>}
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
