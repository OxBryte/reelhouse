import { describe, expect, it } from "vitest";
import { pickLadder } from "@reelhouse/core/media";
import { analysisArgs, hlsArgs } from "./hls";
import { nextRunDelay } from "./queue-policy";

const base = { input: "https://archive.org/x.mp4", inputFlags: [], outDir: "/m/work", encoder: "libx264" as const };

describe("hlsArgs", () => {
  it("writes one stream per rendition, paired with audio", () => {
    const args = hlsArgs({ ...base, renditions: pickLadder({ width: 1920, height: 1080 }), hasAudio: true });
    const s = args.join(" ");
    expect(s).toContain("split=3[s0][s1][s2]");
    expect(s).toContain("scale=1280:720");
    expect(s).toContain("-b:v:2 700k");
    expect(args[args.indexOf("-var_stream_map") + 1]).toBe("v:0,a:0,name:720p v:1,a:1,name:540p v:2,a:2,name:360p");
    expect(args.at(-1)).toBe("/m/work/%v/index.m3u8");
    expect(s).toContain("expr:gte(t,n_forced*6)");
  });
  it("leaves audio out of silent films", () => {
    const args = hlsArgs({ ...base, renditions: pickLadder({ width: 640, height: 480 }), hasAudio: false });
    expect(args).not.toContain("0:a:0");
    expect(args[args.indexOf("-var_stream_map") + 1]).toBe("v:0,name:360p v:1,name:240p");
  });
  it("switches to the hardware encoder", () => {
    expect(hlsArgs({ ...base, encoder: "h264_videotoolbox", renditions: pickLadder({ width: 1280, height: 720 }), hasAudio: true })).toContain("h264_videotoolbox");
  });
  it("tiles thumbnails and looks for black frames in one pass", () => {
    const s = analysisArgs({ input: "/m/360p/index.m3u8", sheetPattern: "/m/thumbs/sheet-%03d.jpg", interval: 5, width: 160, height: 90, columns: 10, rows: 10 }).join(" ");
    expect(s).toContain("fps=1/5,scale=160:90,tile=10x10");
    expect(s).toContain("blackdetect");
  });
});

describe("retry policy", () => {
  it("waits longer after each failure", () => {
    expect(nextRunDelay(1)).toBe(60);
    expect(nextRunDelay(2)).toBe(240);
    expect(nextRunDelay(3)).toBe(960);
    expect(nextRunDelay(9)).toBe(3600);
  });
});
