// Run from packages/core. Turns the chosen frames into public/stills and writes src/data/films.json.
import {execFileSync} from "node:child_process";import fs from "node:fs";import {SOURCE} from "./films-source.mjs";
const probe=JSON.parse(fs.readFileSync(".stills/probe.json"));
const PICK={"a-trip-to-the-moon":2,"big-buck-bunny":1,"caminandes-gran-dillama":1,"caminandes-llama-drama":2,"caminandes-llamigos":3,"carnival-of-souls":1,"charge":2,"coffee-run":2,"cops":0,"cosmos-laundromat":1,"detour":2,"elephants-dream":1,"glass-half":3,"gullivers-travels":2,"his-girl-friday":0,"house-on-haunted-hill":2,"little-shop-of-horrors":0,"metropolis":1,"my-man-godfrey":1,"night-of-the-living-dead":1,"nosferatu":1,"one-week":2,"safety-last":3,"scarlet-street":0,"sherlock-jr":0,"sintel":0,"spring":0,"sprite-fright":1,"steamboat-bill-jr":0,"tears-of-steel":1,"the-general":1,"the-hitch-hiker":0,"the-immigrant":3,"the-last-man-on-earth":2};
// Films stored with black bars at the sides.
const BARS=new Set(["a-trip-to-the-moon","safety-last","the-immigrant","gullivers-travels","metropolis","carnival-of-souls"]);
fs.mkdirSync("../../apps/web/public/stills",{recursive:true});
const films=SOURCE.map(({slug,title,ia,genres,...f})=>{
 const inset=BARS.has(slug)?(slug==="the-immigrant"||slug==="gullivers-travels"||slug==="metropolis"||slug==="carnival-of-souls"?"crop=iw*0.86:ih,":"crop=ih*1.24:ih,"):"";
 execFileSync("ffmpeg",["-v","error","-y","-i",`.stills/${slug}-${PICK[slug]}.jpg`,"-vf",`${inset}crop='min(iw,ih*16/9)':'min(ih,iw*9/16)'`,"-q:v","4",`../../apps/web/public/stills/${slug}.jpg`]);
 return {id:slug,name:title,kind:"film",year:f.year,synopsis:f.synopsis,genres,rating:f.rating,backdrop:`/stills/${slug}.jpg`,poster:null,duration:probe[slug].duration,moods:f.moods,director:f.director,cast:f.cast,video:f.video,source:f.source,license:f.license};
});
fs.writeFileSync("src/data/films.json",JSON.stringify(films,null,1));console.log(films.length,"films");
