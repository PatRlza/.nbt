#!/usr/bin/env node
/*
 * Ancient Hall — a single, mega-detailed standalone .nbt structure.
 * A grand, well-preserved ancient basilica of a rich lost civilization:
 * massive fluted columns, arches, a coffered fresco ceiling, layered wall
 * frescoes with dado + frieze + cornice + clerestory, a reflecting pool,
 * a raised inner sanctum with a colossal statue and treasure, side archives,
 * a mezzanine balcony with balustrades and grand stairs, chandeliers, banners.
 * Output: nbt_structures/ancient_hall.nbt  (single file, insert with a structure block)
 */
"use strict";
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "nbt_structures", "ancient_hall.nbt");
const DATA_VERSION = 3955;

/* NBT writer */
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
function toT(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof T) return v;
  if (typeof v === "string") return new T(8, v);
  if (typeof v === "boolean") return new T(1, v ? 1 : 0);
  if (typeof v === "number") return new T(Number.isInteger(v) ? 3 : 6, v);
  if (Array.isArray(v)) { if (!v.length) return new T(9, [0, []]); const et = toT(v[0]).t; return new T(9, [et, v.map(toT)]); }
  return new T(10, Object.entries(v).map(([k, val]) => [k, toT(val)]));
}
function writeNbt(file, root) { const buf = Buffer.concat([header(10, ""), payload(root)]); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, zlib.gzipSync(buf)); }
function toNbt(size, blocks, palette) {
  const pal = palette.map(([name, props]) => { const f = [["Name", new T(8, name)]]; if (props) f.push(["Properties", new T(10, Object.keys(props).map(k => [k, new T(8, String(props[k]))]))]); return new T(10, f); });
  const bl = blocks.map(e => { const [pos, idx] = e; const f = [["pos", new T(9, [3, [new T(3, pos[0]), new T(3, pos[1]), new T(3, pos[2])]])], ["state", new T(3, idx)]]; if (e.nbt) f.push(["nbt", toT(e.nbt)]); return new T(10, f); });
  return new T(10, [["DataVersion", new T(3, DATA_VERSION)], ["size", new T(9, [3, [new T(3, size[0]), new T(3, size[1]), new T(3, size[2])]])], ["palette", new T(9, [10, pal])], ["blocks", new T(9, [10, bl])], ["entities", new T(9, [0, []])]]);
}

/* RNG */
class RNG { constructor(s) { this.s = s >>> 0; } next() { this.s = (this.s + 0x6D2B79F5) >>> 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } int(a, b) { return a + Math.floor(this.next() * (b - a + 1)); } chance(p) { return this.next() < p; } choice(a) { return a[Math.floor(this.next() * a.length)]; } }

/* palette */
const B = {
  QUARTZ: "minecraft:quartz_block", CHQ: "minecraft:chiseled_quartz_block", SMQ: "minecraft:smooth_quartz", PILLAR: "minecraft:quartz_pillar",
  CALCITE: "minecraft:calcite", POLDEEP: "minecraft:polished_deepslate", DEEP: "minecraft:deepslate_bricks", CHISELED: "minecraft:chiseled_stone_bricks",
  GOLD: "minecraft:gold_block", COPPER: "minecraft:copper_block", OXCOPPER: "minecraft:oxidized_copper", WEXCOPPER: "minecraft:weathered_copper",
  AMETHYST: "minecraft:amethyst_block", BUD: "minecraft:budding_amethyst", SEA: "minecraft:sea_lantern", GLOW: "minecraft:glowstone",
  BONE: "minecraft:bone_block", GLASS: "minecraft:glass", TINTED: "minecraft:tinted_glass",
  DARKOAK: "minecraft:dark_oak_planks", SPRUCE: "minecraft:spruce_planks", OAK: "minecraft:oak_planks",
  WHITE: "minecraft:white_wool", RED: "minecraft:red_wool", BLUE: "minecraft:blue_wool", YELLOW: "minecraft:yellow_wool",
  GREEN: "minecraft:green_wool", BLACK: "minecraft:black_wool", BROWN: "minecraft:brown_wool", ORANGE: "minecraft:orange_wool",
  PURPLE: "minecraft:purple_wool", CYAN: "minecraft:cyan_wool", LIME: "minecraft:lime_wool", PINK: "minecraft:pink_wool",
  LBLUE: "minecraft:light_blue_wool", MAGENTA: "minecraft:magenta_wool", GRAY: "minecraft:light_gray_wool",
  RED_T: "minecraft:red_terracotta", ORANGE_T: "minecraft:orange_terracotta", YELLOW_T: "minecraft:yellow_terracotta",
  CYAN_T: "minecraft:cyan_terracotta", BLUE_T: "minecraft:blue_terracotta", PURPLE_T: "minecraft:purple_terracotta",
  WHITE_T: "minecraft:white_terracotta", BLACK_T: "minecraft:black_terracotta", BROWN_T: "minecraft:brown_terracotta",
  LANTERN: "minecraft:lantern", BELL: "minecraft:bell", CHAIN: "minecraft:chain",
  CHEST: "minecraft:chest", BARREL: "minecraft:barrel", BOOKSHELF: "minecraft:bookshelf", CHB: "minecraft:chiseled_bookshelf",
  CART: "minecraft:cartography_table", LECTERN: "minecraft:lectern", POT: "minecraft:flower_pot", FLOWAZ: "minecraft:flowering_azalea",
  WATER: "minecraft:water", VINE: "minecraft:vine", MOSS: "minecraft:moss_block", MOSSY: "minecraft:mossy_stone_bricks", CRACKED: "minecraft:cracked_stone_bricks",
  C_ROSELAMP: "create:rose_quartz_lamp", C_NIXIE: "create:nixie_tube", C_GIRDER: "create:metal_girder",
};
const WATER = ["minecraft:water", { level: "0" }];
const CHAINP = ["minecraft:chain", { axis: "y", waterlogged: "false" }];
const stairs = (n, facing = "north", half = "bottom", shape = "straight") => [n, { facing, half, shape, waterlogged: "false" }];

/* builder */
class Builder {
  constructor(seed = 1) { this.g = new Map(); this.rng = new RNG(seed); this.palette = []; this.pindex = new Map(); }
  set(x, y, z, name, props, nbt) { if (name === undefined) throw new Error("undefined block at " + x + "," + y + "," + z); this.g.set((x | 0) + "," + (y | 0) + "," + (z | 0), [x | 0, y | 0, z | 0, name, props || null, nbt || null]); }
  fill(x1, x2, y1, y2, z1, z2, name, props) { for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++) for (let z = z1; z <= z2; z++) this.set(x, y, z, name, props); }
  build() {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity, e = Infinity, f = -Infinity;
    for (const [, v] of this.g) { const [x, y, z] = v; if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; if (z < e) e = z; if (z > f) f = z; }
    const size = [b - a + 1, d - c + 1, f - e + 1];
    const arr = [...this.g.values()].sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
    const blocks = [];
    for (const v of arr) { const [x, y, z, name, props, nbt] = v; const pk = Object.keys(props || {}).sort().map(k => k + "=" + props[k]).join(","); const key = name + "|" + pk; if (!this.pindex.has(key)) { this.pindex.set(key, this.palette.length); this.palette.push([name, props]); } const en = [[x - a, y - c, z - e], this.pindex.get(key)]; if (nbt) en.nbt = nbt; blocks.push(en); }
    return [size, blocks];
  }
}

/* helpers */
function chest(b, x, y, z, items, facing = "south") { const nodes = items.map(([s, id, c, tag]) => { const f = [["Slot", new T(1, s)], ["id", new T(8, id)], ["Count", new T(1, c)]]; if (tag) f.push(["tag", toT(tag)]); return new T(10, f); }); b.set(x, y, z, B.CHEST, { facing, type: "single", waterlogged: "false" }, { id: "minecraft:chest", Items: new T(9, [10, nodes]) }); }
function barrel(b, x, y, z) { b.set(x, y, z, B.BARREL, { facing: "up", open: "false" }); }
function chainLamp(b, x, y, z) { b.set(x, y, z, CHAINP[0], CHAINP[1]); b.set(x, y - 1, z, B.SEA); }
function disc(b, cx, cz, y, r, name, props) { for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) if ((x - cx) ** 2 + (z - cz) ** 2 <= r * r) b.set(x, y, z, name, props); }
function ring(b, cx, cz, y, r, th, name, props) { for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) { const d = (x - cx) ** 2 + (z - cz) ** 2; if (d <= r * r && d >= (r - th) * (r - th)) b.set(x, y, z, name, props); } }

/* ===== dimensions ===== */
const X0 = 0, X1 = 63, Z0 = 0, Z1 = 47, YF = 0, YC = 30; // floor 0, ceiling 30
const NAVE_L = 15, NAVE_R = 48; // nave interior x
const COL_L = 13, COL_R = 50; // colonnade centers

/* ---------- columns ---------- */
function column(b, x, z) {
  b.fill(x - 1, x + 1, YF + 1, YF + 1, z - 1, z + 1, B.POLDEEP); // plinth
  b.fill(x - 1, x + 1, YF + 2, YF + 2, z - 1, z + 1, B.CHQ); // base
  for (let y = YF + 3; y <= 24; y++) { b.set(x, y, z, B.QUARTZ); b.set(x + 1, y, z, B.CALCITE); b.set(x, y, z + 1, B.CALCITE); b.set(x + 1, y, z + 1, B.QUARTZ); }
  b.fill(x - 1, x + 1, 25, 25, z - 1, z + 1, B.GOLD); // capital gold
  b.fill(x - 1, x + 1, 26, 26, z - 1, z + 1, B.CHQ);
  b.fill(x - 1, x + 1, 27, YC - 1, z - 1, z + 1, B.QUARTZ); // to ceiling
}
function archBetween(b, x, z1, z2) {
  // entablature + a shallow arch spanning two columns along z
  b.fill(x, x + 1, 27, YC - 1, z1, z2, B.QUARTZ);
  b.fill(x, x + 1, 27, 27, z1, z2, B.GOLD);
  for (let z = z1; z <= z2; z++) { b.set(x, 26, z, B.CHQ); b.set(x + 1, 26, z, B.CHQ); }
}

/* ---------- walls with layered fresco ---------- */
function frescoWall(b, x, z, along, y1, y2, seed) {
  // along: 'x' wall runs along x at fixed z ; 'z' wall runs along z at fixed x
  const rng = new RNG(seed);
  const motif = [B.CYAN_T, B.PURPLE_T, B.RED_T, B.YELLOW_T, B.BLUE_T];
  for (let y = y1; y <= y2; y++) {
    for (let t = 0; t < (along === "x" ? (X1 - X0 + 1) : (Z1 - Z0 + 1)); t++) {
      const xx = along === "x" ? X0 + t : x;
      const zz = along === "x" ? z : Z0 + t;
      let blk;
      if (y <= YF + 2) blk = B.POLDEEP; // dado
      else if (y <= 8) { // frieze with repeating motif (diamond)
        const m = (t % 6);
        blk = (m === 0 || m === 3) ? B.GOLD : ((m === 1 || m === 5) ? B.CHQ : motif[(Math.floor(t / 6) + y) % motif.length]);
      } else if (y === 9) blk = B.GOLD; // cornice
      else if (y <= 13) blk = ((t % 3 === 0) ? B.GOLD : B.GLASS); // clerestory
      else blk = B.CHQ;
      b.set(xx, y, zz, blk);
    }
  }
}

/* ---------- ceiling fresco (sun/star) ---------- */
function ceilingFresco(b) {
  const cx = (NAVE_L + NAVE_R) / 2, cz = (8 + 40) / 2;
  const rings = [B.GOLD, B.ORANGE, B.RED, B.YELLOW, B.CYAN, B.BLUE, B.PURPLE, B.GOLD];
  for (let x = NAVE_L; x <= NAVE_R; x++) for (let z = 7; z <= 41; z++) {
    const d = Math.sqrt((x - cx) ** 2 + (z - cz) ** 2);
    let blk = rings[Math.min(rings.length - 1, Math.floor(d / 3)) % rings.length];
    // star rays
    const ang = Math.atan2(z - cz, x - cx);
    if (d < 12 && Math.abs(Math.sin(ang * 4)) < 0.25) blk = B.WHITE;
    b.set(x, YC, z, blk);
  }
  // gold ribs / coffers
  for (let x = NAVE_L; x <= NAVE_R; x += 6) for (let z = 7; z <= 41; z++) b.set(x, YC, z, B.GOLD);
  for (let z = 7; z <= 41; z += 6) for (let x = NAVE_L; x <= NAVE_R; x++) b.set(x, YC, z, B.GOLD);
  // border meander around nave ceiling
  for (let x = NAVE_L; x <= NAVE_R; x++) { b.set(x, YC, 7, B.GOLD); b.set(x, YC, 41, B.GOLD); }
  for (let z = 7; z <= 41; z++) { b.set(NAVE_L, YC, z, B.GOLD); b.set(NAVE_R, YC, z, B.GOLD); }
}

/* ---------- statue ---------- */
function statue(b, x, z, y, h, mat) {
  b.fill(x - 1, x + 1, y, y, z - 1, z + 1, B.CHQ); // pedestal
  b.fill(x - 1, x + 1, y + 1, y + 1, z - 1, z + 1, B.GOLD);
  b.fill(x, x, y + 2, y + h - 2, z, z, mat); // body
  b.set(x - 1, y + h - 2, z, mat); b.set(x + 1, y + h - 2, z, mat); // arms
  b.set(x, y + h - 1, z, B.BONE); // head
  b.set(x, y + h, z, B.GOLD); // crown
}

/* ---------- chandelier ---------- */
function chandelier(b, x, z) {
  b.set(x, YC - 1, z, CHAINP[0], CHAINP[1]);
  b.set(x, YC - 2, z, CHAINP[0], CHAINP[1]);
  b.set(x, YC - 3, z, B.GOLD);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { b.set(x + dx, YC - 3, z + dz, B.SEA); b.set(x + dx, YC - 4, z + dz, B.C_ROSELAMP); }
  b.set(x, YC - 4, z, B.SEA);
}

/* ===== build ===== */
function build() {
  const b = new Builder(1234);
  // 1. hollow interior + shell
  b.fill(X0, X1, YF, YC, Z0, Z1, "minecraft:air");
  // floor (base) with mosaic
  for (let x = X0; x <= X1; x++) for (let z = Z0; z <= Z1; z++) {
    const d = Math.min(x - X0, X1 - x, z - Z0, Z1 - z);
    let f = B.SMQ;
    if (d === 0) f = B.POLDEEP; else if (d === 1) f = B.CHQ; else if (d === 2) f = B.GOLD;
    else { const cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2; const dd = Math.sqrt((x - cx) ** 2 + (z - cz) ** 2); f = (Math.floor(dd) % 4 === 0) ? B.CALCITE : B.SMQ; }
    b.set(x, YF, z, f);
  }
  // outer walls (fresco) + ceiling base
  frescoWall(b, 0, Z0, "x", YF + 1, YC - 1, 11); // north wall (z=0)
  frescoWall(b, 0, Z1, "x", YF + 1, YC - 1, 12); // south wall (z=Z1)
  frescoWall(b, X0, 0, "z", YF + 1, YC - 1, 13); // west wall (x=0)
  frescoWall(b, X1, 0, "z", YF + 1, YC - 1, 14); // east wall (x=X1)
  b.fill(X0, X1, YC, YC, Z0, Z1, B.CHQ); // ceiling base
  ceilingFresco(b);

  // 2. colonnades + arches
  const zs = [8, 16, 24, 32, 40];
  for (const z of zs) { column(b, COL_L, z); column(b, COL_R, z); }
  for (let i = 0; i < zs.length - 1; i++) { archBetween(b, COL_L, zs[i], zs[i + 1]); archBetween(b, COL_R, zs[i], zs[i + 1]); }

  // 3. grand entrance (south) + steps
  b.fill(28, 35, YF + 1, 8, Z1, Z1, B.CHQ);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) b.set(29 + i, YF + 1 + j, Z1, "minecraft:air");
  b.fill(28, 35, 8, 8, Z1, Z1, B.GOLD);
  for (let s = 0; s < 3; s++) b.fill(27 - s, 36 + s, YF, YF, Z1 + 1 + s, Z1 + 1 + s, ...stairs(B.CHQ, "south"));

  // 4. reflecting pool (center of nave)
  b.fill(26, 37, YF, YF, 18, 28, WATER[0], WATER[1]);
  ring(b, 31.5, 23, YF + 1, 7, 1, B.CHQ);
  statue(b, 31, 23, YF + 1, 5, B.QUARTZ);
  for (const [dx, dz] of [[-6, 0], [6, 0], [0, -5], [0, 5]]) b.set(31 + dx, YF + 2, 23 + dz, B.SEA);

  // 5. mezzanine balconies over the side aisles + balustrades + grand stairs
  for (const side of [0, 1]) {
    const bx1 = side === 0 ? X0 + 1 : COL_R + 2; // inner edge of aisle
    const bx2 = side === 0 ? COL_L - 2 : X1 - 1; // outer edge
    b.fill(bx1, bx2, 14, 14, 6, 42, B.CHQ); // balcony floor (covers aisle)
    const railx = side === 0 ? bx2 : bx1; // balustrade toward nave
    for (let z = 6; z <= 42; z++) { b.set(railx, 15, z, B.QUARTZ); if (z % 2 === 0) b.set(railx, 16, z, B.GOLD); }
    for (let z = 8; z <= 40; z += 8) b.fill(railx, railx, 11, 13, z, z, B.CHQ); // brackets
  }
  // grand stairs rising within the aisles to the balcony (top step merges into balcony floor)
  for (const side of [0, 1]) {
    const sx = side === 0 ? X0 + 2 : X1 - 5;
    for (let st = 0; st < 13; st++) { const y = YF + 1 + st; b.fill(sx, sx + 3, y, y, 40 - st, 40 - st, ...stairs(B.CHQ, "south")); }
  }

  // 6. north inner sanctum (raised dais) + colossal statue + altar + treasure
  b.fill(NAVE_L, NAVE_R, YF + 1, YF + 2, 1, 6, B.CHQ);
  b.fill(NAVE_L, NAVE_R, YF + 2, YF + 2, 1, 6, B.GOLD);
  statue(b, 31, 3, YF + 3, 8, B.QUARTZ);
  b.fill(28, 34, YF + 3, YF + 3, 5, 5, B.GOLD); // altar
  b.set(31, YF + 4, 5, B.AMETHYST); b.set(31, YF + 5, 5, B.BUD);
  chest(b, 24, YF + 3, 4, [[0, "minecraft:gold_ingot", 6], [1, "minecraft:amethyst_shard", 4], [2, "minecraft:book", 1], [3, "minecraft:map", 1]]);
  chest(b, 38, YF + 3, 4, [[0, "minecraft:diamond", 2], [1, "minecraft:gold_ingot", 4]]);
  for (const x of [20, 42]) { b.set(x, YF + 3, 3, B.SEA); b.set(x, YF + 4, 3, B.C_ROSELAMP); }
  // sanctum columns (smaller)
  for (const x of [22, 40]) column(b, x, 6);

  // 7. side archives (west & east ground rooms) with shelves, scribe desks, lecterns
  for (const side of [0, 1]) {
    const rx = side === 0 ? X0 + 1 : X1 - 8;
    b.fill(rx, rx + 6, YF + 1, 10, 10, 20, "minecraft:air"); // carve room
    b.fill(rx - 1, rx + 7, YF + 1, 10, 9, 9, B.CHQ); // wall
    b.fill(rx - 1, rx + 7, YF + 1, 10, 21, 21, B.CHQ);
    b.fill(rx - 1, rx - 1, YF + 1, 10, 9, 21, B.CHQ);
    b.fill(rx + 7, rx + 7, YF + 1, 10, 9, 21, B.CHQ);
    for (let z = 11; z <= 19; z += 4) { b.set(rx + 1, YF + 1, z, B.BOOKSHELF); b.set(rx + 1, YF + 2, z, B.BOOKSHELF); b.set(rx + 1, YF + 3, z, B.CHB); }
    b.set(rx + 4, YF + 1, 14, B.CART); b.set(rx + 4, YF + 2, 16, B.LECTERN);
    b.set(rx + 2, YF + 4, 12, B.LANTERN); b.set(rx + 5, YF + 1, 18, B.CHEST);
    // doorway from aisle
    b.set(rx + (side === 0 ? 6 : 0), YF + 1, 15, "minecraft:air"); b.set(rx + (side === 0 ? 6 : 0), YF + 2, 15, "minecraft:air");
  }

  // 8. chandeliers along nave
  for (const z of [12, 23, 34]) chandelier(b, 31, z);

  // 9. banners between columns (noble colors)
  for (const z of [8, 24, 40]) { b.fill(COL_L - 1, COL_L - 1, 18, 23, z, z, B.PURPLE); b.fill(COL_R + 1, COL_R + 1, 18, 23, z, z, B.PURPLE); b.set(COL_L - 1, 24, z, B.GOLD); b.set(COL_R + 1, 24, z, B.GOLD); }

  // 10. statues along the aisle walls
  for (const z of [12, 20, 28, 36]) { statue(b, 3, z, YF + 1, 4, B.BONE); statue(b, X1 - 3, z, YF + 1, 4, B.BONE); }

  // 11. age: a few vines/moss in corners (kept mostly pristine)
  for (const [x, z] of [[1, 1], [X1 - 1, 1], [1, Z1 - 1], [X1 - 1, Z1 - 1]]) { b.set(x, YF + 3, z, B.VINE); b.set(x, YF + 2, z, B.MOSS); }

  // 12. braziers / lamps at entrance
  for (const x of [26, 37]) { b.set(x, YF + 1, Z1 - 2, B.GOLD); b.set(x, YF + 2, Z1 - 2, B.SEA); }

  return b;
}

const b = build();
const [size, blocks] = b.build();
writeNbt(OUT, toNbt(size, blocks, b.palette));
console.log("wrote " + OUT + " size=" + size.join("x") + " blocks=" + blocks.length + " palette=" + b.palette.length);