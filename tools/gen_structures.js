#!/usr/bin/env node
/*
 * "Made in Abyss" content pack generator v2 — NeoForge 1.21.1
 * 10 large, highly detailed structures (incl. a self-assembling jigsaw ghetto).
 * Requires only Node.js.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const ROOT = path.resolve(__dirname, "..");
const DATA = path.join(ROOT, "data", "madeinabyss");
const DATA_VERSION = 3955; // 1.21.1

/* ============================ NBT writer ============================ */
class T { constructor(t, v) { this.t = t; this.v = v; } }
const wstr = s => { const b = Buffer.from(s, "utf8"); const l = Buffer.alloc(2); l.writeUInt16BE(b.length, 0); return Buffer.concat([l, b]); };
const i32 = n => { const b = Buffer.alloc(4); b.writeInt32BE(n, 0); return b; };
const i64 = n => { const b = Buffer.alloc(8); b.writeBigInt64BE(BigInt(n), 0); return b; };
function header(t, name) { const nb = Buffer.from(name, "utf8"); const l = Buffer.alloc(2); l.writeUInt16BE(nb.length, 0); return Buffer.concat([Buffer.from([t]), l, nb]); }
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
    case 9: { const [et, items] = v; const p = [Buffer.from([et]), i32(items.length)]; for (const it of items) p.push(payload(it)); return Buffer.concat(p); }
    case 10: { const p = []; for (const [n, c] of v) { p.push(header(c.t, n)); p.push(payload(c)); } p.push(Buffer.from([0])); return Buffer.concat(p); }
    case 11: { const p = [i32(v.length)]; for (const x of v) p.push(i32(x)); return Buffer.concat(p); }
    default: throw new Error("bad tag " + t);
  }
}
function writeNbt(file, root) {
  const buf = Buffer.concat([header(10, ""), payload(root)]);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, zlib.gzipSync(buf));
}
// JS value -> NBT node
function toT(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return new T(8, v);
  if (typeof v === "boolean") return new T(1, v ? 1 : 0);
  if (typeof v === "number") return new T(Number.isInteger(v) ? 3 : 6, v);
  if (Array.isArray(v)) {
    if (!v.length) return new T(9, [0, []]);
    const et = toT(v[0]).t;
    return new T(9, [et, v.map(toT)]);
  }
  return new T(10, Object.entries(v).map(([k, val]) => [k, toT(val)]));
}

/* ============================ RNG ============================ */
class RNG {
  constructor(seed) { this.s = seed >>> 0; }
  next() { this.s = (this.s + 0x6D2B79F5) >>> 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a, b) { return a + this.next() * (b - a); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  chance(p) { return this.next() < p; }
  choice(a) { return a[Math.floor(this.next() * a.length)]; }
}

/* ============================ blocks ============================ */
const B = {
  STONE: "minecraft:stone_bricks", MOSSY: "minecraft:mossy_stone_bricks", CRACKED: "minecraft:cracked_stone_bricks",
  CHISELED: "minecraft:chiseled_stone_bricks", DEEP: "minecraft:deepslate_bricks", DEEPT: "minecraft:deepslate_tiles",
  POLDEEP: "minecraft:polished_deepslate", COBBDEEP: "minecraft:cobbled_deepslate", DEEPSLATE: "minecraft:deepslate",
  AMETHYST: "minecraft:amethyst_block", BUD: "minecraft:budding_amethyst", BONE: "minecraft:bone_block",
  OBS: "minecraft:obsidian", CRYOBS: "minecraft:crying_obsidian", ICE: "minecraft:packed_ice", BLUEICE: "minecraft:blue_ice",
  SEA: "minecraft:sea_lantern", GLOW: "minecraft:glowstone", SHROOM: "minecraft:shroomlight", MAGMA: "minecraft:magma_block",
  COPPER: "minecraft:copper_block", OXCOPPER: "minecraft:oxidized_copper", WEXCOPPER: "minecraft:weathered_copper",
  GLASS: "minecraft:glass", TINTED: "minecraft:tinted_glass", GOLD: "minecraft:gold_block", IRON: "minecraft:iron_block",
  RAWGOLD: "minecraft:raw_gold_block", RAWIRON: "minecraft:raw_iron_block",
  MOSS: "minecraft:moss_block", PODZOL: "minecraft:podzol", COARSE: "minecraft:coarse_dirt", GRAVEL: "minecraft:gravel",
  CLAY: "minecraft:clay", SAND: "minecraft:sand", SCULK: "minecraft:sculk", REINFORCED: "minecraft:reinforced_deepslate",
  NETHERRACK: "minecraft:netherrack", SOUL: "minecraft:soul_sand", SOULSOIL: "minecraft:soul_soil",
  AZALEA: "minecraft:azalea", FLOWAZ: "minecraft:flowering_azalea", HANGROOT: "minecraft:hanging_roots", MOSS_CARPET: "minecraft:moss_carpet",
  OAK: "minecraft:oak_planks", SPRUCE: "minecraft:spruce_planks", DARKOAK: "minecraft:dark_oak_planks",
  CRIMSON: "minecraft:crimson_planks", WARPED: "minecraft:warped_planks", MANGROVE: "minecraft:mangrove_planks",
  CHERRY: "minecraft:cherry_planks", BAMBOO: "minecraft:bamboo_planks", BAMBOOMOSAIC: "minecraft:bamboo_mosaic",
  MUD: "minecraft:mud", MUD_BRICKS: "minecraft:mud_bricks", PACKED_MUD: "minecraft:packed_mud",
  TERRACOTTA: "minecraft:terracotta", WHITE_TERRACOTTA: "minecraft:white_terracotta",
  BOOKSHELF: "minecraft:bookshelf", CHISELED_BOOKSHELF: "minecraft:chiseled_bookshelf",
  QUARTZ: "minecraft:quartz_block", CHISELED_QUARTZ: "minecraft:chiseled_quartz_block", SMOOTH_QUARTZ: "minecraft:smooth_quartz",
  PRISMARINE: "minecraft:prismarine", PRISMARINE_BRICKS: "minecraft:prismarine_bricks", DARK_PRISMARINE: "minecraft:dark_prismarine",
  END_STONE: "minecraft:end_stone", END_BRICKS: "minecraft:end_stone_bricks", PURPUR: "minecraft:purpur_block",
  BLACKSTONE: "minecraft:blackstone", POLBLACK: "minecraft:polished_blackstone", POLBLACK_BRICKS: "minecraft:polished_blackstone_bricks",
  TUFF: "minecraft:tuff", TUFF_BRICKS: "minecraft:tuff_bricks", CALCITE: "minecraft:calcite", DRIPSTONE: "minecraft:dripstone_block",
  BEACON: "minecraft:beacon", CONDUIT: "minecraft:conduit", SPAWNER: "minecraft:spawner",
  WHITE_WOOL: "minecraft:white_wool", RED_WOOL: "minecraft:red_wool", BLUE_WOOL: "minecraft:blue_wool",
  YELLOW_WOOL: "minecraft:yellow_wool", GREEN_WOOL: "minecraft:green_wool", BLACK_WOOL: "minecraft:black_wool",
  BROWN_WOOL: "minecraft:brown_wool", ORANGE_WOOL: "minecraft:orange_wool", PURPLE_WOOL: "minecraft:purple_wool",
  CYAN_WOOL: "minecraft:cyan_wool", LIME_WOOL: "minecraft:lime_wool", PINK_WOOL: "minecraft:pink_wool",
  LIGHT_BLUE_WOOL: "minecraft:light_blue_wool", MAGENTA_WOOL: "minecraft:magenta_wool",
};
const WATER = ["minecraft:water", { level: "0" }];
const LAVA = ["minecraft:lava", { level: "0" }];
const CHAIN = ["minecraft:chain", { axis: "y", waterlogged: "false" }];
const stairs = (n, facing = "north", half = "bottom", shape = "straight") => [n, { facing, half, shape, waterlogged: "false" }];
const slab = (n, type = "bottom") => [n, { type, waterlogged: "false" }];

/* ============================ builder ============================ */
class Builder {
  constructor(seed = 0) { this.g = new Map(); this.rng = new RNG(seed); this.palette = []; this.pindex = new Map(); }
  set(x, y, z, name, props, nbt) { this.g.set((x | 0) + "," + (y | 0) + "," + (z | 0), [x | 0, y | 0, z | 0, name, props || null, nbt || null]); }
  fill(x1, x2, y1, y2, z1, z2, name, props) { for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++) for (let z = z1; z <= z2; z++) this.set(x, y, z, name, props); }
  fillRand(x1, x2, y1, y2, z1, z2, choices) { for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++) for (let z = z1; z <= z2; z++) { const c = this.rng.choice(choices); this.set(x, y, z, c[0], c[1]); } }
  hollow(x1, x2, y1, y2, z1, z2, wall, floor, ceil) {
    for (let x = x1; x <= x2; x++) for (let z = z1; z <= z2; z++) { if (floor) this.set(x, y1, z, floor[0], floor[1]); if (ceil) this.set(x, y2, z, ceil[0], ceil[1]); }
    for (let y = y1; y <= y2; y++) {
      for (let x = x1; x <= x2; x++) { this.set(x, y, z1, wall[0], wall[1]); this.set(x, y, z2, wall[0], wall[1]); }
      for (let z = z1; z <= z2; z++) { this.set(x1, y, z, wall[0], wall[1]); this.set(x2, y, z, wall[0], wall[1]); }
    }
  }
  pillar(x, z, y1, y2, name, props) { this.fill(x, x, y1, y2, z, z, name, props); }
  rubble(x1, x2, z1, z2, y, choices, density = 0.15) { for (let x = x1; x <= x2; x++) for (let z = z1; z <= z2; z++) if (this.rng.chance(density)) { const c = this.rng.choice(choices); this.set(x, y, z, c[0], c[1]); } }
  build() {
    let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity, minz = Infinity, maxz = -Infinity;
    for (const [, v] of this.g) { const [x, y, z] = v; if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y; if (z < minz) minz = z; if (z > maxz) maxz = z; }
    if (!isFinite(minx)) return [[1, 1, 1], []];
    const size = [maxx - minx + 1, maxy - miny + 1, maxz - minz + 1];
    const arr = [...this.g.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    const blocks = [];
    for (const v of arr) {
      const [x, y, z, name, props, nbt] = v;
      const pk = Object.keys(props || {}).sort().map(k => k + "=" + props[k]).join(",");
      const key = name + "|" + pk;
      if (!this.pindex.has(key)) { this.pindex.set(key, this.palette.length); this.palette.push([name, props]); }
      const entry = [ [x - minx, y - miny, z - minz], this.pindex.get(key) ];
      if (nbt) entry.nbt = nbt;
      blocks.push(entry);
    }
    return [size, blocks];
  }
}
function toNbt(size, blocks, palette) {
  const palNodes = palette.map(([name, props]) => {
    const f = [["Name", new T(8, name)]];
    if (props) f.push(["Properties", new T(10, Object.keys(props).map(k => [k, new T(8, String(props[k]))]))]);
    return new T(10, f);
  });
  const blockNodes = blocks.map((entry) => {
    const [pos, idx] = entry;
    const f = [["pos", new T(9, [3, [new T(3, pos[0]), new T(3, pos[1]), new T(3, pos[2])]])], ["state", new T(3, idx)]];
    if (entry.nbt) f.push(["nbt", toT(entry.nbt)]);
    return new T(10, f);
  });
  return new T(10, [
    ["DataVersion", new T(3, DATA_VERSION)],
    ["size", new T(9, [3, [new T(3, size[0]), new T(3, size[1]), new T(3, size[2])]])],
    ["palette", new T(9, [10, palNodes])],
    ["blocks", new T(9, [10, blockNodes])],
    ["entities", new T(9, [0, []])],
  ]);
}

/* ============================ helpers ============================ */
function disc(b, cx, cz, y, r, name, props) { for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) if ((x - cx) ** 2 + (z - cz) ** 2 <= r * r) b.set(x, y, z, name, props); }
function ring(b, cx, cz, y, r, th, name, props) { for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) { const d = (x - cx) ** 2 + (z - cz) ** 2; if (d <= r * r && d >= (r - th) * (r - th)) b.set(x, y, z, name, props); } }
function cylinder(b, cx, cz, y1, y2, r, name, props, hollow) {
  for (let y = y1; y <= y2; y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) {
    const d = (x - cx) ** 2 + (z - cz) ** 2;
    if (d <= r * r && (!hollow || d >= (r - 1.2) * (r - 1.2))) b.set(x, y, z, name, props);
  }
}
function arch(b, x, y, z, facing, w, h, mat) {
  // carve an opening w wide, h tall in a wall at (x,z) facing dir
  for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
    if (facing === "north" || facing === "south") b.set(x + i, y + j, z, "minecraft:air");
    else b.set(x, y + j, z + i, "minecraft:air");
  }
}
function lantern(b, x, y, z) { b.set(x, y, z, B.SEA); }
function chainLamp(b, x, y, z) { b.set(x, y, z, CHAIN[0], CHAIN[1]); b.set(x, y - 1, z, B.SEA); }
function tree(b, x, z, baseY, h, trunk, leaf) {
  b.fill(x, x, baseY, baseY + h, z, z, trunk);
  for (let dy = h - 2; dy <= h + 2; dy++) { const r = dy >= h + 1 ? 1 : 2; for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (Math.abs(dx) + Math.abs(dz) <= r + 1) b.set(x + dx, baseY + dy, z + dz, leaf); }
}
function crystalCluster(b, x, y, z, s) {
  b.set(x, y, z, B.BUD);
  for (let i = 0; i < s; i++) { const dx = b.rng.int(-1, 1), dz = b.rng.int(-1, 1), dy = b.rng.int(0, 2); b.set(x + dx, y + dy, z + dz, b.rng.chance(0.5) ? B.AMETHYST : B.BUD); }
}
function waterPool(b, x1, x2, z1, z2, y) { b.fill(x1, x2, y, y, z1, z2, WATER[0], WATER[1]); }

/* ============================ jigsaw ============================ */
function jigsaw(b, x, y, z, orientation, pool, opts = {}) {
  const nbt = {
    id: "minecraft:jigsaw",
    name: opts.name || "street",
    target: opts.target || "street",
    pool,
    final_state: opts.final || "minecraft:air",
    joint: opts.joint || "rollable",
    placement_priority: opts.pl || 0,
    selection_priority: opts.sel || 0,
  };
  b.set(x, y, z, "minecraft:jigsaw", { orientation }, nbt);
}

/* ============================ GHETTO (jigsaw) ============================ */
const PS = 9; // piece size
const ALLEY = [3, 4, 5];
function ghettoShell(b, alley) {
  // solid building mass + floor + ceiling
  b.fill(0, PS - 1, 0, 0, 0, PS - 1, B.COBBDEEP);
  b.fill(0, PS - 1, 5, 5, 0, PS - 1, B.DEEP);
  b.fillRand(0, PS - 1, 1, 4, 0, PS - 1, [[B.MUD_BRICKS, null], [B.PACKED_MUD, null], [B.DEEPSLATE, null], [B.COBBDEEP, null]]);
  const set = new Set();
  for (const [x, z] of alley) { set.add(x + "," + z); for (let y = 1; y <= 4; y++) b.set(x, y, z, "minecraft:air"); b.set(x, 0, z, b.rng.chance(0.18) ? B.GRAVEL : B.COBBDEEP); }
  // building facades facing alleys
  const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  for (const key of set) {
    const [ax, az] = key.split(",").map(Number);
    for (const [dx, dz] of dirs) {
      const bx = ax + dx, bz = az + dz;
      if (bx < 0 || bx >= PS || bz < 0 || bz >= PS || set.has(bx + "," + bz)) continue;
      const r = b.rng.next();
      if (r < 0.22) { b.set(bx, 1, bz, "minecraft:air"); b.set(bx, 2, bz, "minecraft:air"); } // door
      else if (r < 0.42) b.set(bx, 2, bz, b.rng.chance(0.5) ? B.GLASS : B.TINTED); // window
      else if (r < 0.55) b.set(bx, 3, bz, B.GLOW); // lamp
      else if (r < 0.65) b.set(bx, 3, bz, ...stairs(b.rng.choice([B.SPRUCE, B.DARKOAK, B.OAK]), dz === 1 ? "south" : dz === -1 ? "north" : dx === 1 ? "east" : "west")); // awning
      if (b.rng.chance(0.12)) b.set(bx, b.rng.int(1, 3), bz, b.rng.chance(0.5) ? B.MOSSY : B.CRACKED);
    }
  }
  // puddles + rubble + hanging lamps over alley
  for (const key of set) {
    const [x, z] = key.split(",").map(Number);
    if (b.rng.chance(0.10)) b.set(x, 0, z, WATER[0], WATER[1]);
    if (b.rng.chance(0.10)) b.set(x, 1, z, b.rng.choice([B.COBBDEEP, B.GRAVEL, B.MUD_BRICKS]));
    if (b.rng.chance(0.06)) chainLamp(b, x, 4, z);
  }
}
function pieceEntrance(b) {
  ghettoShell(b, ALLEY.map(x => [x, 0]).concat(ALLEY.map(x => [x, 1]), ALLEY.map(x => [x, 2]), ALLEY.map(x => [x, 3]), ALLEY.map(x => [x, 4]), ALLEY.map(x => [x, 5]), ALLEY.map(x => [x, 6]), ALLEY.map(x => [x, 7]), ALLEY.map(x => [x, 8])));
  // gate on south edge (z=8)
  b.fill(2, 6, 1, 4, 8, 8, B.COBBDEEP);
  arch(b, 3, 1, 8, "south", 3, 3, B.COBBDEEP);
  b.set(2, 4, 8, B.SEA); b.set(6, 4, 8, B.SEA);
  b.set(4, 4, 8, B.CHISELED);
  jigsaw(b, 4, 2, 0, "north_up", "madeinabyss:ghetto/streets");
}
function pieceStraight(b) {
  ghettoShell(b, ALLEY.flatMap(x => Array.from({ length: PS }, (_, z) => [x, z])));
  jigsaw(b, 4, 2, 0, "north_up", "madeinabyss:ghetto/streets");
  jigsaw(b, 4, 2, PS - 1, "south_up", "madeinabyss:ghetto/streets");
}
function pieceCorner(b) {
  const cells = [];
  for (let z = 0; z <= 5; z++) for (const x of ALLEY) cells.push([x, z]);
  for (let x = 3; x <= 8; x++) for (const z of ALLEY) cells.push([x, z]);
  ghettoShell(b, cells);
  jigsaw(b, 4, 2, 0, "north_up", "madeinabyss:ghetto/streets");
  jigsaw(b, PS - 1, 2, 4, "east_up", "madeinabyss:ghetto/streets");
}
function pieceT(b) {
  const cells = [];
  for (let z = 0; z <= 8; z++) for (const x of ALLEY) cells.push([x, z]);
  for (let x = 5; x <= 8; x++) for (const z of ALLEY) cells.push([x, z]);
  ghettoShell(b, cells);
  jigsaw(b, 4, 2, 0, "north_up", "madeinabyss:ghetto/streets");
  jigsaw(b, 4, 2, PS - 1, "south_up", "madeinabyss:ghetto/streets");
  jigsaw(b, PS - 1, 2, 4, "east_up", "madeinabyss:ghetto/streets");
}
function pieceCross(b) {
  const cells = [];
  for (let z = 0; z <= 8; z++) for (const x of ALLEY) cells.push([x, z]);
  for (let x = 0; x <= 8; x++) for (const z of ALLEY) cells.push([x, z]);
  ghettoShell(b, cells);
  jigsaw(b, 4, 2, 0, "north_up", "madeinabyss:ghetto/streets");
  jigsaw(b, 4, 2, PS - 1, "south_up", "madeinabyss:ghetto/streets");
  jigsaw(b, 0, 2, 4, "west_up", "madeinabyss:ghetto/streets");
  jigsaw(b, PS - 1, 2, 4, "east_up", "madeinabyss:ghetto/streets");
}
function pieceDeadEnd(b) {
  ghettoShell(b, ALLEY.flatMap(x => Array.from({ length: PS }, (_, z) => [x, z])));
  jigsaw(b, 4, 2, PS - 1, "south_up", "minecraft:empty");
  // blocked north end with rubble
  b.fill(3, 5, 1, 3, 0, 0, B.MUD_BRICKS);
  b.set(4, 2, 0, B.CRACKED);
}
function piecePlaza(b) {
  const cells = [];
  for (let x = 2; x <= 6; x++) for (let z = 2; z <= 6; z++) cells.push([x, z]);
  for (const x of ALLEY) { cells.push([x, 0], [x, 1], [x, 7], [x, 8]); }
  for (const z of ALLEY) { cells.push([0, z], [1, z], [7, z], [8, z]); }
  ghettoShell(b, cells);
  // central monument
  b.fill(4, 4, 1, 2, 4, 4, B.CHISELED);
  b.set(4, 3, 4, B.BUD);
  b.set(4, 4, 4, B.AMETHYST);
  lantern(b, 2, 3, 2); lantern(b, 6, 3, 2); lantern(b, 2, 3, 6); lantern(b, 6, 3, 6);
  jigsaw(b, 4, 2, 0, "north_up", "madeinabyss:ghetto/streets");
  jigsaw(b, 4, 2, PS - 1, "south_up", "madeinabyss:ghetto/streets");
  jigsaw(b, 0, 2, 4, "west_up", "madeinabyss:ghetto/streets");
  jigsaw(b, PS - 1, 2, 4, "east_up", "madeinabyss:ghetto/streets");
}
function pieceMarket(b) {
  const cells = [];
  for (let x = 2; x <= 6; x++) for (let z = 2; z <= 6; z++) cells.push([x, z]);
  for (const x of ALLEY) { cells.push([x, 0], [x, 1], [x, 7], [x, 8]); }
  for (const z of ALLEY) { cells.push([0, z], [1, z], [7, z], [8, z]); }
  ghettoShell(b, cells);
  // market stalls (wool canopies)
  const cols = [B.RED_WOOL, B.YELLOW_WOOL, B.CYAN_WOOL, B.LIME_WOOL, B.ORANGE_WOOL];
  for (const [sx, sz] of [[2, 2], [6, 2], [2, 6], [6, 6]]) {
    b.fill(sx, sx + 1, 1, 1, sz, sz + 1, B.OAK);
    b.fill(sx, sx + 1, 3, 3, sz, sz + 1, b.rng.choice(cols));
    b.set(sx, 2, sz, B.GLOW);
  }
  b.set(4, 1, 4, B.COPPER);
  jigsaw(b, 4, 2, 0, "north_up", "madeinabyss:ghetto/streets");
  jigsaw(b, 4, 2, PS - 1, "south_up", "madeinabyss:ghetto/streets");
  jigsaw(b, 0, 2, 4, "west_up", "madeinabyss:ghetto/streets");
  jigsaw(b, PS - 1, 2, 4, "east_up", "madeinabyss:ghetto/streets");
}

/* ============================ structure builders ============================ */
function guildHall(b) {
  const W = 37, D = 29, H = 24;
  // foundation + plaza
  b.fill(0, W - 1, 0, 1, 0, D - 1, B.CHISELED);
  b.fill(2, W - 3, 2, 2, 2, D - 3, B.STONE);
  // main body
  b.hollow(3, W - 4, 3, 14, 3, D - 4, [B.STONE, null], [B.POLDEEP, null], [B.STONE, null]);
  // grand entrance (south, z=D-4)
  b.fill(15, 21, 3, 8, D - 4, D - 4, B.CHISELED);
  arch(b, 16, 3, D - 4, "south", 5, 4, B.CHISELED);
  b.set(17, 7, D - 4, B.GOLD); b.set(19, 7, D - 4, B.GOLD);
  // entrance stairs
  for (let i = 0; i < 3; i++) b.fill(15 - i, 21 + i, 2, 2, D - 3 + i, D - 3 + i, ...stairs(B.STONE, "south"));
  // corner towers
  for (const [tx, tz] of [[3, 3], [W - 7, 3], [3, D - 7], [W - 7, D - 7]]) {
    b.hollow(tx, tx + 3, 3, 19, tz, tz + 3, [B.CHISELED, null]);
    b.fill(tx - 1, tx + 4, 20, 20, tz - 1, tz + 4, B.CHISELED);
    for (let dx = -1; dx <= 4; dx++) { b.set(tx + dx, 21, tz - 1, B.CHISELED); b.set(tx + dx, 21, tz + 4, B.CHISELED); }
    b.set(tx + 1, 18, tz + 1, B.SEA);
    // windows
    b.set(tx + 1, 10, tz, B.GLASS); b.set(tx + 1, 14, tz, B.GLASS);
  }
  // great hall interior: rows of pillars
  for (let x = 8; x <= W - 9; x += 5) for (const z of [8, D - 9]) { b.pillar(x, z, 3, 12, B.CHISELED); b.set(x, 13, z, B.SEA); }
  // central long table + map
  b.fill(12, W - 13, 3, 3, 13, 15, B.OAK);
  b.fill(13, W - 14, 4, 4, 13, 15, B.BOOKSHELF);
  b.set(18, 4, 14, B.AMETHYST);
  // chandeliers
  for (const x of [12, 18, 24]) { chainLamp(b, x, 12, 8); chainLamp(b, x, 12, D - 9); }
  // library wing (west)
  b.hollow(4, 11, 3, 10, 4, 10, [B.SPRUCE, null], [B.OAK, null], [B.SPRUCE, null]);
  for (let x = 5; x <= 10; x++) { b.set(x, 4, 5, B.BOOKSHELF); b.set(x, 6, 5, B.BOOKSHELF); b.set(x, 8, 5, B.BOOKSHELF); }
  b.set(7, 5, 7, B.CHISELED_BOOKSHELF);
  // quarters (east)
  b.hollow(W - 12, W - 5, 3, 9, 4, 12, [B.DARKOAK, null], [B.SPRUCE, null], [B.DARKOAK, null]);
  for (let z = 5; z <= 11; z += 3) { b.set(W - 11, 4, z, B.WHITE_WOOL); b.set(W - 6, 4, z, B.WHITE_WOOL); }
  // banners
  for (const x of [6, W - 7]) { b.fill(x, x, 15, 18, 4, 4, B.BLUE_WOOL); b.fill(x, x, 15, 18, D - 5, D - 5, B.BLUE_WOOL); }
  // roof
  b.fill(3, W - 4, 15, 15, 3, D - 4, B.DEEP);
  b.fill(6, W - 7, 16, 16, 6, D - 7, B.POLDEEP);
  // central dome
  cylinder(b, W / 2, D / 2, 16, 18, 6, B.CHISELED, null, false);
  disc(b, W / 2, D / 2, 19, 5, B.CHISELED);
  b.set(Math.floor(W / 2), 20, Math.floor(D / 2), B.SEA);
  // entrance lanterns
  lantern(b, 14, 6, D - 4); lantern(b, 22, 6, D - 4);
  b.rubble(2, W - 3, 2, D - 3, 2, [[B.MOSSY, null], [B.CRACKED, null]], 0.05);
}

function greatFallsShrine(b) {
  const W = 39, D = 27, H = 34;
  // cliff mass
  b.fill(0, W - 1, 0, H - 1, 0, 6, B.DEEP);
  b.fill(0, W - 1, 0, H - 1, 0, 6, B.STONE);
  // carve a grotto behind the falls
  b.hollow(6, W - 7, 2, 16, 2, 20, [B.DEEPSLATE, null], [B.COBBDEEP, null], [B.DEEP, null]);
  // water column (waterfall) at center front
  for (let y = 2; y <= H - 2; y++) b.fill(17, 21, y, y, 6, 7, WATER[0], WATER[1]);
  // plunge pool
  b.fill(10, 28, 0, 1, 7, 20, WATER[0], WATER[1]);
  b.fill(9, 29, 0, 0, 6, 21, B.ICE);
  // shrine at top of falls
  b.fill(14, 24, H - 6, H - 6, 2, 8, B.CHISELED);
  for (const x of [15, 23]) { b.pillar(x, 3, H - 5, H - 2, B.CHISELED); b.set(x, H - 1, 3, B.SEA); }
  b.fill(15, 23, H - 2, H - 2, 3, 3, B.GOLD);
  b.set(19, H - 3, 3, B.BUD);
  // side shrines
  for (const sx of [8, 30]) {
    b.fill(sx - 2, sx + 2, 2, 2, 10, 14, B.CHISELED);
    b.pillar(sx - 2, 10, 3, 6, B.CHISELED); b.pillar(sx + 2, 14, 3, 6, B.CHISELED);
    b.set(sx, 3, 12, B.AMETHYST); lantern(b, sx - 2, 5, 10); lantern(b, sx + 2, 5, 14);
  }
  // mossy terraces
  for (let i = 0; i < 60; i++) { const x = b.rng.int(1, W - 2), z = b.rng.int(7, D - 2), y = b.rng.int(2, 12); if (b.g.get(x + "," + y + "," + z)) b.set(x, y, z, b.rng.chance(0.5) ? B.MOSSY : B.MOSS); }
  // crystals in grotto
  for (let i = 0; i < 8; i++) crystalCluster(b, b.rng.int(8, W - 9), 2, b.rng.int(10, 18), 4);
  b.rubble(6, W - 7, 8, 20, 2, [[B.CRACKED, null], [B.COBBDEEP, null]], 0.08);
}

function sunkenCathedral(b) {
  const W = 37, D = 37, H = 26;
  b.hollow(0, W - 1, 0, H - 1, 0, D - 1, [B.DEEP, null], [B.POLDEEP, null], [B.DEEP, null]);
  // nave: rows of columns
  for (let z = 5; z <= D - 6; z += 6) for (const x of [8, W - 9]) { b.pillar(x, z, 1, 12, B.CHISELED); b.set(x, 13, z, B.SEA); b.set(x, 1, z, B.CHISELED); }
  // central aisle water
  b.fill(16, W - 17, 0, 0, 4, D - 5, WATER[0], WATER[1]);
  // altar + dome
  b.fill(15, W - 16, 1, 2, 4, 8, B.CHISELED);
  b.set(18, 3, 6, B.GOLD); b.set(18, 4, 6, B.BUD);
  cylinder(b, W / 2, 6, 14, 16, 8, B.CHISELED, null, true);
  disc(b, W / 2, 6, 17, 7, B.CHISELED);
  b.set(18, 18, 6, B.SEA);
  // side chapels
  for (const sx of [4, W - 5]) for (const sz of [10, 20, 30]) {
    b.hollow(sx - 2, sx + 2, 1, 6, sz - 2, sz + 2, [B.POLDEEP, null], [B.CHISELED, null], [B.DEEP, null]);
    b.set(sx, 2, sz, B.AMETHYST); lantern(b, sx - 2, 4, sz - 2);
  }
  // flooded floor + lilies (moss)
  for (let i = 0; i < 80; i++) { const x = b.rng.int(2, W - 3), z = b.rng.int(2, D - 3); if (b.g.get(x + ",0," + z)?.[3] === "minecraft:water") b.set(x, 1, z, b.rng.chance(0.5) ? B.MOSS_CARPET : B.AZALEA); }
  // grand facade (south)
  b.fill(10, W - 11, 1, 14, D - 2, D - 2, B.CHISELED);
  arch(b, 15, 1, D - 2, "south", 7, 6, B.CHISELED);
  b.set(14, 8, D - 2, B.SEA); b.set(22, 8, D - 2, B.SEA);
  // hanging chains
  for (const x of [12, 18, 24]) chainLamp(b, x, 12, 12);
}

function spiralPrison(b) {
  const R = 11, H = 44;
  const cx = R, cz = R;
  // outer wall
  cylinder(b, cx, cz, 0, H, R + 1, B.DEEP, null, false);
  // hollow interior
  cylinder(b, cx, cz, 1, H - 2, R - 1, "minecraft:air", null, false);
  // floor
  disc(b, cx, cz, 0, R, B.POLDEEP);
  // central pillar
  cylinder(b, cx, cz, 1, H - 1, 2, B.CHISELED, null, false);
  // spiral ramp
  for (let y = 1; y < H - 2; y++) {
    const ang = (y * 0.55) % (Math.PI * 2);
    const px = Math.round(cx + Math.cos(ang) * (R - 3));
    const pz = Math.round(cz + Math.sin(ang) * (R - 3));
    b.fill(px - 1, px + 1, y, y, pz - 1, pz + 1, B.SPRUCE);
    if (y % 4 === 0) b.set(px, y + 1, pz, B.SEA);
  }
  // cells around the wall
  for (let y = 3; y < H - 3; y += 5) {
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      const px = Math.round(cx + Math.cos(ang) * (R - 1));
      const pz = Math.round(cz + Math.sin(ang) * (R - 1));
      b.set(px, y, pz, B.CRACKED);
      if (a % 2 === 0) b.set(px, y + 1, pz, B.GLOW);
    }
  }
  // top light
  disc(b, cx, cz, H - 1, R, B.CHISELED);
  b.set(cx, H - 2, cz, B.SEA);
  // bottom pit water
  disc(b, cx, cz, 0, 3, WATER[0], WATER[1]);
  // rubble
  for (let i = 0; i < 40; i++) { const a = b.rng.range(0, 6.28), rr = b.rng.range(1, R - 2); b.set(Math.round(cx + Math.cos(a) * rr), 1, Math.round(cz + Math.sin(a) * rr), b.rng.choice([B.COBBDEEP, B.CRACKED, B.GRAVEL])); }
}

function colossalForest(b) {
  const W = 41, D = 41, H = 22;
  b.hollow(0, W - 1, 0, H - 1, 0, D - 1, [B.DEEP, null], [B.MOSS, null], [B.DEEP, null]);
  // giant trees
  const trees = [[8, 8], [20, 6], [32, 10], [6, 22], [18, 20], [30, 24], [10, 34], [24, 34], [34, 34]];
  for (const [tx, tz] of trees) {
    const h = b.rng.int(10, 16);
    b.fill(tx - 1, tx + 1, 1, h, tz - 1, tz + 1, B.BONE);
    b.fill(tx, tx, 1, h, tz, tz, B.DARKOAK);
    // roots
    for (const [dx, dz] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, 1]]) b.set(tx + dx, 1, tz + dz, B.HANGROOT);
    // canopy
    for (let dy = h - 3; dy <= h + 2; dy++) { const r = dy >= h ? 2 : 3; for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (Math.abs(dx) + Math.abs(dz) <= r + 1) b.set(tx + dx, dy, tz + dz, b.rng.chance(0.5) ? B.MOSS : B.AZALEA); }
    // hanging vines/roots
    for (let i = 0; i < 6; i++) { const dx = b.rng.int(-3, 3), dz = b.rng.int(-3, 3); b.set(tx + dx, h - 2, tz + dz, B.HANGROOT); }
    lantern(b, tx, h - 4, tz);
  }
  // central shrine
  b.fill(18, 22, 1, 1, 18, 22, B.CHISELED);
  b.set(20, 2, 20, B.BUD); b.set(20, 3, 20, B.AMETHYST);
  for (const [dx, dz] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) b.set(20 + dx, 1, 20 + dz, B.SEA);
  // ground foliage + water
  for (let i = 0; i < 120; i++) { const x = b.rng.int(1, W - 2), z = b.rng.int(1, D - 2); b.set(x, 1, z, b.rng.choice([B.MOSS_CARPET, B.AZALEA, B.FLOWAZ, B.MOSS])); }
  waterPool(b, 3, 7, 30, 36, 0); waterPool(b, 30, 37, 3, 8, 0);
  for (let i = 0; i < 20; i++) b.set(b.rng.int(2, W - 3), b.rng.int(2, 8), b.rng.int(2, D - 3), B.GLOW);
  // entrance
  b.fill(20, 20, 1, 3, 0, 0, B.POLDEEP);
}

function goldenPalace(b) {
  const W = 41, D = 33, H = 28;
  b.fill(0, W - 1, 0, 1, 0, D - 1, B.CHISELED);
  b.fill(2, W - 3, 2, 2, 2, D - 3, B.GOLD);
  b.hollow(4, W - 5, 3, 16, 4, D - 5, [B.COPPER, null], [B.SMOOTH_QUARTZ, null], [B.GOLD, null]);
  // grand facade with columns
  for (let x = 6; x <= W - 7; x += 4) { b.pillar(x, D - 5, 3, 14, B.CHISELED); b.set(x, 15, D - 5, B.GOLD); }
  b.fill(6, W - 7, 15, 15, D - 5, D - 5, B.GOLD);
  arch(b, 17, 3, D - 5, "south", 7, 6, B.GOLD);
  // golden dome
  cylinder(b, W / 2, D / 2, 17, 20, 9, B.GOLD, null, true);
  disc(b, W / 2, D / 2, 21, 8, B.GOLD);
  b.set(Math.floor(W / 2), 22, Math.floor(D / 2), B.SEA);
  // side wings
  for (const sx of [4, W - 12]) {
    b.hollow(sx, sx + 7, 3, 12, 4, 14, [B.COPPER, null], [B.SMOOTH_QUARTZ, null], [B.GOLD, null]);
    for (let z = 5; z <= 13; z += 3) b.set(sx + 3, 4, z, B.AMETHYST);
    b.fill(sx, sx + 7, 13, 13, 4, 14, B.WEXCOPPER);
  }
  // throne room
  b.fill(17, 23, 3, 3, 6, 12, B.RED_WOOL);
  b.set(20, 4, 7, B.GOLD); b.set(20, 5, 7, B.BUD);
  for (const x of [17, 23]) { b.pillar(x, 6, 4, 10, B.CHISELED); b.set(x, 11, 6, B.SEA); }
  // fountains
  for (const [fx, fz] of [[10, 24], [30, 24]]) { b.fill(fx - 1, fx + 1, 2, 2, fz - 1, fz + 1, B.PRISMARINE); b.set(fx, 3, fz, B.SEA); }
  // banners
  for (const x of [8, W - 9]) b.fill(x, x, 12, 16, D - 5, D - 5, B.PURPLE_WOOL);
  // gardens
  for (let i = 0; i < 60; i++) { const x = b.rng.int(2, W - 3), z = b.rng.int(2, D - 3); if (b.g.get(x + ",2," + z)?.[3] === B.GOLD) b.set(x, 3, z, b.rng.chance(0.5) ? B.AZALEA : B.FLOWAZ); }
  b.rubble(2, W - 3, 2, D - 3, 2, [[B.CRACKED, null]], 0.04);
}

function relicVault(b) {
  const W = 33, D = 33, H = 20;
  b.hollow(0, W - 1, 0, H - 1, 0, D - 1, [B.DEEP, null], [B.POLDEEP, null], [B.DEEP, null]);
  // concentric rings
  ring(b, W / 2, D / 2, 1, 14, 1, B.CHISELED);
  ring(b, W / 2, D / 2, 1, 9, 1, B.CHISELED);
  // central vault
  cylinder(b, W / 2, D / 2, 1, 6, 4, B.CHISELED, null, true);
  disc(b, W / 2, D / 2, 1, 3, B.GOLD);
  b.set(16, 2, 16, B.BUD); b.set(16, 3, 16, B.AMETHYST); b.set(16, 4, 16, B.GOLD);
  // treasure piles
  for (let i = 0; i < 40; i++) { const a = b.rng.range(0, 6.28), rr = b.rng.range(5, 13); b.set(Math.round(W / 2 + Math.cos(a) * rr), 1, Math.round(D / 2 + Math.sin(a) * rr), b.rng.choice([B.GOLD, B.RAWGOLD, B.COPPER, B.AMETHYST])); }
  // pillars + light
  for (let a = 0; a < 8; a++) { const ang = (a / 8) * 6.28; const px = Math.round(W / 2 + Math.cos(ang) * 12), pz = Math.round(D / 2 + Math.sin(ang) * 12); b.pillar(px, pz, 1, 8, B.CHISELED); b.set(px, 9, pz, B.SEA); }
  // entrance corridor
  b.fill(15, 17, 1, 4, 0, 3, B.POLDEEP);
  arch(b, 15, 1, 0, "north", 3, 3, B.POLDEEP);
  // ceiling chains
  for (const x of [12, 20]) chainLamp(b, x, 12, 16);
  b.rubble(2, W - 3, 2, D - 3, 1, [[B.CRACKED, null], [B.COBBDEEP, null]], 0.06);
}

function beastHive(b) {
  const W = 37, D = 37, H = 22;
  b.hollow(0, W - 1, 0, H - 1, 0, D - 1, [B.DEEP, null], [B.COBBDEEP, null], [B.DEEP, null]);
  // organic blobs (sculk + bone)
  const blobs = [[9, 9], [18, 12], [27, 9], [12, 22], [24, 24], [30, 28], [8, 30]];
  for (const [bx, bz] of blobs) {
    const r = b.rng.int(3, 5);
    for (let x = bx - r; x <= bx + r; x++) for (let z = bz - r; z <= bz + r; z++) for (let y = 1; y <= r; y++) {
      const d = (x - bx) ** 2 + (z - bz) ** 2 + (y - r / 2) ** 2;
      if (d <= r * r && b.rng.chance(0.85)) b.set(x, y, z, b.rng.chance(0.6) ? B.SCULK : B.BONE);
    }
    b.set(bx, r + 1, bz, B.CRYOBS);
    crystalCluster(b, bx, 1, bz, 3);
  }
  // organic tendrils on floor
  for (let i = 0; i < 60; i++) { const x = b.rng.int(2, W - 3), z = b.rng.int(2, D - 3); if (b.g.get(x + ",1," + z)?.[3] === "minecraft:air") b.set(x, 1, z, b.rng.chance(0.5) ? B.SCULK : B.CRYOBS); }
  // central heart
  b.fill(16, 20, 1, 4, 16, 20, B.SCULK);
  b.set(18, 5, 18, B.CRYOBS); b.set(18, 6, 18, B.BUD);
  for (const [dx, dz] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) b.set(18 + dx, 2, 18 + dz, B.SEA);
  // entrance
  b.fill(18, 18, 1, 3, 0, 0, B.POLDEEP);
  // ambient glow
  for (let i = 0; i < 16; i++) b.set(b.rng.int(2, W - 3), b.rng.int(2, 6), b.rng.int(2, D - 3), B.GLOW);
}

function abyssMonument(b) {
  const W = 37, D = 37, H = 30;
  b.fill(0, W - 1, 0, 1, 0, D - 1, B.CHISELED);
  // stepped pyramid base
  for (let i = 0; i < 4; i++) b.fill(i * 2, W - 1 - i * 2, 2 + i, 2 + i, i * 2, D - 1 - i * 2, i % 2 ? B.POLDEEP : B.CHISELED);
  // central obelisk
  b.fill(16, 20, 6, 24, 16, 20, B.OBS);
  b.fill(17, 19, 6, 26, 17, 19, B.CRYOBS);
  b.set(18, 27, 18, B.SEA);
  // four corner statues (bone)
  for (const [sx, sz] of [[6, 6], [30, 6], [6, 30], [30, 30]]) {
    b.fill(sx - 1, sx + 1, 2, 8, sz - 1, sz + 1, B.BONE);
    b.set(sx, 9, sz, B.CRACKED); b.set(sx - 1, 7, sz, B.GLOW); b.set(sx + 1, 7, sz, B.GLOW);
  }
  // arena ring
  ring(b, W / 2, D / 2, 2, 15, 1, B.CHISELED);
  for (let a = 0; a < 12; a++) { const ang = (a / 12) * 6.28; const px = Math.round(W / 2 + Math.cos(ang) * 15), pz = Math.round(D / 2 + Math.sin(ang) * 15); b.set(px, 3, pz, B.SEA); }
  // stairs on south
  for (let i = 0; i < 4; i++) b.fill(16 - i, 20 + i, 2, 2, D - 1 - i, D - 1 - i, ...stairs(B.CHISELED, "south"));
  // amethyst veins
  for (let i = 0; i < 12; i++) crystalCluster(b, b.rng.int(4, W - 5), 2, b.rng.int(4, D - 5), 3);
  b.rubble(2, W - 3, 2, D - 3, 2, [[B.CRACKED, null], [B.MOSSY, null]], 0.05);
}

/* ============================ registry ============================ */
const SINGLES = [
  ["guild_hall", guildHall, "surface", 40, 18, 1001, "beard_thin"],
  ["great_falls_shrine", greatFallsShrine, "surface", 44, 20, 1002, "beard_thin"],
  ["sunken_cathedral", sunkenCathedral, "underground", 40, 18, 1003, "beard_box"],
  ["spiral_prison", spiralPrison, "underground", 36, 16, 1004, "beard_box"],
  ["colossal_forest", colossalForest, "underground", 44, 20, 1005, "beard_box"],
  ["golden_palace", goldenPalace, "surface", 44, 20, 1006, "beard_thin"],
  ["relic_vault", relicVault, "underground", 36, 16, 1007, "beard_box"],
  ["beast_hive", beastHive, "underground", 40, 18, 1008, "beard_box"],
  ["abyss_monument", abyssMonument, "surface", 40, 18, 1009, "beard_thin"],
];
const GHETTO_PIECES = [
  ["entrance", pieceEntrance],
  ["straight", pieceStraight],
  ["corner", pieceCorner],
  ["tjunction", pieceT],
  ["cross", pieceCross],
  ["deadend", pieceDeadEnd],
  ["plaza", piecePlaza],
  ["market", pieceMarket],
];

function dumpJson(file, obj) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(obj, null, 2) + "\n"); }

function writeStructure(name, kind, spacing, sep, salt, adapt, startPool, size, maxDist) {
  const startHeight = kind === "surface"
    ? { type: "minecraft:uniform", min_inclusive: { absolute: -4 }, max_inclusive: { absolute: 4 } }
    : { type: "minecraft:uniform", min_inclusive: { absolute: -24 }, max_inclusive: { absolute: -8 } };
  const project = kind === "surface" ? "WORLD_SURFACE_WG" : "OCEAN_FLOOR_WG";
  dumpJson(path.join(DATA, "worldgen", "structure", name + ".json"), {
    type: "minecraft:jigsaw", start_pool: startPool, size: size || 1,
    max_distance_from_center: maxDist || 24, use_expansion_hack: !!size,
    start_height: startHeight, project_start_to_heightmap: project,
    biomes: "#madeinabyss:has_structure/" + name,
    step: kind === "surface" ? "surface_structures" : "underground_structures",
    terrain_adaptation: adapt,
  });
  dumpJson(path.join(DATA, "worldgen", "structure_set", name + ".json"), {
    structures: [{ structure: "madeinabyss:" + name, weight: 1 }],
    placement: { type: "minecraft:random_spread", salt, spacing, separation: sep, spread_type: "linear" },
  });
  dumpJson(path.join(DATA, "tags", "worldgen", "biome", "has_structure", name + ".json"),
    { values: ["#minecraft:is_overworld", "#madeinabyss:abyss_biomes"] });
}

function main() {
  const manifest = [];
  // singles
  SINGLES.forEach(([name, fn, kind, spacing, sep, salt, adapt], idx) => {
    const b = new Builder(5000 + idx);
    fn(b);
    const [size, blocks] = b.build();
    writeNbt(path.join(DATA, "structures", name + ".nbt"), toNbt(size, blocks, b.palette));
    const startPool = "madeinabyss:" + name + "/start";
    dumpJson(path.join(DATA, "worldgen", "template_pool", name + ".json"), {
      fallback: "minecraft:empty",
      elements: [{ weight: 1, element: { element_type: "minecraft:single_pool_element", location: "madeinabyss:" + name, projection: "rigid", processors: "minecraft:empty" } }],
    });
    writeStructure(name, kind, spacing, sep, salt, adapt, startPool);
    manifest.push({ name, kind, size, blocks: blocks.length });
    console.log("built " + name.padEnd(22) + " size=" + size.join("x") + " blocks=" + blocks.length);
  });

  // ghetto (jigsaw)
  const gIdx = 9000;
  GHETTO_PIECES.forEach(([pname, fn], i) => {
    const b = new Builder(gIdx + i);
    fn(b);
    const [size, blocks] = b.build();
    writeNbt(path.join(DATA, "structures", "ghetto", pname + ".nbt"), toNbt(size, blocks, b.palette));
    console.log("built ghetto/" + pname.padEnd(14) + " size=" + size.join("x") + " blocks=" + blocks.length);
  });
  const pool = (loc, weight) => ({ weight, element: { element_type: "minecraft:single_pool_element", location: "madeinabyss:ghetto/" + loc, projection: "rigid", processors: "minecraft:empty" } });
  dumpJson(path.join(DATA, "worldgen", "template_pool", "ghetto", "start.json"), {
    fallback: "minecraft:empty", elements: [pool("entrance", 1)],
  });
  dumpJson(path.join(DATA, "worldgen", "template_pool", "ghetto", "streets.json"), {
    fallback: "minecraft:empty",
    elements: [pool("straight", 5), pool("corner", 5), pool("tjunction", 3), pool("cross", 2), pool("deadend", 2), pool("plaza", 1), pool("market", 1)],
  });
  writeStructure("ghetto", "underground", 36, 16, 4242, "beard_box", "madeinabyss:ghetto/start", 26, 64);
  manifest.push({ name: "ghetto", kind: "underground", pieces: GHETTO_PIECES.length, jigsaw: true });
  console.log("built ghetto (jigsaw, " + GHETTO_PIECES.length + " pieces)");

  dumpJson(path.join(DATA, "tags", "worldgen", "biome", "abyss_biomes.json"), { values: [] });
  dumpJson(path.join(ROOT, "pack.mcmeta"), { pack: { pack_format: 48, description: "Made in Abyss themed structures v2 (NeoForge 1.21.1)" } });
  dumpJson(path.join(ROOT, "manifest.json"), manifest);
  console.log("done -> " + ROOT);
}
main();