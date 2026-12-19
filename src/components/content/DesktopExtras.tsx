import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTmdbStory, type TmdbStoryData } from "../../lib/hooks/useTmdbStory";
import { isWebBrowser } from "../../platform/deviceLayout";
import { openExternalUrl } from "../../platform/externalLinks";
import { isWindowsPlatform } from "../layout/WindowControls";
import "./DesktopExtras.css";

export function storyImage(path?: string, size = "w342") {
  return path?.startsWith("/") ? `https://image.tmdb.org/t/p/${size}${path}` : path;
}

type StoryIds = { imdbId?: string; tmdbId?: string | number; type?: string };

export function useDesktopDetails(info: StoryIds | null | undefined, tvMode: boolean) {
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 761px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 761px)");
    const update = () => setWide(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const desktop = !tvMode && (isWindowsPlatform() || (isWebBrowser() && wide));
  const { data } = useTmdbStory({
    enabled: desktop, imdbId: info?.imdbId, tmdbId: info?.tmdbId, type: info?.type,
  });
  return { desktop, story: desktop ? data : undefined };
}

interface ExtrasProps {
  story?: TmdbStoryData;
  year?: string | number;
  title: string;
  provider?: string;
  description?: string;
  runtime?: string;
  artwork?: string;
  trailer?: string;
}

export function DesktopExtras({story, title, year, provider, runtime, description, artwork, trailer}: ExtrasProps) {
  const navigate = useNavigate();
  const search = (name: string) => navigate("/search?q=" + encodeURIComponent(name));
  const clips = story?.trailers?.length ? story.trailers : [{
    id: "main", url: trailer || story?.trailerUrl, name: story?.trailerName,
    youtubeKey: story?.trailerKey, thumbnail: story?.trailerThumbnail,
  }];
  const videos = clips.filter(clip => clip.url || clip.youtubeKey);
  const facts = [
    ["Released", story?.releaseDate || year],
    ["Rated", story?.certification],
    ["Runtime", runtime || (story?.runtime && story.runtime + " min")],
    ["Region of Origin", story?.countries.join(", ")],
    ["Genres", story?.genres.join(", ")],
  ].filter(([, value]) => value);
  return <>
    {!!videos.length && <section><h2>Trailers</h2>
      <div className="cinema-strip">
        {videos.map(clip => <button className="cinema-trailer" key={clip.id}
          onClick={() => void openExternalUrl(clip.url || "https://www.youtube.com/watch?v=" + clip.youtubeKey)}>
          {(clip.thumbnail || artwork) && <img loading="lazy" src={clip.thumbnail || artwork} alt="" />}
          <span>▶　{clip.name || title}</span>
        </button>)}
      </div>
    </section>}
    {!!story?.relatedTitles?.length && <section><h2>Related</h2>
      <div className="cinema-strip">
        {story.relatedTitles.map(item => <button key={item.id} title={item.title} className="cinema-related"
          onClick={() => search(item.title)}>
          {item.image ? <img loading="lazy" src={storyImage(item.image)} alt={item.title} /> : item.title}
        </button>)}
      </div>
    </section>}
    {!!story?.cast.length && <section><h2>Cast &amp; Crew</h2>
      <div className="cinema-strip">
        {story.cast.map(person => <button key={person.id} className="cinema-person" onClick={() => search(person.name)}>
          {person.profilePath ? <img loading="lazy" src={storyImage(person.profilePath)} alt="" /> : <b>{person.name[0]}</b>}
          {person.name}<small>{person.character}</small>
        </button>)}
      </div>
    </section>}
    <footer className="cinema-info">
      {!!facts.length && <section><h2>Information</h2><dl>{facts.map(([key, value]) =>
        <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl></section>}
      <section>
        {story?.originalLanguage && <><h2>Languages</h2><dl><dt>Original Audio</dt><dd>{story.originalLanguage}</dd></dl></>}
        {provider && <><h2>How to Watch</h2><p>{provider}</p></>}
        {!!story?.creators.length && <><h2>{story.mediaType === "tv" ? "Created by" : "Directed by"}</h2><p>{story.creators.join(", ")}</p></>}
      </section>
      {description && <section><h2>About {title}</h2><p>{description}</p></section>}
    </footer>
  </>;
}
