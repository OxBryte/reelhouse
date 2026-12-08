// Probes every film and grabs candidate stills with ffmpeg. Usage: node scripts/build-catalog.mjs [slug...]
import {execFile} from "node:child_process";import {promisify} from "node:util";import fs from "node:fs";
import {SOURCE} from "./films-source.mjs";
const run=promisify(execFile),only=process.argv.slice(2),out=new URL("../.stills/",import.meta.url).pathname;
fs.mkdirSync(out,{recursive:true});
const queue=SOURCE.filter(f=>!only.length||only.includes(f.slug));
const probes=fs.existsSync(out+"probe.json")?JSON.parse(fs.readFileSync(out+"probe.json")):{};
async function worker(){for(let f;(f=queue.shift());){try{
 const {stdout}=await run("ffprobe",["-v","error","-select_streams","v:0","-show_entries","format=duration:stream=codec_name,width,height","-of","json",f.video],{timeout:90000});
 const p=JSON.parse(stdout);probes[f.slug]={duration:Math.round(+p.format.duration),width:p.streams[0].width,height:p.streams[0].height,codec:p.streams[0].codec_name};
 for(const [i,x] of [.18,.35,.52,.72].entries())await run("ffmpeg",["-v","error","-y","-ss",String(p.format.duration*x),"-i",f.video,"-frames:v","1","-vf","scale='min(1600,iw)':-2","-q:v","4",`${out}${f.slug}-${i}.jpg`],{timeout:120000});
 console.log("ok",f.slug,JSON.stringify(probes[f.slug]));
 }catch(e){console.log("FAIL",f.slug,String(e.stderr||e.message).slice(0,160))}}}
await Promise.all(Array.from({length:6},worker));fs.writeFileSync(out+"probe.json",JSON.stringify(probes,null,1));
