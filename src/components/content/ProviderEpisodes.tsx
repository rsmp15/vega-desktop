import React, { useState } from "react";
import { EpisodePicker, type EpisodeChoice } from "./EpisodePicker";
import type { Link, EpisodeLink } from "../../lib/providers/types";
import { toChronologicalEpisodes } from "../../lib/utils/episodeProgress";
import { providerManager } from "../../lib/services/ProviderManager";
import { useQuery } from "@tanstack/react-query";
import { GlassDropdownMenu } from "../../components/liquid-glass/glass-dropdown-menu";
import type { Info as ProviderInfo } from "../../lib/providers/types";

export interface DownloadOrigin {
  provider: string;
  link: string;
  info: ProviderInfo;
  season: Link;
  rows: EpisodeLink[];
  type: string;
}

export function ProviderEpisodes({
  active,
  providers,
  title,
  onStart,
  ...props
}: Omit<React.ComponentProps<typeof EpisodePicker>, "onStart"> & {
  active: string;
  providers: { value: string; display_name: string }[];
  title: string;
  onStart: (choice: EpisodeChoice, origin?: DownloadOrigin) => void;
}) {
  const [provider, setProvider] = useState(active);
  const [link, setLink] = useState("");
  const [index, setIndex] = useState(-1);
  const alternate = provider !== active;
  const search = useQuery({
    queryKey: ["download-title", provider, title],
    enabled: alternate,
    retry: false,
    staleTime: 60000,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) =>
      providerManager.getSearchPosts({
        providerValue: provider,
        searchQuery: title,
        page: 1,
        signal,
      }),
  });
  const details = useQuery({
    queryKey: ["download-seasons", provider, link],
    enabled: !!link,
    retry: false,
    staleTime: 60000,
    refetchOnWindowFocus: false,
    queryFn: () => providerManager.getMetaData({ provider, link }),
  });
  const info = details.data;
  const season = info?.linkList?.[index];
  const url = season?.episodesLink;
  const list = useQuery({
    queryKey: ["download-episodes", provider, url],
    enabled: !!url,
    retry: false,
    staleTime: 60000,
    refetchOnWindowFocus: false,
    queryFn: () =>
      providerManager.getEpisodes({ url: url!, providerValue: provider }),
  });
  const { rows, type } = seasonRows(season ?? null, list.data, info?.type);
  const ordered = toChronologicalEpisodes(rows, season?.title || "");
  const origin =
    alternate && info && season && rows.length
      ? { provider, link, info, season, rows: ordered, type }
      : undefined;
  const step = !link ? search : !season ? details : list;
  const reset = () => {
    props.onReset?.();
    setIndex(-1);
  };
  const options = providers.map((p) => ({
    value: p.value,
    label: p.display_name || p.value,
  }));
  if (!options.some((p) => p.value === active))
    options.unshift({ value: active, label: active });
  return (
    <EpisodePicker
      {...props}
      movieTitle={props.movieTitle && (alternate ? info?.title || title : title)}
      onSubtitles={alternate ? undefined : props.onSubtitles}
      key={JSON.stringify([provider, link, index, !!origin])}
      providerFilter={
        <div>
          Source{" "}
          <GlassDropdownMenu
            label="Source"
            align="start"
            disabled={!!props.progress}
            value={provider}
            options={options}
            onChange={(value) => {
              if (value !== provider) {
                reset();
                setLink("");
                setProvider(value);
              }
            }}
          />
        </div>
      }
      providerDetails={
        alternate && (
          <fieldset disabled={!!props.progress} className="provider-choice">
            <label>
              Title
              <select
                value={link}
                onChange={(e) => {
                  reset();
                  setLink(e.target.value);
                }}
              >
                <option value="">Choose a title</option>
                {search.data?.map((post) => (
                  <option key={post.link} value={post.link}>
                    {post.title}
                  </option>
                ))}
              </select>
            </label>
            {link && (
              <label>
                {props.movieTitle ? "Version" : "Season"}
                <select
                  value={index}
                  onChange={(e) => {
                    props.onReset?.();
                    setIndex(Number(e.target.value));
                  }}
                >
                  <option value={-1}>{props.movieTitle ? "Choose a version" : "Choose a season"}</option>
                  {info?.linkList?.map((item, i) => (
                    <option key={i} value={i}>
                      {item.title || "Group " + (i + 1)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!origin && (
              <span role="status">
                {step.isFetching ? (
                  "Checking provider..."
                ) : step.isError ? (
                  <>
                    Lookup failed.{" "}
                    <button onClick={() => void step.refetch()}>Retry</button>
                  </>
                ) : !search.data?.length ? (
                  "No matching titles."
                ) : link && !info?.linkList?.length ? (
                  "No seasons available."
                ) : season ? (
                  "No episodes available."
                ) : null}
              </span>
            )}
          </fieldset>
        )
      }
      episodes={alternate ? ordered : props.episodes}
      lookup={
        alternate
          ? (ep, signal) =>
              providerManager.getStream({
                providerValue: provider,
                link: ep.link,
                type,
                isDownload: true,
                signal,
              })
          : props.lookup
      }
      onStart={(choice) => {
        if (!alternate || origin) onStart(choice, origin);
      }}
    />
  );
}

export const seasonRows = (
  season: Link | null,
  episodeList: EpisodeLink[] | undefined,
  fallbackType?: string,
) => ({
  rows: (season?.episodesLink
    ? episodeList || []
    : season?.directLinks || []) as EpisodeLink[],
  type: season?.episodesLink
    ? "series"
    : season?.directLinks?.[0]?.type || fallbackType || "movie",
});
