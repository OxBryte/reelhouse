// More candidate frames: node scripts/grab.mjs <slug> <fraction,fraction,fraction,fraction>
import {execFileSync} from "node:child_process";import fs from "node:fs";import {SOURCE} from "./films-source.mjs";
const p=JSON.parse(fs.readFileSync(".stills/probe.json"));const [slug,fr]=process.argv.slice(2);const f=SOURCE.find(x=>x.slug===slug);
fr.split(",").forEach((x,i)=>execFileSync("ffmpeg",["-v","error","-y","-ss",String(p[slug].duration*x),"-i",f.video,"-frames:v","1","-vf","scale='min(1600,iw)':-2","-q:v","4",`.stills/${slug}-${i}.jpg`],{timeout:150000}));
