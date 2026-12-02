#!/usr/bin/env node
"use strict";
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const ROOT = path.resolve(__dirname, "..");
const DATA = path.join(ROOT, "data", "madeinabyss");
let errors = 0, files = 0, nbtCount = 0;
const fail = m => { errors++; console.error("ERR: " + m); };

function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".json")) { files++; try { JSON.parse(fs.readFileSync(p, "utf8")); } catch (err) { fail("bad JSON " + p + ": " + err.message); } }
  }
}
walk(DATA);
for (const f of ["pack.mcmeta", "manifest.json"]) { files++; try { JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8")); } catch (e) { fail("bad JSON " + f + ": " + e.message); } }

class Reader {
  constructor(b) { this.b = b; this.i = 0; }
  u8() { return this.b[this.i++]; }
  i16() { const v = this.b.readInt16BE(this.i); this.i += 2; return v; }
  u16() { const v = this.b.readUInt16BE(this.i); this.i += 2; return v; }
  i32() { const v = this.b.readInt32BE(this.i); this.i += 4; return v; }
  i64() { const v = this.b.readBigInt64BE(this.i); this.i += 8; return v; }
  f32() { const v = this.b.readFloatBE(this.i); this.i += 4; return v; }
  f64() { const v = this.b.readDoubleBE(this.i); this.i += 8; return v; }
  str() { const n = this.u16(); const s = this.b.slice(this.i, this.i + n).toString("utf8"); this.i += n; return s; }
}
function readPayload(r, t) {
  switch (t) {
    case 1: return r.u8();
    case 2: return r.i16();
    case 3: return r.i32();
    case 4: return r.i64();
    case 5: return r.f32();
    case 6: return r.f64();
    case 7: { const n = r.i32(); const v = r.b.slice(r.i, r.i + n); r.i += n; return v; }
    case 8: return r.str();
    case 9: { const et = r.u8(); const n = r.i32(); const a = []; for (let k = 0; k < n; k++) a.push(readPayload(r, et)); return a; }
    case 10: { const o = {}; while (true) { const t2 = r.u8(); if (t2 === 0) break; const nm = r.str(); o[nm] = readPayload(r, t2); } return o; }
    case 11: { const n = r.i32(); const a = []; for (let k = 0; k < n; k++) a.push(r.i32()); return a; }
    case 12: { const n = r.i32(); const a = []; for (let k = 0; k < n; k++) a.push(r.i64()); return a; }
    default: throw new Error("bad tag " + t);
  }
}
function readNbt(file) { const r = new Reader(zlib.gunzipSync(fs.readFileSync(file))); const t = r.u8(); r.str(); return readPayload(r, t); }

// collect pieces + jigsaw blocks
const sdir = path.join(DATA, "structures");
const pieces = []; // {name, size, jigsaws:[{pos,orientation,pool,name,target}]}
function readPiece(file, name) {
  const root = readNbt(file);
  if (root.DataVersion !== 3955) fail(name + ": DataVersion " + root.DataVersion);
  if (!Array.isArray(root.size) || root.size.length !== 3) fail(name + ": bad size");
  if (!Array.isArray(root.palette) || !Array.isArray(root.blocks)) fail(name + ": bad palette/blocks");
  const maxIdx = Math.max(...root.blocks.map(b => b.state));
  if (maxIdx >= root.palette.length) fail(name + ": state index out of range");
  const jigs = [];
  for (const blk of root.blocks) {
    for (let a = 0; a < 3; a++) if (blk.pos[a] < 0 || blk.pos[a] >= root.size[a]) fail(name + ": block out of bounds " + blk.pos);
    const pe = root.palette[blk.state];
    if (!pe.Name) fail(name + ": palette entry without Name");
    if (pe.Properties) for (const k of Object.keys(pe.Properties)) if (typeof pe.Properties[k] !== "string") fail(name + ": prop not string");
    if (blk.nbt && blk.nbt.id === "minecraft:jigsaw") {
      for (const f of ["pool", "name", "target", "final_state", "joint"]) if (typeof blk.nbt[f] !== "string") fail(name + ": jigsaw missing " + f);
      if (!["north_up", "south_up", "east_up", "west_up"].includes(pe.Properties?.orientation)) fail(name + ": jigsaw bad orientation " + pe.Properties?.orientation);
      jigs.push({ pos: blk.pos, orientation: pe.Properties?.orientation, pool: blk.nbt.pool, name: blk.nbt.name, target: blk.nbt.target });
    }
  }
  // orientation vs edge
  const [sx, sy, sz] = root.size;
  for (const j of jigs) {
    const [px, py, pz] = j.pos;
    let ok = false;
    if (pz === 0 && j.orientation === "north_up") ok = true;
    if (pz === sz - 1 && j.orientation === "south_up") ok = true;
    if (px === 0 && j.orientation === "west_up") ok = true;
    if (px === sx - 1 && j.orientation === "east_up") ok = true;
    if (!ok) fail(name + ": jigsaw at " + j.pos + " orientation " + j.orientation + " not on matching edge (size " + root.size + ")");
  }
  pieces.push({ name, size: root.size, jigsaws: jigs });
  nbtCount++;
  console.log("ok " + name.padEnd(26) + " size=" + root.size.join("x") + " blocks=" + root.blocks.length + " jigsaw=" + jigs.length);
}
for (const f of fs.readdirSync(sdir).filter(f => f.endsWith(".nbt"))) readPiece(path.join(sdir, f), f.replace(".nbt", ""));
const gdir = path.join(sdir, "ghetto");
if (fs.existsSync(gdir)) for (const f of fs.readdirSync(gdir).filter(f => f.endsWith(".nbt"))) readPiece(path.join(gdir, f), "ghetto/" + f.replace(".nbt", ""));

// pool graph
const pools = {}; // poolId -> [{name,target}]
const pdir = path.join(DATA, "worldgen", "template_pool");
function loadPools(d, prefix) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) loadPools(p, prefix + e.name + "/");
    else if (e.name.endsWith(".json")) {
      const id = "madeinabyss:" + prefix + e.name.replace(".json", "");
      const data = JSON.parse(fs.readFileSync(p, "utf8"));
      const conns = [];
      for (const el of (data.elements || [])) {
        const loc = String(el.element?.location || "").replace(/^madeinabyss:/, "");
        const piece = pieces.find(pp => pp.name === loc);
        if (!piece) { fail("pool " + id + " references missing piece " + loc); continue; }
        for (const j of piece.jigsaws) conns.push({ name: j.name, target: j.target });
      }
      pools[id] = conns;
    }
  }
}
loadPools(pdir, "");
// verify every referenced non-empty pool exists and has a compatible connector
for (const pc of pieces) for (const j of pc.jigsaws) {
  if (j.pool === "minecraft:empty") continue;
  if (!pools[j.pool]) { fail(pc.name + ": references undefined pool " + j.pool); continue; }
  const compat = pools[j.pool].some(c => c.name === j.target && c.target === j.name);
  if (!compat) fail(pc.name + ": pool " + j.pool + " has no block matching name=" + j.target + "/target=" + j.name);
}
// start pool must exist
if (!pools["madeinabyss:ghetto/start"]) fail("missing ghetto start pool");

console.log("\npieces: " + pieces.length + ", json files: " + files + ", errors: " + errors);
process.exit(errors ? 1 : 0);