"use client";
import type Hls from "hls.js";
import { useCallback, useEffect, useRef, useState } from "react";

export type Engine = "hls.js" | "native" | "mp4";
export type Level = { index: number; height: number; kbps: number; label: string };
export type StreamStats = { engine: Engine; width: number; height: number; levelKbps: number | null; bandwidthKbps: number | null; bufferAhead: number; dropped: number; frames: number };

/**
 * Attaches the best source to a <video>: adaptive HLS through hls.js where the browser
 * supports Media Source, Safari's own HLS where it doesn't, and the original MP4 as a
 * last resort if the stream can't be played at all.
 */
export function useStream(videoRef: React.RefObject<HTMLVideoElement | null>, hlsUrl: string | null, mp4: string, onFatal: () => void) {
  const hls = useRef<Hls | null>(null);
  const [engine, setEngine] = useState<Engine>(hlsUrl ? "hls.js" : "mp4");
  const [levels, setLevels] = useState<Level[]>([]);
  const [chosen, setChosen] = useState(-1); // -1 is Auto
  const [playingLevel, setPlayingLevel] = useState(-1);
  const [attempt, setAttempt] = useState(0);
  const fatal = useRef(onFatal);
  useEffect(() => { fatal.current = onFatal; });

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    let cancelled = false;
    const fallBack = () => { setEngine("mp4"); setLevels([]); v.src = mp4; v.load(); };

    if (engine === "native") return; // Safari already has the stream.
    if (!hlsUrl || engine === "mp4") { if (v.src !== new URL(mp4, location.href).href) fallBack(); return; }

    void import("hls.js").then(({ default: Hls }) => {
      if (cancelled) return;
      if (!Hls.isSupported()) {
        if (v.canPlayType("application/vnd.apple.mpegurl")) { setEngine("native"); v.src = hlsUrl; v.load(); }
        else fallBack();
        return;
      }
      const h = new Hls({ capLevelToPlayerSize: true, maxBufferLength: 30, backBufferLength: 60, startLevel: -1 });
      hls.current = h;
      let mediaRecoveries = 0, networkRetries = 0;
      h.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
        // Name each level by its rung (720p...) rather than its exact height, which is smaller for widescreen films.
        setLevels(data.levels.map((l, index) => ({
          index, height: l.height, kbps: Math.round(l.bitrate / 1000),
          label: /\/(\d+p)\//.exec(l.uri)?.[1] ?? l.name ?? `${l.height}p`,
        })).sort((a, b) => b.height - a.height));
      });
      h.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => setPlayingLevel(data.level));
      h.on(Hls.Events.FRAG_LOADED, () => { networkRetries = 0; });
      h.on(Hls.Events.ERROR, (_e, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetries++ < 3) return void setTimeout(() => h.startLoad(), 1000 * networkRetries);
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveries++ < 2) return void h.recoverMediaError();
        h.destroy();
        hls.current = null;
        // A link that expired or a stream that broke: the original file still works.
        if (data.response?.code === 403 || data.type !== Hls.ErrorTypes.NETWORK_ERROR) fallBack();
        else fatal.current();
      });
      h.loadSource(hlsUrl);
      h.attachMedia(v);
    }).catch(() => { if (!cancelled) fallBack(); });

    return () => {
      cancelled = true;
      hls.current?.destroy();
      hls.current = null;
    };
  }, [videoRef, hlsUrl, mp4, engine, attempt]);

  const choose = useCallback((index: number) => {
    setChosen(index);
    // currentLevel flushes the buffer for an instant switch; -1 hands control back to the bandwidth estimate.
    if (hls.current) hls.current.currentLevel = index;
  }, []);

  const retry = () => {
    if (engine === "hls.js") setAttempt((n) => n + 1);
    else videoRef.current?.load();
  };

  const stats = (): StreamStats | null => {
    const v = videoRef.current;
    if (!v) return null;
    const q = v.getVideoPlaybackQuality?.();
    let ahead = 0;
    for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= v.currentTime && v.currentTime <= v.buffered.end(i)) ahead = v.buffered.end(i) - v.currentTime;
    const h = hls.current;
    const level = h && h.currentLevel >= 0 ? h.levels[h.currentLevel] : null;
    return {
      engine, width: v.videoWidth, height: v.videoHeight, bufferAhead: ahead,
      levelKbps: level ? Math.round(level.bitrate / 1000) : null,
      bandwidthKbps: h && Number.isFinite(h.bandwidthEstimate) ? Math.round(h.bandwidthEstimate / 1000) : null,
      dropped: q?.droppedVideoFrames ?? 0, frames: q?.totalVideoFrames ?? 0,
    };
  };

  const playingLabel = levels.find((l) => l.index === playingLevel)?.label ?? null;
  return { engine, levels, chosen, choose, playingLabel, retry, stats };
}
