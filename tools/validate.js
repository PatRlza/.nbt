#!/usr/bin/env node
"use strict";
const fs=require("fs"), path=require("path"), zlib=require("zlib");
const ROOT=path.resolve(__dirname,"..");
let errors=0, files=0;
function fail(m){ errors++; console.error("ERR: "+m); }

// ---- walk & JSON-validate
function walk(d){
  for(const e of fs.readdirSync(d,{withFileTypes:true})){
    const p=path.join(d,e.name);
    if(e.isDirectory()) walk(p);
    else if(e.name.endsWith(".json")){
      files++;
      try{ JSON.parse(fs.readFileSync(p,"utf8")); }
      catch(err){ fail("bad JSON "+p+": "+err.message); }
    }
  }
}
walk(path.join(ROOT,"data"));
for(const f of ["pack.mcmeta","manifest.json"]){
  files++; try{ JSON.parse(fs.readFileSync(path.join(ROOT,f),"utf8")); }catch(e){ fail("bad JSON "+f+": "+e.message); }
}

// ---- minimal NBT reader
function Reader(buf){ this.b=buf; this.i=0; }
Reader.prototype.u8=function(){ return this.b[this.i++]; };
Reader.prototype.i16=function(){ const v=this.b.readInt16BE(this.i); this.i+=2; return v; };
Reader.prototype.u16=function(){ const v=this.b.readUInt16BE(this.i); this.i+=2; return v; };
Reader.prototype.i32=function(){ const v=this.b.readInt32BE(this.i); this.i+=4; return v; };
Reader.prototype.i64=function(){ const v=this.b.readBigInt64BE(this.i); this.i+=8; return v; };
Reader.prototype.f32=function(){ const v=this.b.readFloatBE(this.i); this.i+=4; return v; };
Reader.prototype.f64=function(){ const v=this.b.readDoubleBE(this.i); this.i+=8; return v; };
Reader.prototype.str=function(){ const n=this.u16(); const s=this.b.slice(this.i,this.i+n).toString("utf8"); this.i+=n; return s; };

function readPayload(r,t){
  switch(t){
    case 1: return r.u8();
    case 2: return r.i16();
    case 3: return r.i32();
    case 4: return r.i64();
    case 5: return r.f32();
    case 6: return r.f64();
    case 7: { const n=r.i32(); const v=r.b.slice(r.i,r.i+n); r.i+=n; return v; }
    case 8: return r.str();
    case 9: { const et=r.u8(); const n=r.i32(); const a=[]; for(let k=0;k<n;k++)a.push(readPayload(r,et)); return a; }
    case 10: { const o={}; while(true){ const t2=r.u8(); if(t2===0)break; const nm=r.str(); o[nm]=readPayload(r,t2);} return o; }
    case 11: { const n=r.i32(); const a=[]; for(let k=0;k<n;k++)a.push(r.i32()); return a; }
    case 12: { const n=r.i32(); const a=[]; for(let k=0;k<n;k++)a.push(r.i64()); return a; }
    default: throw new Error("bad tag "+t);
  }
}
function readNbt(file){
  const r=new Reader(zlib.gunzipSync(fs.readFileSync(file)));
  const t=r.u8(); const nm=r.str(); const root=readPayload(r,t);
  return {type:t,name:nm,root};
}

const sdir=path.join(ROOT,"data","madeinabyss","structures");
const names=fs.readdirSync(sdir).filter(f=>f.endsWith(".nbt"));
const paletteNames=new Set();
for(const f of names){
  const p=path.join(sdir,f);
  try{
    const {root}=readNbt(p);
    if(root.DataVersion!==3955) fail(f+": DataVersion "+root.DataVersion);
    if(!Array.isArray(root.size)||root.size.length!==3) fail(f+": bad size");
    if(!Array.isArray(root.palette)) fail(f+": bad palette");
    if(!Array.isArray(root.blocks)) fail(f+": bad blocks");
    const maxIdx=Math.max(...root.blocks.map(b=>b.state));
    if(maxIdx>=root.palette.length) fail(f+": state index out of range");
    for(const pe of root.palette){
      if(!pe.Name) fail(f+": palette entry without Name");
      paletteNames.add(pe.Name);
      if(pe.Properties) for(const k of Object.keys(pe.Properties)) if(typeof pe.Properties[k]!=="string") fail(f+": prop not string");
    }
    // bounds check
    for(const b of root.blocks){
      for(let a=0;a<3;a++) if(b.pos[a]<0||b.pos[a]>=root.size[a]) fail(f+": block out of bounds "+b.pos);
    }
    console.log("ok "+f+" size="+root.size.join("x")+" palette="+root.palette.length+" blocks="+root.blocks.length);
  }catch(e){ fail("nbt read "+f+": "+e.message); }
}

// cross-reference: every structure has set/pool/tag
for(const f of fs.readdirSync(path.join(ROOT,"data","madeinabyss","worldgen","structure"))){
  const n=f.replace(".json","");
  for(const sub of ["structure_set","template_pool"]){
    if(!fs.existsSync(path.join(ROOT,"data","madeinabyss","worldgen",sub,n+".json"))) fail("missing "+sub+" for "+n);
  }
  if(!fs.existsSync(path.join(ROOT,"data","madeinabyss","tags","worldgen","biome","has_structure",n+".json"))) fail("missing biome tag for "+n);
}

console.log("\nunique block names ("+paletteNames.size+"):");
console.log([...paletteNames].sort().join("\n"));
console.log("\nfiles checked: "+files+", errors: "+errors);
process.exit(errors?1:0);