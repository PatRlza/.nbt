#!/usr/bin/env node
/*
 * Generator for "Made in Abyss"-themed worldgen content pack for NeoForge 1.21.1.
 * Requires only Node.js (zlib is builtin).
 *
 * Produces data/madeinabyss/... , pack.mcmeta and manifest.json
 */
"use strict";
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const ROOT = path.resolve(__dirname, "..");
const DATA = path.join(ROOT, "data", "madeinabyss");
const DATA_VERSION = 3955; // 1.21.1

// ----------------------------- NBT writer ------------------------------
class T {
  constructor(t, v) { this.t = t; this.v = v; }
}

function wstr(s) {
  const b = Buffer.from(s, "utf8");
  const len = Buffer.alloc(2);
  len.writeUInt16BE(b.length, 0);
  return Buffer.concat([len, b]);
}
function i32(n) { const b = Buffer.alloc(4); b.writeInt32BE(n, 0); return b; }
function i64(n) { const b = Buffer.alloc(8); b.writeBigInt64BE(BigInt(n), 0); return b; }

function header(t, name) {
  const nb = Buffer.from(name, "utf8");
  const l = Buffer.alloc(2);
  l.writeUInt16BE(nb.length, 0);
  return Buffer.concat([Buffer.from([t]), l, nb]);
}

function payload(node) {
  const t = node.t, v = node.v;
  switch (t) {
    case 1: return Buffer.from([v & 0xff]);
    case 2: { const b = Buffer.alloc(2); b.writeInt16BE(v, 0); return b; }
    case 3: return i32(v);
    case 4: return i64(v);
    case 5: { const b = Buffer.alloc(4); b.writeFloatBE(v, 0); return b; }
    case 6: { const b = Buffer.alloc(8); b.writeDoubleBE(v, 0); return b; }
    case 7: return Buffer.concat([i32(v.length), Buffer.from(v)]);
    case 8: return wstr(v);
    case 9: {
      const [et, items] = v;
      const parts = [Buffer.from([et]), i32(items.length)];
      for (const it of items) parts.push(payload(it));
      return Buffer.concat(parts);
    }
    case 10: {
      const parts = [];
      for (const [name, child] of v) { parts.push(header(child.t, name)); parts.push(payload(child)); }
      parts.push(Buffer.from([0]));
      return Buffer.concat(parts);
    }
    case 11: {
      const parts = [i32(v.length)];
      for (const x of v) parts.push(i32(x));
      return Buffer.concat(parts);
    }
    default: throw new Error("bad tag type " + t);
  }
}

function writeNbt(file, root) {
  const buf = Buffer.concat([header(10, ""), payload(root)]);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, zlib.gzipSync(buf));
}

// ----------------------------- blocks ----------------------------------
const STONE="minecraft:stone_bricks", MOSSY="minecraft:mossy_stone_bricks",
  CRACKED="minecraft:cracked_stone_bricks", CHISELED="minecraft:chiseled_stone_bricks",
  DEEP="minecraft:deepslate_bricks", DEEPT="minecraft:deepslate_tiles",
  POLDEEP="minecraft:polished_deepslate", COBBDEEP="minecraft:cobbled_deepslate",
  AMETHYST="minecraft:amethyst_block", BUD="minecraft:budding_amethyst",
  BONE="minecraft:bone_block", OBS="minecraft:obsidian", CRYOBS="minecraft:crying_obsidian",
  ICE="minecraft:packed_ice", BLUEICE="minecraft:blue_ice", SEA="minecraft:sea_lantern",
  GLOW="minecraft:glowstone", COPPER="minecraft:copper_block", OXCOPPER="minecraft:oxidized_copper",
  WEXCOPPER="minecraft:weathered_copper", GLASS="minecraft:glass", TINTED="minecraft:tinted_glass",
  GOLD="minecraft:gold_block", IRON="minecraft:iron_block", MOSSBLOCK="minecraft:moss_block",
  PODZOL="minecraft:podzol", COARSE="minecraft:coarse_dirt", GRAVEL="minecraft:gravel",
  CLAY="minecraft:clay", SAND="minecraft:sand", SCULK="minecraft:sculk",
  REINFORCED="minecraft:reinforced_deepslate", RAWGOLD="minecraft:raw_gold_block",
  RAWIRON="minecraft:raw_iron_block", NETHERRACK="minecraft:netherrack", SOUL="minecraft:soul_sand",
  AZALEA="minecraft:azalea", FLOWAZ="minecraft:flowering_azalea", HANGROOT="minecraft:hanging_roots",
  MOSS_CARPET="minecraft:moss_carpet";

const WATER=["minecraft:water",{level:"0"}], LAVA=["minecraft:lava",{level:"0"}],
  CHAIN=["minecraft:chain",{axis:"y",waterlogged:"false"}];

const stairs=(name,facing="north",half="bottom",shape="straight")=>[name,{facing,half,shape,waterlogged:"false"}];
const slab=(name,typ="bottom")=>[name,{type:typ,waterlogged:"false"}];

// ----------------------------- RNG -------------------------------------
class RNG {
  constructor(seed){ this.s = seed >>> 0; }
  next(){ this.s = (this.s + 0x6D2B79F5) >>> 0; let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a,b){ return a + this.next()*(b-a); }
  int(a,b){ return Math.floor(this.range(a, b + 1)); }
  choice(arr){ return arr[Math.floor(this.next()*arr.length)]; }
}

// ----------------------------- builder ---------------------------------
class Builder {
  constructor(seed=0){ this.g=new Map(); this.rng=new RNG(seed); this.palette=[]; this.pindex=new Map(); }
  set(x,y,z,name,props){ this.g.set(((x|0)+","+(y|0)+","+(z|0)), [x|0,y|0,z|0,name,props||null]); }
  fill(x1,x2,y1,y2,z1,z2,name,props){
    for(let x=x1;x<=x2;x++)for(let y=y1;y<=y2;y++)for(let z=z1;z<=z2;z++)this.set(x,y,z,name,props);
  }
  fillRand(x1,x2,y1,y2,z1,z2,choices){
    for(let x=x1;x<=x2;x++)for(let y=y1;y<=y2;y++)for(let z=z1;z<=z2;z++){const c=this.rng.choice(choices);this.set(x,y,z,c[0],c[1]);}
  }
  hollow(x1,x2,y1,y2,z1,z2,wall,floor,ceil){
    for(let x=x1;x<=x2;x++)for(let z=z1;z<=z2;z++){ if(floor)this.set(x,y1,z,floor[0],floor[1]); if(ceil)this.set(x,y2,z,ceil[0],ceil[1]); }
    for(let y=y1;y<=y2;y++){
      for(let x=x1;x<=x2;x++){ this.set(x,y,z1,wall[0],wall[1]); this.set(x,y,z2,wall[0],wall[1]); }
      for(let z=z1;z<=z2;z++){ this.set(x1,y,z,wall[0],wall[1]); this.set(x2,y,z,wall[0],wall[1]); }
    }
  }
  pillar(x,z,y1,y2,name,props){ this.fill(x,x,y1,y2,z,z,name,props); }
  rubble(x1,x2,z1,z2,y,choices,density=0.15){
    for(let x=x1;x<=x2;x++)for(let z=z1;z<=z2;z++)if(this.rng.next()<density){const c=this.rng.choice(choices);this.set(x,y,z,c[0],c[1]);}
  }
  build(){
    let minx=Infinity,maxx=-Infinity,miny=Infinity,maxy=-Infinity,minz=Infinity,maxz=-Infinity;
    for(const [,v] of this.g){ const [x,y,z]=v; if(x<minx)minx=x; if(x>maxx)maxx=x; if(y<miny)miny=y; if(y>maxy)maxy=y; if(z<minz)minz=z; if(z>maxz)maxz=z; }
    const size=[maxx-minx+1,maxy-miny+1,maxz-minz+1];
    const arr=[...this.g.values()];
    arr.sort((a,b)=> a[0]-b[0] || a[1]-b[1] || a[2]-b[2]);
    const blocks=[];
    for(const v of arr){
      const [x,y,z,name,props]=v;
      const pk=Object.keys(props||{}).sort().map(k=>k+"="+props[k]).join(",");
      const key=name+"|"+pk;
      if(!this.pindex.has(key)){ this.pindex.set(key,this.palette.length); this.palette.push([name,props]); }
      blocks.push([[x-minx,y-miny,z-minz], this.pindex.get(key)]);
    }
    return [size,blocks];
  }
}

function toNbt(size,blocks,palette){
  const palNodes=palette.map(([name,props])=>{
    const fields=[["Name",new T(8,name)]];
    if(props){ const pf=Object.keys(props).map(k=>[k,new T(8,String(props[k]))]); fields.push(["Properties",new T(10,pf)]); }
    return new T(10,fields);
  });
  const blockNodes=blocks.map(([pos,idx])=>new T(10,[
    ["pos",new T(9,[3,[new T(3,pos[0]),new T(3,pos[1]),new T(3,pos[2])]])],
    ["state",new T(3,idx)],
  ]));
  return new T(10,[
    ["DataVersion",new T(3,DATA_VERSION)],
    ["size",new T(9,[3,[new T(3,size[0]),new T(3,size[1]),new T(3,size[2])]])],
    ["palette",new T(9,[10,palNodes])],
    ["blocks",new T(9,[10,blockNodes])],
    ["entities",new T(9,[0,[]])],
  ]);
}

// ----------------------------- builds ----------------------------------
function b_whistle_shrine(b){
  b.fill(0,14,0,0,0,14,STONE);
  for(let x=0;x<15;x++)for(let z=0;z<15;z++){
    if(x===0||x===14||z===0||z===14)b.set(x,1,z,CHISELED);
    else b.set(x,1,z,b.rng.choice([MOSSY,CRACKED,STONE]));
  }
  for(const [px,pz] of [[2,2],[12,2],[2,12],[12,12]]){ b.pillar(px,pz,1,6,STONE); b.set(px,7,pz,SEA); b.set(px,1,pz,CHISELED); }
  b.fill(6,8,1,2,6,8,GOLD); b.set(7,3,7,BUD); b.set(7,4,7,AMETHYST);
  for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]])b.set(7+dx,2,7+dz,SEA);
  b.fill(6,8,1,4,0,0,STONE); b.set(7,2,0,CHISELED); b.set(7,3,0,CHISELED); b.set(7,1,0,GOLD);
  b.rubble(1,13,1,13,1,[[CRACKED,null],[MOSSY,null],[COBBDEEP,null]],0.08);
}

function b_relic_cache(b){
  b.hollow(0,8,0,5,0,8,[DEEP,null],[DEEPT,null],[DEEP,null]);
  for(const [px,pz] of [[1,1],[7,1],[1,7],[7,7]]){ b.pillar(px,pz,1,4,POLDEEP); b.set(px,5,pz,SEA); }
  b.fill(3,5,0,0,3,5,WATER[0],WATER[1]); b.set(4,0,4,CLAY);
  b.fill(2,2,1,1,2,2,GOLD); b.set(2,2,2,RAWGOLD); b.set(6,1,6,BUD); b.set(6,2,6,AMETHYST);
  b.set(4,4,1,CHAIN[0],CHAIN[1]); b.set(4,3,1,CHAIN[0],CHAIN[1]); b.set(4,2,1,SEA);
  b.rubble(1,7,1,7,1,[[COBBDEEP,null],[POLDEEP,null],[CRACKED,null]],0.1);
  b.fill(4,4,1,3,0,0,POLDEEP);
}

function b_abandoned_camp(b){
  b.fill(0,16,0,0,0,16,MOSSBLOCK);
  for(let x=0;x<17;x++)for(let z=0;z<17;z++)if(b.rng.next()<0.25)b.set(x,1,z,b.rng.choice([COARSE,PODZOL,MOSSBLOCK]));
  b.fill(7,9,0,0,7,9,STONE); b.fill(8,8,1,1,8,8,LAVA[0],LAVA[1]); b.set(7,1,7,GLOW); b.set(9,1,9,GLOW);
  for(const [tx,tz,col] of [[2,2,"minecraft:red_wool"],[12,3,"minecraft:white_wool"],[3,12,"minecraft:white_wool"]]){
    b.fill(tx,tx+2,1,2,tz,tz+2,col); b.set(tx+1,3,tz+1,col); b.set(tx,1,tz+2,STONE);
  }
  b.fill(12,13,1,1,12,13,COPPER); b.set(13,2,12,OXCOPPER); b.set(2,1,8,IRON);
  for(let i=0;i<6;i++)b.set(1+i,1,15,CHAIN[0],CHAIN[1]);
  b.set(8,2,8,SOUL);
  b.rubble(1,15,1,15,1,[[COBBDEEP,null],[CRACKED,null],[GRAVEL,null]],0.12);
}

function b_bone_spire(b){
  b.fill(0,10,0,2,0,10,BONE); b.fill(1,9,3,3,1,9,STONE);
  for(let y=4;y<27;y++){
    const r=Math.max(1,5-Math.floor((y-4)/5)); const c=5;
    for(let x=c-r;x<=c+r;x++)for(let z=c-r;z<=c+r;z++)
      if(Math.abs(x-c)===r||Math.abs(z-c)===r)b.set(x,y,z,(y%3===0)?BONE:STONE);
    if(y%4===2){ b.set(c,y,c-r,GLASS); b.set(c+r,y,c,GLASS); }
    if(y%6===0){ b.set(c-r,y,c,SEA); b.set(c+r,y,c,SEA); }
  }
  for(const y of [8,14,20])for(let i=-4;i<=4;i++){ b.set(5+i,y,0,BONE); b.set(5+i,y,10,BONE); }
  b.fill(3,7,27,27,3,7,CHISELED); b.fill(4,6,28,28,4,6,AMETHYST);
  b.set(5,29,5,SEA); b.set(4,29,5,GLOW); b.set(6,29,5,GLOW);
  b.rubble(1,9,1,9,3,[[BONE,null],[COBBDEEP,null]],0.1);
}

function b_crystal_grotto(b){
  b.hollow(0,20,0,12,0,20,[DEEP,null],[COBBDEEP,null],[DEEP,null]);
  const cx=10,cy=10,cz=10;
  for(let x=2;x<19;x++)for(let y=2;y<11;y++)for(let z=2;z<19;z++){
    const d=Math.sqrt((x-cx)**2+((y-6)**2)*1.4+(z-cz)**2);
    if(d<7.5+b.rng.range(-1.2,1.2))b.set(x,y,z,"minecraft:air");
  }
  for(let i=0;i<26;i++){
    const x=b.rng.int(3,17),z=b.rng.int(3,17),y=b.rng.int(1,9);
    const c=b.g.get(x+","+y+","+z);
    if(c&&c[3]==="minecraft:air"){
      b.set(x,y,z,AMETHYST);
      if(b.rng.next()<0.4)b.set(x,y+1,z,BUD);
      if(b.rng.next()<0.3)b.set(x,y,z,BUD);
    }
  }
  b.fill(9,11,1,4,9,11,BUD); b.set(10,5,10,AMETHYST); b.set(10,6,10,AMETHYST);
  for(const [wx,wz] of [[4,4],[15,15],[5,16]]){ b.fill(wx,wx+2,0,0,wz,wz+2,WATER[0],WATER[1]); b.set(wx,0,wz,ICE); }
  for(let i=0;i<10;i++)b.set(b.rng.int(2,18),b.rng.int(1,3),b.rng.int(2,18),b.rng.next()<0.5?GLOW:SEA);
  b.fill(10,10,1,3,0,0,POLDEEP);
}

function b_watcher_outpost(b){
  b.fill(0,12,0,0,0,12,STONE);
  b.hollow(1,11,1,14,1,11,[STONE,null]);
  for(const fy of [5,10])b.fill(1,11,fy,fy,1,11,MOSSY);
  for(const y of [3,7,12]){ b.set(6,y,1,GLASS); b.set(6,y,11,GLASS); b.set(1,y,6,GLASS); b.set(11,y,6,GLASS); }
  for(let i=0;i<5;i++)b.set(2+i,1+i,9,...stairs("minecraft:stone_brick_stairs","south"));
  for(let i=0;i<5;i++)b.set(2+i,6+i,9,...stairs("minecraft:stone_brick_stairs","south"));
  for(let x=1;x<12;x++){ b.set(x,15,1,CHISELED); b.set(x,15,11,CHISELED); }
  for(let z=1;z<12;z++){ b.set(1,15,z,CHISELED); b.set(11,15,z,CHISELED); }
  b.set(6,15,6,SEA); b.set(6,16,6,GLOW);
  b.fill(1,1,11,13,5,6,"minecraft:blue_wool"); b.fill(11,11,11,13,5,6,"minecraft:blue_wool");
  b.fill(5,7,1,3,1,1,POLDEEP);
  b.rubble(1,11,1,11,1,[[CRACKED,null],[MOSSY,null]],0.08);
}

function b_first_layer_ruins(b){
  b.hollow(0,24,0,13,0,24,[STONE,null],[CRACKED,null],[STONE,null]);
  const rooms=[[2,2],[2,10],[2,18],[10,2],[10,10],[10,18],[18,2],[18,10],[18,18]];
  for(const [rx,rz] of rooms){
    for(const [dx,dz] of [[0,0],[5,0],[0,5],[5,5]]){ b.pillar(rx+dx,rz+dz,1,4,MOSSY); b.set(rx+dx,5,rz+dz,SEA); }
    b.rubble(rx,rx+5,rz,rz+5,1,[[CRACKED,null],[MOSSY,null],[COBBDEEP,null]],0.12);
  }
  b.fill(12,15,0,0,12,15,WATER[0],WATER[1]); b.set(13,1,13,BUD); b.set(13,2,13,AMETHYST); b.set(14,1,14,GOLD);
  b.set(3,1,3,"minecraft:spawner"); b.set(21,1,21,"minecraft:spawner");
  for(let i=0;i<14;i++)b.set(b.rng.int(1,23),1,b.rng.int(1,23),b.rng.next()<0.5?GLOW:SEA);
  b.fill(12,12,1,3,0,0,POLDEEP);
}

function b_inverted_forest_shrine(b){
  b.hollow(0,30,0,17,0,30,[DEEP,null],[MOSSBLOCK,null],[DEEP,null]);
  for(const [tx,tz] of [[6,6],[15,8],[24,6],[8,22],[18,24],[25,22]]){
    for(let y=10;y<17;y++)b.set(tx,y,tz,BONE);
    for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]]){ b.set(tx+dx,9,tz+dz,HANGROOT); b.set(tx+dx,8,tz+dz,b.rng.next()<0.5?AZALEA:FLOWAZ); }
    b.set(tx,17,tz,MOSSBLOCK);
  }
  b.fill(13,17,1,1,13,17,STONE); b.fill(14,16,2,2,14,16,CHISELED);
  b.set(15,3,15,BUD); b.set(15,4,15,AMETHYST);
  for(const [dx,dz] of [[-2,0],[2,0],[0,-2],[0,2]])b.set(15+dx,2,15+dz,SEA);
  for(let x=11;x<20;x++)for(let z=11;z<20;z++)
    if((x===11||x===19||z===11||z===19)&&((x+z)%2===0))b.set(x,0,z,WATER[0],WATER[1]);
  for(let i=0;i<40;i++)b.set(b.rng.int(1,29),1,b.rng.int(1,29),b.rng.choice([MOSSBLOCK,MOSS_CARPET,AZALEA,FLOWAZ]));
  for(let i=0;i<12;i++)b.set(b.rng.int(2,28),b.rng.int(2,6),b.rng.int(2,28),GLOW);
  b.fill(15,15,1,3,0,0,POLDEEP);
}

function b_golden_city_gate(b){
  b.fill(0,26,0,0,0,19,STONE);
  for(let x=0;x<27;x++)for(let z=0;z<20;z++){
    if((x+z)%2===0)b.set(x,1,z,CHISELED);
    else b.set(x,1,z,b.rng.next()<0.15?GOLD:STONE);
  }
  for(const tx of [3,21]){
    b.hollow(tx,tx+4,1,14,3,7,[COPPER,null]);
    b.fill(tx,tx+4,15,15,3,7,OXCOPPER);
    for(let y=2;y<14;y+=3)b.set(tx+2,y,3,SEA);
    for(let dx=0;dx<5;dx++){ b.set(tx+dx,16,3,WEXCOPPER); b.set(tx+dx,16,7,WEXCOPPER); }
  }
  b.fill(8,20,1,10,4,4,GOLD); b.fill(9,19,1,9,4,4,"minecraft:air"); b.fill(8,20,10,12,4,4,COPPER);
  for(let i=0;i<4;i++)b.fill(11-i,16+i,1,1,2+i,2+i,...stairs("minecraft:stone_brick_stairs","north"));
  b.set(13,2,1,BUD); b.set(14,2,1,AMETHYST);
  for(const x of [8,20])b.set(x,11,4,SEA);
  for(let i=0;i<10;i++)b.set(b.rng.int(1,25),1,b.rng.int(1,18),GOLD);
  b.rubble(1,25,1,18,1,[[CRACKED,null],[MOSSY,null]],0.06);
}

function b_sixth_layer_labyrinth(b){
  const W=35,D=35;
  b.hollow(0,W-1,0,14,0,D-1,[DEEP,null],[COBBDEEP,null],[DEEP,null]);
  b.fill(1,W-2,1,12,1,D-2,DEEP); b.fill(1,W-2,0,0,1,D-2,COBBDEEP); b.fill(1,W-2,13,13,1,D-2,DEEP);
  const carve=(x,z)=>{ for(let y=1;y<13;y++)b.set(x,y,z,"minecraft:air"); };
  const visited=new Set(["1,1"]); const stack=[[1,1]]; carve(1,1);
  while(stack.length){
    const [cx,cz]=stack[stack.length-1]; const nbrs=[];
    for(const [dx,dz] of [[2,0],[-2,0],[0,2],[0,-2]]){
      const nx=cx+dx,nz=cz+dz;
      if(nx>=1&&nx<W-1&&nz>=1&&nz<D-1&&!visited.has(nx+","+nz))nbrs.push([nx,nz,dx,dz]);
    }
    if(!nbrs.length){ stack.pop(); continue; }
    const [nx,nz,dx,dz]=b.rng.choice(nbrs);
    carve(cx+dx/2,cz+dz/2); carve(nx,nz);
    visited.add(nx+","+nz); stack.push([nx,nz]);
  }
  b.fill(15,19,1,6,15,19,"minecraft:air"); b.fill(15,19,0,0,15,19,POLDEEP);
  b.set(17,1,17,BUD); b.set(17,2,17,AMETHYST); b.set(17,3,17,AMETHYST);
  for(const [dx,dz] of [[-2,0],[2,0],[0,-2],[0,2]])b.set(17+dx,1,17+dz,SEA);
  for(const [x,z] of [...visited].map(s=>s.split(",").map(Number))){
    if(b.rng.next()<0.06){ b.set(x,1,z,GLOW); b.set(x,2,z,"minecraft:air"); }
    if(b.rng.next()<0.1)b.set(x,1,z,b.rng.choice([COBBDEEP,CRACKED,GRAVEL]));
  }
  b.fill(17,17,1,3,0,0,POLDEEP);
}

// ----------------------------- registry --------------------------------
const STRUCTURES=[
  ["whistle_shrine",b_whistle_shrine,"surface",20,8,101,"beard_thin","surface_structures"],
  ["relic_cache",b_relic_cache,"underground",16,6,202,"beard_box","underground_structures"],
  ["abandoned_camp",b_abandoned_camp,"surface",24,10,303,"beard_thin","surface_structures"],
  ["bone_spire",b_bone_spire,"surface",28,12,404,"beard_thin","surface_structures"],
  ["crystal_grotto",b_crystal_grotto,"underground",24,10,505,"beard_box","underground_structures"],
  ["watcher_outpost",b_watcher_outpost,"surface",24,10,606,"beard_thin","surface_structures"],
  ["first_layer_ruins",b_first_layer_ruins,"underground",32,14,707,"beard_box","underground_structures"],
  ["inverted_forest_shrine",b_inverted_forest_shrine,"underground",36,16,808,"beard_box","underground_structures"],
  ["golden_city_gate",b_golden_city_gate,"surface",32,14,909,"beard_thin","surface_structures"],
  ["sixth_layer_labyrinth",b_sixth_layer_labyrinth,"underground",40,18,111,"beard_box","underground_structures"],
];

function dumpJson(file,obj){ fs.mkdirSync(path.dirname(file),{recursive:true}); fs.writeFileSync(file, JSON.stringify(obj,null,2)+"\n"); }

function main(){
  const manifest=[];
  STRUCTURES.forEach(([name,fn,kind,spacing,sep,salt,adapt,step],idx)=>{
    const b=new Builder(1000+idx); fn(b);
    const [size,blocks]=b.build();
    writeNbt(path.join(DATA,"structures",name+".nbt"), toNbt(size,blocks,b.palette));

    const startHeight = kind==="surface"
      ? {type:"minecraft:uniform",min_inclusive:{absolute:-4},max_inclusive:{absolute:4}}
      : {type:"minecraft:uniform",min_inclusive:{absolute:-24},max_inclusive:{absolute:-8}};
    const project = kind==="surface" ? "WORLD_SURFACE_WG" : "OCEAN_FLOOR_WG";
    dumpJson(path.join(DATA,"worldgen","structure",name+".json"),{
      type:"minecraft:jigsaw", start_pool:"madeinabyss:"+name+"/start", size:1,
      max_distance_from_center:24, use_expansion_hack:false, start_height:startHeight,
      project_start_to_heightmap:project, biomes:"#madeinabyss:has_structure/"+name,
      step, terrain_adaptation:adapt,
    });
    dumpJson(path.join(DATA,"worldgen","structure_set",name+".json"),{
      structures:[{structure:"madeinabyss:"+name,weight:1}],
      placement:{type:"minecraft:random_spread",salt,spacing,separation:sep,spread_type:"linear"},
    });
    dumpJson(path.join(DATA,"worldgen","template_pool",name+".json"),{
      fallback:"minecraft:empty",
      elements:[{weight:1,element:{element_type:"minecraft:single_pool_element",
        location:"madeinabyss:"+name,projection:"rigid",processors:"minecraft:empty"}}],
    });
    dumpJson(path.join(DATA,"tags","worldgen","biome","has_structure",name+".json"),
      {values:["#minecraft:is_overworld","#madeinabyss:abyss_biomes"]});

    manifest.push({name,kind,size,blocks:blocks.length});
    console.log("built "+name.padEnd(24)+" size="+size+" blocks="+blocks.length);
  });
  dumpJson(path.join(DATA,"tags","worldgen","biome","abyss_biomes.json"),{values:[]});
  dumpJson(path.join(ROOT,"pack.mcmeta"),{pack:{pack_format:48,description:"Made in Abyss themed structures (NeoForge 1.21.1)"}});
  dumpJson(path.join(ROOT,"manifest.json"),manifest);
  console.log("done -> "+ROOT);
}

main();