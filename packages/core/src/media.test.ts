import { describe, expect, it } from "vitest";
import {
  buildThumbnailVtt, capPlaylist, cueAt, estimateBytes, parseBlackdetect, parseProgress, parseThumbnailVtt,
  parseVttTime, pickLadder, srtToVtt, subtitleLanguage, suggestMarkers, vttTime,
} from "./media";

describe("pickLadder", () => {
  it("gives a 1080p 16:9 source the top three rungs", () => {
    expect(pickLadder({ width: 1920, height: 1080 }).map((r) => `${r.width}x${r.height}`)).toEqual(["1280x720", "960x540", "640x360"]);
  });
  it("never upscales a small source", () => {
    const l = pickLadder({ width: 640, height: 480 });
    expect(l.map((r) => r.name)).toEqual(["360p", "240p"]);
    expect(Math.max(...l.map((r) => r.height))).toBeLessThanOrEqual(480);
  });
  it("keeps the full width of a scope film and cuts its bitrate", () => {
    const [top] = pickLadder({ width: 1920, height: 804 });
    expect(top.width).toBe(1280);
    expect(top.height).toBe(536);
    expect(top.videoKbps).toBeLessThan(3000);
  });
  it("narrows a 4:3 film instead of stretching it", () => {
    const [top] = pickLadder({ width: 960, height: 720 });
    expect([top.width, top.height]).toEqual([960, 720]);
  });
  it("always yields even sizes and at least one rung", () => {
    for (const [w, h] of [[427, 240], [321, 240], [100, 75], [3840, 1608]]) {
      const l = pickLadder({ width: w, height: h });
      expect(l.length).toBeGreaterThan(0);
      for (const r of l) expect(r.width % 2 + r.height % 2).toBe(0);
    }
  });
  it("estimates size from bitrate and length", () => {
    expect(estimateBytes(pickLadder({ width: 1920, height: 1080 }), 60)).toBeGreaterThan(30_000_000);
  });
});

describe("ffmpeg logs", () => {
  it("reads progress", () => {
    expect(parseProgress("frame=10\nout_time_us=12500000\nprogress=continue\n")).toEqual({ seconds: 12.5, done: false });
    expect(parseProgress("out_time_us=N/A\nprogress=end").done).toBe(true);
  });
  it("reads blackdetect", () => {
    const log = "[blackdetect @ 0x1] black_start:0 black_end:1.5 black_duration:1.5\n[blackdetect @ 0x1] black_start:42.04 black_end:43.2 black_duration:1.16";
    expect(parseBlackdetect(log)).toEqual([{ start: 0, end: 1.5 }, { start: 42.04, end: 43.2 }]);
  });
});

describe("suggestMarkers", () => {
  it("finds the end of the titles and the start of the credits", () => {
    const m = suggestMarkers([{ start: 0, end: 2 }, { start: 30, end: 31 }, { start: 95, end: 96.5 }, { start: 600, end: 600.2 }, { start: 820, end: 822 }, { start: 860, end: 861 }], 900);
    expect(m).toEqual({ introStart: 0, introEnd: 96.5, creditsStart: 820 });
  });
  it("skips the intro on short films and ignores flickers", () => {
    expect(suggestMarkers([{ start: 30, end: 31 }, { start: 200, end: 200.1 }], 263)).toEqual({ introStart: null, introEnd: null, creditsStart: null });
  });
  it("returns nothing for a film without fades", () => {
    expect(suggestMarkers([], 5000)).toEqual({ introStart: null, introEnd: null, creditsStart: null });
  });
});

describe("WebVTT", () => {
  it("formats and parses times", () => {
    expect(vttTime(3723.456)).toBe("01:02:03.456");
    expect(parseVttTime("01:02:03.456")).toBeCloseTo(3723.456);
    expect(parseVttTime("02:03,5")).toBe(123.5);
  });
  it("converts SubRip", () => {
    const vtt = srtToVtt("﻿1\r\n00:00:01,000 --> 00:00:02,500\r\nHello\r\n");
    expect(vtt).toBe("WEBVTT\n\n1\n00:00:01.000 --> 00:00:02.500\nHello\n");
  });
  it("round-trips a thumbnail sprite map", () => {
    const vtt = buildThumbnailVtt({ interval: 5, columns: 2, rows: 2, width: 160, height: 90, count: 6, sheet: (i) => `s-${i}.jpg` }, 27);
    const cues = parseThumbnailVtt(vtt, "https://x.test/m/abc/thumbs.vtt");
    expect(cues).toHaveLength(6);
    expect(cues[3]).toMatchObject({ start: 15, end: 20, x: 160, y: 90, url: "https://x.test/m/abc/s-1.jpg" });
    expect(cues[4]).toMatchObject({ url: "https://x.test/m/abc/s-2.jpg", x: 0, y: 0 });
    expect(cues[5].end).toBe(27);
    expect(cueAt(cues, 16)?.start).toBe(15);
    expect(cueAt(cues, 99)?.start).toBe(25);
    expect(cueAt([], 3)).toBeNull();
  });
  it("names subtitle languages from file names", () => {
    expect(subtitleLanguage("Film.fr.srt")).toEqual({ lang: "fr", auto: false });
    expect(subtitleLanguage("Film_DVD5.asr.srt")).toEqual({ lang: "en", auto: true });
    expect(subtitleLanguage("film.mp4")).toBeNull();
  });
});

describe("capPlaylist", () => {
  const master = ["#EXTM3U", "#EXT-X-VERSION:7", "#EXT-X-STREAM-INF:BANDWIDTH=3600000,RESOLUTION=1280x536", "720p/index.m3u8",
    "#EXT-X-STREAM-INF:BANDWIDTH=1900000,RESOLUTION=960x402", "540p/index.m3u8", "#EXT-X-STREAM-INF:BANDWIDTH=900000,RESOLUTION=640x268", "360p/index.m3u8", ""].join("\n");
  it("removes variants above the plan's cap", () => {
    const out = capPlaylist(master, 540);
    expect(out).not.toContain("720p");
    expect(out).toContain("540p/index.m3u8");
    expect(out.match(/STREAM-INF/g)).toHaveLength(2);
  });
  it("leaves everything when the cap allows it", () => {
    expect(capPlaylist(master, 720)).toBe(master);
  });
});
