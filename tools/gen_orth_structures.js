#!/usr/bin/env node
/*
 * "Made in Abyss" — Layer 0 (Orth) surface & city structure generator.
 * Builds the detailed, lived-in structures described in the Layer-0 spec that are
 * NOT the ten O-dungeons (those live in gen_layer0_dungeons.js):
 *   - canonical landmarks: Great Gate, Great Pier, Guild HQ, Belchero, windmill, south wharf
 *   - 8 residential archetypes (H1..H8)
 *   - small industrial (mechanic / rope / forge), port (fish / cargo / loading), water (well / pump / drain)
 *   - micro-dungeons MD-01..MD-08
 *   - abyss-edge structures, rare "history in the world" variants, street POIs
 * Same NBT format (gzip, DataVersion 3955) + worldgen JSON. Placement / distribution is
 * handled by another contributor; this only produces the structure assets.
 *
 * Run: node tools/gen_orth_structures.js
 */
"use strict";
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const ROOT = path.resolve(__dirname, "..");
const DATA = path.join(ROOT, "data", "madeinabyss");
const DATA_VERSION = 3955;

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
function toT(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof T) return v;
  if (typeof v === "string") return new T(8, v);
  if (typeof v === "boolean") return new T(1, v ? 1 : 0);
  if (typeof v === "number") return new T(Number.isInteger(v) ? 3 : 6, v);
  if (Array.isArray(v)) { if (!v.length) return new T(9, [0, []]); const et = toT(v[0]).t; return new T(9, [et, v.map(toT)]); }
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
  CHISELED: "minecraft:chiseled_stone_bricks", DEEP: "minecraft:deepslate_bricks", POLDEEP: "minecraft:polished_deepslate",
  COBBDEEP: "minecraft:cobbled_deepslate", DEEPSLATE: "minecraft:deepslate", COBBLE: "minecraft:cobblestone",
  SMOOTHSTONE: "minecraft:smooth_stone", STONE: "minecraft:stone", ANDESITE: "minecraft:andesite", POLANDESITE: "minecraft:polished_andesite",
  DIORITE: "minecraft:diorite", CALCITE: "minecraft:calcite", TUFF: "minecraft:tuff", TUFF_BRICKS: "minecraft:tuff_bricks",
  BRICKS: "minecraft:bricks", PLASTER: "minecraft:white_terracotta", SMQ: "minecraft:smooth_quartz", QUARTZ: "minecraft:quartz_block",
  TERRA: "minecraft:terracotta", RED_TERRACOTTA: "minecraft:red_terracotta", BROWN_TERRACOTTA: "minecraft:brown_terracotta",
  ORANGE_TERRACOTTA: "minecraft:orange_terracotta", DARKOAK: "minecraft:dark_oak_planks", SPRUCE: "minecraft:spruce_planks",
  OAK: "minecraft:oak_planks", BIRCH: "minecraft:birch_planks", COPPER: "minecraft:copper_block", OXCOPPER: "minecraft:oxidized_copper",
  WEXCOPPER: "minecraft:weathered_copper", GOLD: "minecraft:gold_block", IRON: "minecraft:iron_block", RAWGOLD: "minecraft:raw_gold_block",
  RAWIRON: "minecraft:raw_iron_block", GLASS: "minecraft:glass", TINTED: "minecraft:tinted_glass", AMETHYST: "minecraft:amethyst_block",
  BUD: "minecraft:budding_amethyst", OBS: "minecraft:obsidian", SEA: "minecraft:sea_lantern", GLOW: "minecraft:glowstone",
  SHROOM: "minecraft:shroomlight", BOOKSHELF: "minecraft:bookshelf", CHISELED_BOOKSHELF: "minecraft:chiseled_bookshelf",
  BARREL: "minecraft:barrel", CHEST: "minecraft:chest", MOSS: "minecraft:moss_block", GRAVEL: "minecraft:gravel", SAND: "minecraft:sand",
  CLAY: "minecraft:clay", DIRT: "minecraft:dirt", GRASS: "minecraft:grass_block", COARSE: "minecraft:coarse_dirt", PODZOL: "minecraft:podzol",
  ICE: "minecraft:packed_ice", BONE: "minecraft:bone_block", PRISMARINE: "minecraft:prismarine", PRISMARINE_BRICKS: "minecraft:prismarine_bricks",
  DARK_PRISMARINE: "minecraft:dark_prismarine", BLACKSTONE: "minecraft:blackstone", MUD_BRICKS: "minecraft:mud_bricks", PACKED_MUD: "minecraft:packed_mud",
  WHITE_WOOL: "minecraft:white_wool", RED_WOOL: "minecraft:red_wool", BLUE_WOOL: "minecraft:blue_wool", YELLOW_WOOL: "minecraft:yellow_wool",
  GREEN_WOOL: "minecraft:green_wool", BLACK_WOOL: "minecraft:black_wool", BROWN_WOOL: "minecraft:brown_wool", ORANGE_WOOL: "minecraft:orange_wool",
  PURPLE_WOOL: "minecraft:purple_wool", CYAN_WOOL: "minecraft:cyan_wool", LIME_WOOL: "minecraft:lime_wool", PINK_WOOL: "minecraft:pink_wool",
  LIGHT_BLUE_WOOL: "minecraft:light_blue_wool", MAGENTA_WOOL: "minecraft:magenta_wool",
  LANTERN: "minecraft:lantern", REDSTONE_LAMP: "minecraft:redstone_lamp", LEVER: "minecraft:lever", RAIL: "minecraft:rail",
  REDSTONE: "minecraft:redstone_wire", REDSTONE_TORCH: "minecraft:redstone_torch", TORCH: "minecraft:torch", WALL_TORCH: "minecraft:wall_torch",
  LADDER: "minecraft:ladder", SCAFFOLD: "minecraft:scaffolding", CHAIN: "minecraft:chain", BELL: "minecraft:bell", NOTE: "minecraft:note_block",
  CAMPFIRE: "minecraft:campfire", FURNACE: "minecraft:furnace", BLAST_FURNACE: "minecraft:blast_furnace", SMOKER: "minecraft:smoker",
  CARTOGRAPHY: "minecraft:cartography_table", SMITH: "minecraft:smithing_table", GRINDSTONE: "minecraft:grindstone", STONECUTTER: "minecraft:stonecutter",
  LOOM: "minecraft:loom", COMPOSTER: "minecraft:composter", CAULDRON: "minecraft:cauldron", CRAFTING: "minecraft:crafting_table",
  LECTERN: "minecraft:lectern", FLOWER_POT: "minecraft:flower_pot", AZALEA: "minecraft:azalea", FLOWAZ: "minecraft:flowering_azalea",
  MOSS_CARPET: "minecraft:moss_carpet", HANGROOT: "minecraft:hanging_roots", VINE: "minecraft:vine", WHEAT: "minecraft:wheat", HAY: "minecraft:hay_block",
  IRON_BARS: "minecraft:iron_bars", COBWEB: "minecraft:cobweb", GLASS_PANE: "minecraft:glass_pane",
  OAK_LOG: "minecraft:oak_log", SPRUCE_LOG: "minecraft:spruce_log", DARKOAK_LOG: "minecraft:dark_oak_log",
  // Create
  C_SHAFT: "create:shaft", C_COG: "create:cogwheel", C_LCOG: "create:large_cogwheel", C_GEARBOX: "create:gearbox",
  C_CLUTCH: "create:clutch", C_GEARSHIFT: "create:gearshift", C_CRANK: "create:hand_crank", C_PUMP: "create:mechanical_pump", C_PIPE: "create:fluid_pipe",
  C_VALVE: "create:fluid_valve", C_TANK: "create:fluid_tank", C_PRESS: "create:mechanical_press", C_BASIN: "create:basin",
  C_BEARING: "create:mechanical_bearing", C_ROPEPULLEY: "create:rope_pulley", C_ROPE: "create:rope", C_WATERWHEEL: "create:water_wheel",
  C_WINDBEARING: "create:windmill_bearing", C_SAILFRAME: "create:sail_frame", C_SAIL_WHITE: "create:white_sail", C_SAIL_RED: "create:red_sail",
  C_ARM: "create:mechanical_arm", C_DEPLOYER: "create:deployer", C_SPEEDOMETER: "create:speedometer", C_NIXIE: "create:nixie_tube",
  C_REDLINK: "create:redstone_link", C_MILLSTONE: "create:millstone", C_CRUSH: "create:crushing_wheel", C_SAW: "create:mechanical_saw",
  C_DRILL: "create:mechanical_drill", C_GIRDER: "create:metal_girder", C_BRACKET: "create:metal_bracket", C_BLAZE: "create:blaze_burner",
  C_STEAM: "create:steam_engine", C_DEPOT: "create:depot", C_CHUTE: "create:chute", C_ITEMVAULT: "create:item_vault",
  C_CASING_ANDESITE: "create:andesite_casing", C_CASING_COPPER: "create:copper_casing", C_LADDER: "create:andesite_ladder",
  C_TURNTABLE: "create:turntable", C_CLOCKWORK: "create:clockwork_bearing", C_ROSELAMP: "create:rose_quartz_lamp", C_CHAINCONV: "create:chain_conveyor",
  // Aeronautics
  A_PROPBEARING: "aeronautics:propeller_bearing", A_PROP: "aeronautics:andesite_propeller", A_LEVITITE: "aeronautics:levitite",
};
const WATER = ["minecraft:water", { level: "0" }];
const CHAINP = ["minecraft:chain", { axis: "y", waterlogged: "false" }];
const stairs = (n, facing = "north", half = "bottom", shape = "straight") => [n, { facing, half, shape, waterlogged: "false" }];
const slab = (n, type = "bottom") => [n, { type, waterlogged: "false" }];

/* ============================ builder ============================ */
class Builder {
  constructor(seed = 0) { this.g = new Map(); this.rng = new RNG(seed); this.palette = []; this.pindex = new Map(); }
  set(x, y, z, name, props, nbt) { this.g.set((x | 0) + "," + (y | 0) + "," + (z | 0), [x | 0, y | 0, z | 0, name, props || null, nbt || null]); }
  get(x, y, z) { return this.g.get((x | 0) + "," + (y | 0) + "," + (z | 0)); }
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
  carveInterior() {
    let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity, minz = Infinity, maxz = -Infinity;
    for (const [, v] of this.g) { const [x, y, z] = v; if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y; if (z < minz) minz = z; if (z > maxz) maxz = z; }
    if (!isFinite(minx)) return;
    for (let x = minx + 1; x <= maxx - 1; x++) for (let y = miny + 1; y <= maxy - 1; y++) for (let z = minz + 1; z <= maxz - 1; z++)
      if (!this.g.has((x | 0) + "," + (y | 0) + "," + (z | 0))) this.set(x, y, z, "minecraft:air");
  }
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
      const entry = [[x - minx, y - miny, z - minz], this.pindex.get(key)];
      if (nbt) entry.nbt = nbt;
      blocks.push(entry);
    }
    return [size, blocks];
  }
}
function toNbt(size, blocks, palette) {
  const palNodes = palette.map(([name, props]) => { const f = [["Name", new T(8, name)]]; if (props) f.push(["Properties", new T(10, Object.keys(props).map(k => [k, new T(8, String(props[k]))]))]); return new T(10, f); });
  const blockNodes = blocks.map((entry) => { const [pos, idx] = entry; const f = [["pos", new T(9, [3, [new T(3, pos[0]), new T(3, pos[1]), new T(3, pos[2])]])], ["state", new T(3, idx)]]; if (entry.nbt) f.push(["nbt", toT(entry.nbt)]); return new T(10, f); });
  return new T(10, [["DataVersion", new T(3, DATA_VERSION)], ["size", new T(9, [3, [new T(3, size[0]), new T(3, size[1]), new T(3, size[2])]])], ["palette", new T(9, [10, palNodes])], ["blocks", new T(9, [10, blockNodes])], ["entities", new T(9, [0, []])]]);
}

/* ============================ helpers ============================ */
function arch(b, x, y, z, facing, w, h) { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { if (facing === "north" || facing === "south") b.set(x + i, y + j, z, "minecraft:air"); else b.set(x, y + j, z + i, "minecraft:air"); } }
function lantern(b, x, y, z) { b.set(x, y, z, B.SEA); }
function chainLamp(b, x, y, z) { b.set(x, y, z, CHAINP[0], CHAINP[1]); b.set(x, y - 1, z, B.SEA); }
function chest(b, x, y, z, items, facing = "south") {
  const itemNodes = items.map(([slot, id, count, tag]) => { const f = [["Slot", new T(1, slot)], ["id", new T(8, id)], ["Count", new T(1, count)]]; if (tag) f.push(["tag", toT(tag)]); return new T(10, f); });
  b.set(x, y, z, B.CHEST, { facing, type: "single", waterlogged: "false" }, { id: "minecraft:chest", Items: new T(9, [10, itemNodes]) });
}
function barrel(b, x, y, z) { b.set(x, y, z, B.BARREL, { facing: "up", open: "false" }); }
function sign(b, x, y, z, text) {
  b.set(x, y, z, "minecraft:oak_sign", { rotation: "8", waterlogged: "false" }, { id: "minecraft:sign", front_text: { has_glowing_text: 0, color: "black", messages: new T(9, [8, [new T(8, String(text || "")), new T(8, ""), new T(8, ""), new T(8, "")]]) } });
}
function bed(b, x, y, z, color, facing = "south") { b.set(x, y, z, color, { facing, part: "foot", occupied: "false" }); b.set(x, y, z + (facing === "south" ? 1 : -1), color, { facing, part: "head", occupied: "false" }); }
function table(b, x, z, y, mat) { b.fill(x, x + 1, y, y, z, z, mat); }
function gableRoof(b, x1, x2, z1, z2, y, roof, axis) {
  if (axis === "x") { const cz = (z1 + z2) / 2; for (let x = x1; x <= x2; x++) for (let z = z1; z <= z2; z++) { const h = Math.round(z <= cz ? z - z1 : z2 - z); b.set(x, y + h, z, roof[0], roof[1]); if (h > 0) b.set(x, y + h, z, roof[0], roof[1]); } }
  else { const cx = (x1 + x2) / 2; for (let z = z1; z <= z2; z++) for (let x = x1; x <= x2; x++) { const h = Math.round(x <= cx ? x - x1 : x2 - x); b.set(x, y + h, z, roof[0], roof[1]); } }
  // ridge
  if (axis === "x") { const cz = Math.round((z1 + z2) / 2); for (let x = x1; x <= x2; x++) b.set(x, y + Math.round((z2 - z1) / 2), cz, roof[0], roof[1]); }
}
function window(b, x, y, z, facing) { b.set(x, y, z, B.GLASS); }
function disc(b, cx, cz, y, r, name, props) { for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) if ((x - cx) ** 2 + (z - cz) ** 2 <= r * r) b.set(x, y, z, name, props); }
function ring(b, cx, cz, y, r, th, name, props) { for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) { const d = (x - cx) ** 2 + (z - cz) ** 2; if (d <= r * r && d >= (r - th) * (r - th)) b.set(x, y, z, name, props); } }
function ladderShaft(b, x, z, y1, y2, facing) { for (let y = y1; y <= y2; y++) b.set(x, y, z, "minecraft:ladder", { facing, waterlogged: "false" }); }
function beams(b, x1, x2, z1, z2, y, mat) { for (let x = x1; x <= x2; x++) { b.set(x, y, z1, mat); b.set(x, y, z2, mat); } for (let z = z1; z <= z2; z++) { b.set(x1, y, z, mat); b.set(x2, y, z, mat); } }

/* ============================ CANONICAL LANDMARKS ============================ */
function greatGate(b) {
  // Врата в преисподнюю: ancient overgrown arch + checkpoint + gondola link. ~40x30x30.
  const W = 36, D = 30, H = 26;
  b.fill(0, W - 1, 0, 1, 0, D - 1, B.CHISELED);
  b.fill(2, W - 3, 2, 2, 2, D - 3, B.CALCITE);
  // massive ancient arch (south-center) of older stone with roots
  b.fill(12, 23, 2, 18, 6, 10, B.TUFF_BRICKS);
  arch(b, 15, 2, 10, "south", 6, 8);
  b.fill(12, 23, 18, 18, 6, 10, B.MOSSY);
  for (let x = 13; x <= 22; x += 3) { b.set(x, 3, 10, B.HANGROOT); b.set(x, 10, 9, B.VINE); }
  b.set(14, 19, 6, B.SEA); b.set(21, 19, 6, B.SEA);
  sign(b, 11, 4, 10, "ВРАТА");
  // checkpoint post (west of arch): inspection window, confiscated locker, alarm bell
  b.hollow(3, 10, 2, 8, 12, 20, [B.CALCITE, null], [B.SMOOTHSTONE, null], [B.SMQ, null]);
  b.set(6, 3, 13, B.BOOKSHELF); b.set(8, 3, 13, B.BARREL); b.set(5, 4, 19, B.BELL);
  b.set(9, 3, 18, B.CARTOGRAPHY); lantern(b, 4, 6, 13); sign(b, 4, 5, 19, "ДОСМОТР");
  // waiting platform with canopy (east)
  b.fill(26, 33, 2, 2, 12, 22, B.SMOOTHSTONE);
  for (const [px, pz] of [[26, 12], [33, 12], [26, 22], [33, 22]]) b.pillar(px, pz, 3, 7, B.DARKOAK);
  b.fill(26, 33, 8, 8, 12, 22, B.TERRA);
  b.set(28, 3, 14, B.SPRUCE); b.set(31, 3, 20, B.SPRUCE);
  // stone corridor to pier (north) + depth map board
  b.fill(15, 20, 2, 6, 2, 6, B.CALCITE);
  b.set(17, 4, 3, B.CARTOGRAPHY); sign(b, 16, 5, 2, "ГЛУБИНЫ");
  lantern(b, 15, 5, 4); lantern(b, 20, 5, 4);
  b.rubble(2, W - 3, 2, D - 3, 2, [[B.MOSSY, null], [B.CRACKED, null]], 0.05);
}

function greatPier(b) {
  // Большой причал: gondola station with platform, chains, brake, signal, flight log. ~44x34x30.
  const W = 40, D = 30, H = 28;
  b.fill(0, W - 1, 0, 1, 0, D - 1, B.CHISELED);
  b.fill(2, W - 3, 2, 2, 2, D - 3, B.SMOOTHSTONE);
  // boarding platform with railings (south)
  b.fill(6, 33, 2, 2, 18, 27, B.SPRUCE);
  for (let x = 6; x <= 33; x += 3) { b.set(x, 3, 18, B.DARKOAK); b.set(x, 3, 27, B.DARKOAK); }
  // gondola car (open platform with chains) center
  b.fill(16, 23, 3, 3, 20, 25, B.DARKOAK);
  for (const [cx, cz] of [[16, 20], [23, 20], [16, 25], [23, 25]]) { b.set(cx, 4, cz, CHAINP[0], CHAINP[1]); b.set(cx, 5, cz, CHAINP[0], CHAINP[1]); }
  b.set(16, 6, 20, B.C_ROPEPULLEY); b.set(23, 6, 25, B.C_ROPEPULLEY);
  // upper drive + guide rails (north)
  b.fill(8, 31, 8, 8, 4, 8, B.C_GIRDER);
  b.set(12, 9, 6, B.C_WINDBEARING); b.set(20, 9, 6, B.C_SHAFT); b.set(28, 9, 6, B.C_COG);
  b.set(20, 10, 6, B.C_GEARBOX);
  // brake mechanism + signal
  b.set(14, 3, 10, B.C_CLUTCH); b.set(26, 3, 10, B.C_GEARSHIFT);
  b.set(20, 3, 12, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  b.set(20, 4, 8, B.C_NIXIE, {}); b.set(24, 4, 8, B.BELL, {});
  // flight log + dispatcher desk
  b.set(10, 3, 24, B.CARTOGRAPHY); b.set(30, 3, 24, B.BOOKSHELF);
  chest(b, 20, 3, 23, [[0, "minecraft:book", 1], [1, "minecraft:map", 1]]);
  sign(b, 8, 5, 26, "БОЛЬШОЙ ПРИЧАЛ");
  lantern(b, 7, 6, 19); lantern(b, 32, 6, 26); chainLamp(b, 20, 7, 22);
  b.rubble(2, W - 3, 2, D - 3, 2, [[B.CRACKED, null], [B.MOSSY, null]], 0.04);
}

function guildHq(b) {
  // Штаб Гильдии: multi-room admin/archive/dispatch. ~46x40x34.
  const W = 42, D = 36, H = 30;
  b.fill(0, W - 1, 0, 1, 0, D - 1, B.CHISELED);
  b.fill(2, W - 3, 2, 2, 2, D - 3, B.SMOOTHSTONE);
  b.hollow(3, W - 4, 3, 18, 3, D - 4, [B.CALCITE, null], [B.SMOOTHSTONE, null], [B.SMQ, null]);
  // entrance bridge (south) + guard
  b.fill(17, 24, 2, 2, D - 2, D + 3, B.SMOOTHSTONE);
  arch(b, 18, 3, D - 4, "south", 6, 4);
  for (const [fx, fz] of [[17, D - 1], [24, D - 1]]) { b.pillar(fx, fz, 3, 8, B.DARKOAK); b.fill(fx, fx, 7, 8, fz, fz, B.BLUE_WOOL); }
  sign(b, 16, 5, D - 3, "ГИЛЬДИЯ");
  // main hall: registration + contract board + abyss map + flight clock
  for (let x = 8; x <= W - 9; x += 6) { b.pillar(x, 8, 3, 12, B.CHISELED); b.set(x, 13, 8, B.SEA); }
  b.fill(10, 16, 3, 3, 12, 13, B.DARKOAK); // registration counter
  b.set(13, 4, 12, B.BOOKSHELF); b.set(15, 4, 12, B.CARTOGRAPHY);
  b.fill(24, 30, 4, 7, 6, 6, B.BOOKSHELF); // contract board
  for (let x = 24; x <= 30; x++) b.set(x, 8, 6, x % 2 ? B.WHITE_WOOL : B.YELLOW_WOOL);
  b.set(20, 5, 10, B.C_NIXIE, {}); b.set(20, 6, 10, B.BELL, {});
  // rank hall (east): whistle stand + gear showcase
  b.hollow(W - 14, W - 5, 3, 10, 12, 22, [B.SPRUCE, null], [B.OAK, null], [B.SPRUCE, null]);
  for (let z = 13; z <= 21; z += 4) { b.set(W - 12, 4, z, B.BELL); b.set(W - 7, 4, z, B.TINTED); }
  b.set(W - 9, 4, 17, B.CARTOGRAPHY);
  // map archive (west) + expedition archive
  b.hollow(4, 14, 3, 10, 12, 24, [B.SPRUCE, null], [B.OAK, null], [B.SPRUCE, null]);
  for (let x = 5; x <= 13; x += 4) { b.set(x, 4, 13, B.BOOKSHELF); b.set(x, 6, 13, B.BOOKSHELF); b.set(x, 8, 13, B.BOOKSHELF); }
  b.set(9, 4, 20, B.CARTOGRAPHY); b.set(11, 4, 22, B.BOOKSHELF);
  // appraisal room (north) + supply store + workshop + dispatcher
  b.hollow(10, 20, 3, 10, 26, 32, [B.CALCITE, null], [B.SMOOTHSTONE, null], [B.SMQ, null]);
  b.set(12, 4, 28, B.GRINDSTONE); b.set(15, 4, 28, B.CARTOGRAPHY); b.set(18, 4, 28, B.TINTED);
  b.hollow(24, 34, 3, 10, 26, 32, [B.CALCITE, null], [B.SMOOTHSTONE, null], [B.SMQ, null]);
  b.set(26, 4, 28, B.C_PUMP); b.set(29, 4, 28, B.C_GEARBOX); b.set(32, 4, 28, B.C_SHAFT);
  // upper lookout gallery
  b.hollow(14, 28, 19, 24, 8, 22, [B.CALCITE, null], [B.SMOOTHSTONE, null], [B.SMQ, null]);
  b.set(21, 20, 10, B.C_NIXIE, {}); b.set(21, 21, 10, B.BELL, {});
  chest(b, 24, 20, 20, [[0, "minecraft:map", 1], [1, "minecraft:book", 1]]);
  lantern(b, 15, 22, 9); lantern(b, 27, 22, 21);
  b.rubble(2, W - 3, 2, D - 3, 2, [[B.CRACKED, null]], 0.03);
}

function belchero(b) {
  // Приют Белчеро: old stone orphanage + school wing + yard + garden. ~44x38x30.
  const W = 40, D = 34, H = 26;
  b.fill(0, W - 1, 0, 1, 0, D - 1, B.CHISELED);
  b.fill(2, W - 3, 2, 2, 2, D - 3, B.SMOOTHSTONE);
  b.hollow(3, W - 4, 3, 16, 3, D - 4, [B.CALCITE, null], [B.OAK, null], [B.TERRA, null]);
  arch(b, 17, 3, D - 4, "south", 5, 4);
  sign(b, 16, 5, D - 3, "БЕЛЧЕРО");
  // main hall: stairs, schedule board, shoe shelves, notice board, lantern
  b.set(8, 4, D - 6, B.BOOKSHELF); b.set(10, 4, D - 6, B.BOOKSHELF);
  b.fill(18, 22, 3, 6, D - 7, D - 7, B.OAK); // stairs up
  b.set(24, 4, D - 6, B.CARTOGRAPHY);
  b.set(6, 5, D - 6, B.LANTERN);
  // classroom (west): abyss maps, layer model, board, desks, relic samples, training ropes
  b.hollow(4, 14, 3, 10, 10, 22, [B.SPRUCE, null], [B.OAK, null], [B.SPRUCE, null]);
  b.set(6, 4, 12, B.CARTOGRAPHY); b.set(9, 4, 12, B.BOOKSHELF); b.set(12, 4, 12, B.TINTED);
  for (let x = 6; x <= 12; x += 3) { b.set(x, 3, 16, B.OAK); b.set(x, 3, 19, B.OAK); }
  b.set(8, 6, 20, B.C_ROPE); b.set(11, 6, 20, B.C_ROPE);
  // dining hall (east): long tables, oven, dish shelves, pantry
  b.hollow(W - 15, W - 5, 3, 10, 10, 22, [B.SPRUCE, null], [B.OAK, null], [B.SPRUCE, null]);
  b.fill(W - 13, W - 7, 3, 3, 14, 15, B.OAK); b.fill(W - 13, W - 7, 3, 3, 18, 19, B.OAK);
  b.set(W - 6, 4, 12, B.FURNACE); b.set(W - 12, 4, 12, B.BARREL); b.set(W - 9, 4, 12, B.BARREL);
  // bedrooms (north): beds, chests, shelves, windows
  b.hollow(6, 20, 3, 10, 24, 30, [B.SPRUCE, null], [B.OAK, null], [B.SPRUCE, null]);
  for (let x = 7; x <= 19; x += 4) { bed(b, x, 3, 25, B.WHITE_WOOL); b.set(x, 3, 28, B.CHEST); b.set(x, 5, 29, B.BOOKSHELF); }
  // Belchero's study + Jiro's room (north-east)
  b.hollow(24, 34, 3, 10, 24, 30, [B.DARKOAK, null], [B.OAK, null], [B.DARKOAK, null]);
  b.set(26, 4, 26, B.BOOKSHELF); b.set(28, 4, 26, B.CARTOGRAPHY); b.set(32, 4, 26, B.BOOKSHELF);
  b.set(26, 4, 29, B.Chest || B.CHEST); b.set(30, 4, 29, B.C_ROPE);
  // yard (south-east open): woodpile, water tank, laundry, garden beds
  b.fill(26, 33, 2, 2, 4, 8, B.COARSE);
  b.set(27, 3, 5, B.SPRUCE_LOG); b.set(28, 3, 5, B.SPRUCE_LOG); b.set(30, 3, 5, B.CAULDRON, {});
  b.set(32, 3, 6, B.COMPOSTER); b.set(26, 4, 7, B.WHITE_WOOL);
  // tower + dark roof
  b.hollow(15, 20, 17, 22, 12, 17, [B.CALCITE, null], [B.OAK, null], [B.TERRA, null]);
  b.set(17, 18, 14, B.SEA);
  lantern(b, 4, 6, 4); lantern(b, W - 5, 6, D - 5);
  b.rubble(2, W - 3, 2, D - 3, 2, [[B.MOSSY, null], [B.CRACKED, null]], 0.04);
}

function windmill(b) {
  // Ветряная мельница: stone base + timber body + rotating blades + grain store. ~30x30x40.
  const W = 24, D = 24, H = 36;
  b.hollow(0, W - 1, 0, 10, 0, D - 1, [B.CALCITE, null], [B.SMOOTHSTONE, null], [B.SMQ, null]);
  b.hollow(3, W - 4, 11, 24, 3, D - 4, [B.SPRUCE, null], [B.SPRUCE, null], [B.DARKOAK, null]);
  arch(b, 10, 1, D - 1, "south", 4, 3);
  for (let i = 0; i < 3; i++) b.fill(10 - i, 13 + i, 0, 0, D + i, D + i, ...stairs(B.CALCITE, "south"));
  sign(b, 9, 3, D - 2, "МЕЛЬНИЦА");
  // blades (front, south face) using sail frame + white sail + windmill bearing
  b.set(12, 20, D - 4, B.C_WINDBEARING);
  b.fill(12, 12, 21, 27, D - 3, D - 3, B.C_SAILFRAME);
  for (let y = 21; y <= 27; y++) { b.set(11, y, D - 3, B.C_SAIL_WHITE); b.set(13, y, D - 3, B.C_SAIL_WHITE); }
  b.set(12, 24, D - 2, B.C_SHAFT);
  // interior: millstone + shaft + grain sacks
  b.set(8, 2, 8, B.C_MILLSTONE); b.set(8, 3, 8, B.C_SHAFT); b.set(8, 4, 8, B.C_GEARBOX);
  b.set(16, 2, 8, B.C_COG); b.set(16, 3, 8, B.C_SHAFT);
  for (let i = 0; i < 6; i++) b.set(b.rng.int(6, 18), 2, b.rng.int(14, 20), B.HAY);
  b.set(12, 2, 18, B.C_CRANK);
  chest(b, 16, 2, 18, [[0, "minecraft:wheat", 4], [1, "minecraft:bread", 2]]);
  lantern(b, 5, 8, 5); lantern(b, 18, 8, 18);
  ladderShaft(b, 4, 4, 1, 22, "west");
  b.rubble(2, W - 3, 2, D - 3, 2, [[B.MOSSY, null]], 0.05);
}

function southWharf(b) {
  // Пристань: open pier, cargo decks, fish market, repair hangar, tavern. ~46x36x26.
  const W = 42, D = 32, H = 22;
  b.fill(0, W - 1, 0, 1, 0, D - 1, B.SPRUCE);
  // water edge (south) + pier deck
  b.fill(2, W - 3, 1, 1, 18, 28, B.SPRUCE);
  for (let x = 2; x <= W - 3; x += 4) { b.set(x, 2, 18, B.DARKOAK); b.set(x, 2, 28, B.DARKOAK); }
  // cargo stacks + crane
  for (const [cx, cz] of [[6, 22], [10, 24], [14, 22]]) { b.set(cx, 2, cz, B.BARREL); b.set(cx, 3, cz, B.BARREL); }
  b.set(20, 2, 24, B.C_GIRDER); b.fill(20, 20, 3, 8, 24, 24, B.C_GIRDER); b.set(20, 8, 24, B.C_ROPEPULLEY);
  b.set(22, 3, 24, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  // fish market (west) with awning + prep table + cold barrel
  b.hollow(3, 13, 2, 8, 6, 16, [B.SPRUCE, null], [B.SPRUCE, null], [B.TERRA, null]);
  b.fill(4, 12, 4, 4, 8, 9, B.SPRUCE); b.set(6, 4, 12, B.BARREL); b.set(9, 4, 14, B.BARREL);
  sign(b, 4, 6, 15, "РЫБА");
  // repair hangar (east) with anvil-ish + parts
  b.hollow(28, 38, 2, 10, 6, 18, [B.DARKOAK, null], [B.SPRUCE, null], [B.DARKOAK, null]);
  b.set(30, 3, 8, B.C_PRESS); b.set(33, 3, 8, B.C_SHAFT); b.set(36, 3, 8, B.BARREL);
  b.set(31, 4, 14, B.IRON); b.set(34, 4, 14, B.RAWIRON);
  // tavern (north-center) with tables + counter + fireplace
  b.hollow(16, 27, 2, 10, 2, 8, [B.SPRUCE, null], [B.SPRUCE, null], [B.TERRA, null]);
  b.fill(18, 25, 3, 3, 4, 5, B.OAK); b.set(20, 4, 3, B.CAMPFIRE); b.set(24, 3, 6, B.BARREL);
  sign(b, 17, 6, 7, "ТАВЕРНА");
  lantern(b, 4, 8, 7); lantern(b, 36, 8, 7); lantern(b, 20, 8, 4);
  b.rubble(2, W - 3, 2, D - 3, 1, [[B.GRAVEL, null], [B.COBBLE, null]], 0.06);
}

/* ============================ RESIDENTIAL H1..H8 ============================ */
function houseWorker(b) {
  const W = 9, D = 8, H = 6;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.COBBLE);
  b.hollow(0, W - 1, 1, 4, 0, D - 1, [B.SPRUCE, null], [B.OAK, null], [B.SPRUCE, null]);
  arch(b, 4, 1, D - 1, "south", 1, 2); window(b, 2, 2, D - 1); window(b, 6, 2, D - 1);
  gableRoof(b, 0, W - 1, 0, D - 1, 5, [B.RED_TERRACOTTA, null], "x");
  bed(b, 1, 1, 1, B.RED_WOOL); table(b, 5, 2, 1, B.OAK); b.set(7, 1, 1, B.FURNACE); b.set(6, 2, 1, B.CHEST);
  b.set(2, 3, 1, B.LANTERN); b.set(8, 1, 6, B.SPRUCE_LOG); b.set(8, 2, 6, B.SPRUCE_LOG);
  sign(b, 4, 3, D, "ДОМ");
}
function houseDelver(b) {
  const W = 11, D = 9, H = 9;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.hollow(0, W - 1, 1, 6, 0, D - 1, [B.PLASTER, null], [B.OAK, null], [B.SPRUCE, null]);
  arch(b, 5, 1, D - 1, "south", 1, 2); window(b, 2, 3, D - 1); window(b, 8, 3, D - 1);
  gableRoof(b, 0, W - 1, 0, D - 1, 7, [B.BROWN_TERRACOTTA, null], "z");
  // lower living + upper bedroom + gear storage
  bed(b, 1, 1, 1, B.RED_WOOL); table(b, 4, 2, 1, B.OAK); b.set(8, 1, 1, B.FURNACE); b.set(9, 2, 1, B.CHEST);
  b.fill(6, 9, 1, 1, 5, 6, B.OAK); b.set(7, 2, 5, B.CARTOGRAPHY); b.set(9, 2, 6, B.C_ROPE);
  b.set(1, 3, 6, B.WHITE_WOOL); b.set(1, 3, 7, B.WHITE_WOOL);
  b.set(2, 5, 1, B.LANTERN); sign(b, 5, 4, D, "ИСКАТЕЛЬ");
}
function houseLoner(b) {
  const W = 7, D = 7, H = 5;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.COBBLE);
  b.hollow(0, W - 1, 1, 4, 0, D - 1, [B.SPRUCE, null], [B.SPRUCE, null], [B.SPRUCE, null]);
  arch(b, 3, 1, D - 1, "south", 1, 2); window(b, 1, 2, D - 1);
  gableRoof(b, 0, W - 1, 0, D - 1, 5, [B.RED_TERRACOTTA, null], "x");
  bed(b, 1, 1, 1, B.WHITE_WOOL); b.set(4, 1, 1, B.CHEST); b.set(5, 2, 1, B.CAMPFIRE); b.set(2, 3, 1, B.LANTERN);
  sign(b, 3, 3, D, "ДОМ");
}
function housePort(b) {
  const W = 10, D = 8, H = 7;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.COBBLE);
  b.hollow(0, W - 1, 1, 5, 0, D - 1, [B.SPRUCE, null], [B.SPRUCE, null], [B.SPRUCE, null]);
  arch(b, 5, 1, D - 1, "south", 1, 2); window(b, 2, 2, D - 1);
  gableRoof(b, 0, W - 1, 0, D - 1, 6, [B.BROWN_TERRACOTTA, null], "x");
  // wet clothes, nets, crates, barrels, attic ladder, tools
  b.set(1, 2, 1, B.WHITE_WOOL); b.set(1, 3, 1, B.CYAN_WOOL); b.set(2, 2, 1, B.WHITE_WOOL);
  b.set(8, 1, 1, B.BARREL); b.set(8, 2, 1, B.BARREL); b.set(7, 1, 2, B.CHEST);
  b.set(6, 2, 5, B.LADDER[0], { facing: "south", waterlogged: "false" });
  b.set(3, 1, 5, B.FURNACE); b.set(4, 2, 5, B.IRON);
  sign(b, 5, 4, D, "ПОРТ");
}
function houseMerchant(b) {
  const W = 12, D = 10, H = 10;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.hollow(0, W - 1, 1, 7, 0, D - 1, [B.PLASTER, null], [B.OAK, null], [B.SPRUCE, null]);
  arch(b, 5, 1, D - 1, "south", 2, 2); window(b, 2, 3, D - 1); window(b, 9, 3, D - 1);
  gableRoof(b, 0, W - 1, 0, D - 1, 8, [B.RED_TERRACOTTA, null], "z");
  // shop front (south) with counter + goods, living upstairs
  b.fill(3, 8, 1, 1, 6, 7, B.OAK); b.set(4, 2, 6, B.BARREL); b.set(6, 2, 6, B.BARREL); b.set(8, 2, 6, B.CHEST);
  bed(b, 1, 3, 1, B.WHITE_WOOL); table(b, 5, 2, 3, B.OAK); b.set(9, 3, 2, B.FURNACE);
  b.set(2, 5, 1, B.LANTERN); sign(b, 5, 5, D, "ЛАВКА");
}
function houseMaster(b) {
  const W = 13, D = 11, H = 8;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.hollow(0, W - 1, 1, 5, 0, D - 1, [B.DARKOAK, null], [B.COBBLE, null], [B.DARKOAK, null]);
  arch(b, 6, 1, D - 1, "south", 2, 2); window(b, 3, 2, D - 1); window(b, 9, 2, D - 1);
  gableRoof(b, 0, W - 1, 0, D - 1, 6, [B.BROWN_TERRACOTTA, null], "x");
  // big workshop: bench, parts, tools, metal blanks, hood, store
  b.fill(2, 6, 1, 1, 2, 3, B.OAK); b.set(3, 2, 2, B.C_PRESS); b.set(5, 2, 2, B.C_SHAFT);
  b.set(8, 1, 2, B.BLAST_FURNACE); b.set(9, 2, 2, B.IRON); b.set(10, 1, 3, B.RAWIRON);
  b.set(11, 1, 2, B.BARREL); b.set(11, 2, 3, B.CHEST); b.set(2, 3, 1, B.LANTERN);
  sign(b, 6, 4, D, "МАСТЕРСКАЯ");
}
function houseOld(b) {
  const W = 9, D = 8, H = 6;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.COBBLE);
  b.hollow(0, W - 1, 1, 4, 0, D - 1, [B.MOSSY, null], [B.COBBLE, null], [B.MOSSY, null]);
  arch(b, 4, 1, D - 1, "south", 1, 2); b.set(2, 2, D - 1, B.COBBLE); // boarded window
  gableRoof(b, 0, W - 1, 0, D - 1, 5, [B.BROWN_TERRACOTTA, null], "x");
  b.set(1, 1, 1, B.BARREL); b.set(6, 1, 1, B.CHEST); b.set(3, 2, 1, B.COBWEB); b.set(7, 2, 5, B.COBWEB);
  b.set(5, 1, 5, B.MOSS); sign(b, 4, 3, D, "СТАРЫЙ ДОМ");
}
function houseRich(b) {
  const W = 15, D = 12, H = 12;
  b.fill(0, W - 1, 0, 1, 0, D - 1, B.CHISELED);
  b.fill(1, W - 2, 2, 2, 1, D - 2, B.SMOOTHSTONE);
  b.hollow(2, W - 3, 3, 8, 2, D - 3, [B.CALCITE, null], [B.SMOOTH_QUARTZ || B.SMQ, null], [B.CALCITE, null]);
  arch(b, 7, 3, D - 3, "south", 2, 3); window(b, 4, 5, D - 3); window(b, 10, 5, D - 3);
  gableRoof(b, 2, W - 3, 2, D - 3, 9, [B.RED_TERRACOTTA, null], "z");
  // kitchen, study, library, safe, balcony
  b.set(4, 4, 4, B.FURNACE); b.set(5, 4, 4, B.CARTOGRAPHY); b.set(4, 4, 6, B.BARREL);
  b.fill(9, 12, 4, 4, 4, 5, B.BOOKSHELF); b.set(10, 4, 7, B.BOOKSHELF); b.set(11, 4, 7, B.CHISELED_BOOKSHELF);
  b.set(12, 4, 9, B.CHEST); b.set(12, 5, 9, B.GOLD);
  b.fill(6, 9, 4, 4, 9, 10, B.DARKOAK); // balcony
  b.set(8, 6, 4, B.LANTERN); sign(b, 7, 6, D - 2, "ДОМ");
}

/* ============================ SMALL INDUSTRIAL ============================ */
function workshopMechanic(b) {
  const W = 9, D = 12, H = 7;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.hollow(0, W - 1, 1, 4, 0, D - 1, [B.DARKOAK, null], [B.COBBLE, null], [B.DARKOAK, null]);
  arch(b, 4, 1, D - 1, "south", 2, 2); window(b, 1, 2, 4); window(b, 7, 2, 8);
  gableRoof(b, 0, W - 1, 0, D - 1, 5, [B.BROWN_TERRACOTTA, null], "z");
  // workbench, parts, drive, belt, short conveyor
  b.fill(2, 6, 1, 1, 2, 3, B.OAK); b.set(3, 2, 2, B.C_SHAFT); b.set(5, 2, 2, B.C_COG); b.set(7, 2, 2, B.C_GEARBOX);
  b.fill(2, 2, 2, 2, 5, 8, B.C_SHAFT); b.set(2, 3, 6, B.C_BELT || B.C_CHAINCONV);
  b.set(7, 1, 10, B.BARREL); b.set(7, 2, 10, B.RAWIRON); b.set(1, 2, 11, B.CHEST);
  b.set(4, 4, 6, B.LANTERN); sign(b, 4, 4, D, "МЕХАНИКА");
}
function workshopRope(b) {
  const W = 9, D = 12, H = 7;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.hollow(0, W - 1, 1, 4, 0, D - 1, [B.SPRUCE, null], [B.SPRUCE, null], [B.SPRUCE, null]);
  arch(b, 4, 1, D - 1, "south", 2, 2);
  gableRoof(b, 0, W - 1, 0, D - 1, 5, [B.BROWN_TERRACOTTA, null], "x");
  // giant spools, hanging ropes, frames, suspended loads; Create drum
  for (const [sx, sz] of [[2, 3], [6, 3], [2, 8], [6, 8]]) { b.set(sx, 1, sz, B.SPRUCE_LOG); b.set(sx, 2, sz, B.SPRUCE_LOG); b.set(sx, 3, sz, B.C_ROPE); }
  b.set(4, 4, 5, B.C_ROPEPULLEY); b.set(4, 3, 5, B.C_ROPE); b.set(4, 2, 5, B.C_DEPOT);
  b.set(7, 1, 10, B.CHEST); b.set(1, 2, 10, B.BARREL);
  b.set(4, 4, 2, B.LANTERN); sign(b, 4, 4, D, "КАНАТЫ");
}
function forge(b) {
  const W = 9, D = 10, H = 8;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.hollow(0, W - 1, 1, 5, 0, D - 1, [B.DEEPSLATE, null], [B.COBBLE, null], [B.DEEPSLATE, null]);
  arch(b, 4, 1, D - 1, "south", 2, 2);
  gableRoof(b, 0, W - 1, 0, D - 1, 6, [B.BROWN_TERRACOTTA, null], "x");
  // furnace, anvil, coal, hammers, cooling trough, blanks, hood; Create press
  b.set(2, 1, 2, B.BLAST_FURNACE); b.set(2, 2, 2, B.C_BLAZE); b.fill(2, 2, 3, 6, 2, 2, B.BRINED || B.IRON);
  b.set(5, 1, 3, B.IRON); b.set(5, 2, 3, B.IRON); // anvil-ish
  b.set(7, 1, 2, B.COAL_BLOCK || B.COBBLE); b.set(7, 2, 3, B.RAWIRON);
  b.set(4, 2, 6, B.C_PRESS); b.set(6, 2, 6, B.C_SHAFT);
  b.set(2, 1, 7, B.CAULDRON, {}); b.set(7, 1, 8, B.CHEST);
  b.set(4, 5, 4, B.LANTERN); sign(b, 4, 5, D, "КУЗНЯ");
}

/* ============================ PORT SMALL ============================ */
function fishShop(b) {
  const W = 9, D = 8, H = 6;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.SPRUCE);
  b.hollow(0, W - 1, 1, 4, 0, D - 1, [B.SPRUCE, null], [B.SPRUCE, null], [B.TERRA, null]);
  arch(b, 4, 1, D - 1, "south", 2, 2);
  gableRoof(b, 0, W - 1, 0, D - 1, 5, [B.RED_TERRACOTTA, null], "x");
  b.fill(2, 6, 1, 1, 5, 6, B.SPRUCE); b.set(3, 2, 5, B.BARREL); b.set(5, 2, 5, B.BARREL);
  b.set(7, 1, 1, B.BARREL); b.set(1, 2, 1, B.CHEST); b.set(1, 3, 6, B.CYAN_WOOL);
  sign(b, 4, 4, D, "РЫБА");
}
function warehouseCargo(b) {
  const W = 16, D = 22, H = 10;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.hollow(0, W - 1, 1, 6, 0, D - 1, [B.SPRUCE, null], [B.SPRUCE, null], [B.DARKOAK, null]);
  arch(b, 7, 1, D - 1, "south", 3, 3); window(b, 3, 3, D - 1); window(b, 12, 3, D - 1);
  gableRoof(b, 0, W - 1, 0, D - 1, 7, [B.BROWN_TERRACOTTA, null], "z");
  // crate stacks + marked lanes + small office + Create conveyor/sorter
  for (const [cx, cz] of [[3, 4], [6, 4], [9, 4], [12, 4], [3, 9], [12, 9], [3, 14], [12, 14]]) { b.set(cx, 1, cz, B.BARREL); b.set(cx, 2, cz, B.BARREL); if (b.rng.chance(0.5)) b.set(cx, 3, cz, B.BARREL); }
  b.fill(6, 9, 1, 1, 16, 17, B.OAK); b.set(7, 2, 16, B.CARTOGRAPHY);
  b.fill(6, 9, 2, 2, 19, 19, B.C_CHAINCONV); b.set(6, 2, 19, B.C_DEPOT); b.set(9, 2, 19, B.C_CHUTE);
  b.set(13, 1, 19, B.CHEST); b.set(2, 4, 1, B.LANTERN);
  sign(b, 7, 5, D, "СКЛАД");
}
function loadingPlatform(b) {
  const W = 20, D = 16, H = 12;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.SPRUCE);
  // crane + ropes + platforms + crates + carts + lanterns; Create crane
  b.fill(4, 4, 1, 10, 4, 4, B.C_GIRDER); b.fill(4, 16, 10, 10, 4, 4, B.C_GIRDER);
  b.set(10, 9, 4, B.C_ROPEPULLEY); b.set(10, 8, 4, B.C_ROPE); b.set(10, 7, 4, B.C_DEPOT);
  b.set(16, 4, 4, B.C_GEARBOX); b.set(16, 3, 4, B.C_SHAFT);
  for (const [cx, cz] of [[6, 8], [8, 10], [12, 8], [14, 10]]) { b.set(cx, 1, cz, B.BARREL); }
  b.set(6, 1, 12, B.OAK); b.set(7, 1, 12, B.OAK); // cart
  b.set(18, 2, 12, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  lantern(b, 3, 6, 3); lantern(b, 17, 6, 13);
  sign(b, 10, 6, 14, "ПРИЧАЛ");
}

/* ============================ WATER INFRA ============================ */
function well(b) {
  const W = 7, D = 7, H = 8;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.COBBLE);
  ring(b, 3, 3, 1, 2, 1, B.CHISELED); disc(b, 3, 3, 1, 1, WATER[0], WATER[1]);
  for (const [px, pz] of [[1, 1], [5, 1], [1, 5], [5, 5]]) b.pillar(px, pz, 1, 4, B.DARKOAK);
  gableRoof(b, 1, 5, 1, 5, 5, [B.RED_TERRACOTTA, null], "x");
  b.set(3, 4, 3, B.C_ROPEPULLEY); b.set(3, 3, 3, B.C_ROPE); b.set(3, 2, 3, B.C_DEPOT);
  b.set(5, 1, 5, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  sign(b, 3, 3, 6, "КОЛОДЕЦ");
}
function pumpStation(b) {
  const W = 9, D = 10, H = 7;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.hollow(0, W - 1, 1, 4, 0, D - 1, [B.PRISMARINE_BRICKS, null], [B.COBBLE, null], [B.PRISMARINE, null]);
  arch(b, 4, 1, D - 1, "south", 2, 2);
  gableRoof(b, 0, W - 1, 0, D - 1, 5, [B.BROWN_TERRACOTTA, null], "x");
  // pipes + pump + tank + valves
  b.set(2, 1, 2, B.C_PUMP); b.fill(2, 2, 3, 5, 2, 2, B.C_PIPE); b.set(2, 6, 2, B.C_TANK);
  b.set(6, 1, 3, B.C_VALVE); b.fill(6, 6, 2, 4, 3, 3, B.C_PIPE); b.set(6, 5, 3, B.C_TANK);
  b.set(4, 1, 7, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  b.set(7, 1, 8, B.CHEST); lantern(b, 1, 4, 1);
  sign(b, 4, 4, D, "НАСОСНАЯ");
}
function drainHatch(b) {
  const W = 5, D = 5, H = 4;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.COBBLE);
  ring(b, 2, 2, 1, 2, 1, B.CHISELED);
  b.set(2, 1, 2, B.IRON_BARS); b.set(2, 2, 2, B.LADDER[0], { facing: "north", waterlogged: "false" });
  b.fill(1, 3, 0, 0, 1, 3, WATER[0], WATER[1]);
  sign(b, 2, 2, 4, "ВОДОСТОК");
}

/* ============================ MICRO-DUNGEONS MD-01..MD-08 ============================ */
function md01Cellar(b) {
  const W = 9, D = 9, H = 6;
  b.hollow(0, W - 1, 0, 4, 0, D - 1, [B.COBBDEEP, null], [B.COBBLE, null], [B.DEEPSLATE, null]);
  arch(b, 4, 1, D - 1, "south", 1, 2);
  for (const [cx, cz] of [[2, 2], [4, 2], [6, 2], [2, 6], [6, 6]]) { b.set(cx, 1, cz, B.BARREL); if (b.rng.chance(0.4)) b.set(cx, 2, cz, B.BARREL); }
  b.set(3, 1, 4, B.CRACKED); b.set(5, 1, 5, B.COBWEB); // broken floor
  chest(b, 7, 1, 7, [[0, "minecraft:potato", 3], [1, "minecraft:bread", 2]]);
  b.set(4, 3, 4, B.LANTERN); sign(b, 4, 3, D, "ПОГРЕБ");
}
function md02Pump(b) {
  const W = 9, D = 10, H = 7;
  b.hollow(0, W - 1, 0, 4, 0, D - 1, [B.PRISMARINE_BRICKS, null], [B.COBBLE, null], [B.PRISMARINE, null]);
  arch(b, 4, 1, D - 1, "south", 1, 2);
  b.fill(1, 7, 0, 1, 6, 8, WATER[0], WATER[1]); // flooded lower
  b.set(2, 2, 3, B.C_PUMP); b.fill(2, 2, 3, 5, 3, 3, B.C_PIPE); b.set(2, 6, 3, B.C_TANK);
  b.set(6, 2, 4, B.C_VALVE); b.set(4, 2, 2, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  chest(b, 7, 2, 8, [[0, "minecraft:iron_ingot", 2]]);
  b.set(4, 4, 5, B.LANTERN); sign(b, 4, 3, D, "НАСОСНАЯ");
}
function md03Warehouse(b) {
  const W = 11, D = 13, H = 7;
  b.hollow(0, W - 1, 0, 4, 0, D - 1, [B.SPRUCE, null], [B.SPRUCE, null], [B.DARKOAK, null]);
  arch(b, 5, 1, D - 1, "south", 2, 2);
  gableRoof(b, 0, W - 1, 0, D - 1, 5, [B.BROWN_TERRACOTTA, null], "z");
  for (const [cx, cz] of [[2, 3], [4, 3], [8, 3], [2, 8], [8, 8]]) b.set(cx, 1, cz, B.BARREL);
  b.set(9, 1, 10, B.CHEST); b.set(9, 1, 11, B.BOOKSHELF); // hidden compartment
  b.set(5, 2, 6, B.LANTERN); sign(b, 5, 4, D, "СКЛАД");
}
function md04Well(b) {
  const W = 7, D = 7, H = 18;
  b.hollow(0, W - 1, 0, H - 1, 0, D - 1, [B.COBBDEEP, null], [B.COBBLE, null], [B.DEEPSLATE, null]);
  b.fill(2, 4, 1, H - 2, 2, 4, "minecraft:air");
  for (let y = 2; y <= H - 3; y += 4) { b.fill(1, 5, y, y, 1, 5, B.SPRUCE); b.set(2, y + 1, 2, B.C_ROPE); }
  ladderShaft(b, 1, 1, 1, H - 2, "west");
  b.fill(2, 4, 0, 0, 2, 4, WATER[0], WATER[1]);
  chest(b, 5, 1, 5, [[0, "minecraft:string", 2]]);
  b.set(3, H - 2, 3, B.LANTERN);
}
function md05Cache(b) {
  const W = 7, D = 7, H = 5;
  b.hollow(0, W - 1, 0, 3, 0, D - 1, [B.MOSSY, null], [B.COARSE, null], [B.MOSS, null]);
  arch(b, 3, 1, D - 1, "south", 1, 2);
  b.set(2, 1, 2, B.BROWN_WOOL); b.set(3, 1, 2, B.CHEST); b.set(4, 1, 3, B.BARREL); // broken backpack
  b.set(5, 1, 5, B.COBWEB); b.set(1, 2, 1, B.LANTERN);
  sign(b, 3, 3, D, "ТАЙНИК");
}
function md06Contraband(b) {
  const W = 7, D = 12, H = 5;
  b.hollow(0, W - 1, 0, 3, 0, D - 1, [B.DEEPSLATE, null], [B.COBBLE, null], [B.DEEPSLATE, null]);
  arch(b, 3, 1, D - 1, "south", 1, 2);
  b.fill(2, 4, 1, 1, 2, 9, B.SPRUCE); // narrow tunnel
  b.set(1, 1, 5, B.BARREL); b.set(5, 1, 5, B.BARREL); b.set(3, 1, 9, B.CHEST);
  b.set(3, 2, 6, B.LANTERN); sign(b, 3, 3, D, "ПРОХОД");
}
function md07Signal(b) {
  const W = 7, D = 7, H = 14;
  b.hollow(0, W - 1, 0, 8, 0, D - 1, [B.CALCITE, null], [B.SMOOTHSTONE, null], [B.SMQ, null]);
  b.hollow(1, W - 2, 9, H - 1, 1, D - 2, [B.SPRUCE, null], [B.SPRUCE, null], [B.DARKOAK, null]);
  arch(b, 3, 1, D - 1, "south", 1, 2);
  b.set(3, 2, 3, B.C_WINDBEARING); b.set(3, 3, 3, B.C_SAILFRAME); b.set(3, 4, 3, B.C_SAIL_RED);
  b.set(3, H - 2, 3, B.BELL); b.set(5, H - 2, 5, B.C_NIXIE, {});
  b.set(3, 9, 5, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  chest(b, 5, 1, 5, [[0, "minecraft:torch", 3]]);
  ladderShaft(b, 1, 1, 1, H - 2, "west");
  sign(b, 3, 3, D, "СИГНАЛ");
}
function md08Collapsed(b) {
  const W = 9, D = 9, H = 10;
  b.hollow(0, W - 1, 0, 4, 0, D - 1, [B.MOSSY, null], [B.COBBLE, null], [B.MOSSY, null]);
  // collapsed half + vertical crack + lower room + hidden niche
  b.fill(4, 8, 1, 8, 3, 8, "minecraft:air");
  b.fill(5, 7, 0, 0, 4, 7, B.COBBLE);
  b.set(6, 1, 6, B.CHEST); b.set(2, 1, 2, B.BARREL); b.set(2, 2, 6, B.COBWEB);
  b.set(3, 2, 3, B.LANTERN); sign(b, 4, 3, D, "ОБВАЛ");
}

/* ============================ ABYSS-EDGE ============================ */
function abyssLookout(b) {
  const W = 11, D = 9, H = 8;
  b.fill(0, W - 1, 0, 1, 0, D - 1, B.CHISELED);
  // railing + warning signs + telescope + bench
  for (let x = 0; x <= W - 1; x++) { b.set(x, 2, 0, B.IRON_BARS); }
  for (let z = 0; z <= D - 1; z++) { b.set(0, 2, z, B.IRON_BARS); b.set(W - 1, 2, z, B.IRON_BARS); }
  b.set(5, 2, 2, B.C_BRACKET); b.set(5, 3, 2, B.C_SHAFT); b.set(5, 4, 2, B.C_NIXIE, {}); // telescope-ish
  b.set(2, 2, 6, B.SPRUCE); b.set(8, 2, 6, B.SPRUCE); // bench
  sign(b, 3, 3, 1, "ОБРЫВ"); sign(b, 7, 3, 1, "ОПАСНО");
  b.set(9, 2, 2, B.BELL);
  lantern(b, 1, 4, 1); lantern(b, 9, 4, 7);
}
function abyssGuardPost(b) {
  const W = 7, D = 7, H = 6;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.hollow(0, W - 1, 1, 4, 0, D - 1, [B.CALCITE, null], [B.SMOOTHSTONE, null], [B.SMQ, null]);
  arch(b, 3, 1, D - 1, "south", 1, 2); window(b, 1, 2, 3); window(b, 5, 2, 3);
  gableRoof(b, 0, W - 1, 0, D - 1, 5, [B.RED_TERRACOTTA, null], "x");
  b.set(2, 1, 2, B.BOOKSHELF); b.set(4, 1, 2, B.BARREL); b.set(3, 2, 4, B.BELL);
  sign(b, 3, 3, D, "СТРАЖА");
}
function abyssSignalPost(b) {
  const W = 5, D = 5, H = 12;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.pillar(2, 2, 1, H - 1, B.DARKOAK);
  b.set(2, H - 1, 2, B.BELL); b.set(2, H - 2, 2, B.C_NIXIE, {});
  b.set(2, 2, 2, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  sign(b, 2, 3, 4, "СИГНАЛ");
}

/* ============================ RARE VARIANTS ============================ */
function rareOldRepair(b) {
  const W = 9, D = 8, H = 8;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.COBBLE);
  b.hollow(0, W - 1, 1, 4, 0, D - 1, [B.MOSSY, null], [B.COBBLE, null], [B.MOSSY, null]);
  arch(b, 4, 1, D - 1, "south", 1, 2);
  // scaffolding + planks + temp supports + tools
  for (let y = 1; y <= 5; y++) { b.set(1, y, 1, B.SCAFFOLD); b.set(7, y, 1, B.SCAFFOLD); b.set(1, y, 6, B.SCAFFOLD); }
  b.fill(1, 1, 3, 3, 1, 6, B.SPRUCE); b.set(2, 1, 2, B.SPRUCE_LOG); b.set(6, 1, 5, B.BARREL);
  b.set(4, 2, 3, B.LANTERN); sign(b, 4, 3, D, "РЕМОНТ");
}
function rareNewBuild(b) {
  const W = 9, D = 8, H = 6;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  // foundation + building material + temp ladder
  b.fill(1, 7, 1, 1, 1, 6, B.SMOOTHSTONE);
  for (const [mx, mz] of [[2, 2], [4, 2], [6, 4], [3, 5]]) { b.set(mx, 2, mz, B.SPRUCE_LOG); }
  b.set(7, 2, 6, B.LADDER[0], { facing: "south", waterlogged: "false" });
  b.set(2, 2, 6, B.BARREL); b.set(5, 2, 6, B.CHEST);
  sign(b, 4, 3, D, "СТРОЙКА");
}
function rareDelverHome(b) {
  const W = 11, D = 9, H = 9;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.hollow(0, W - 1, 1, 6, 0, D - 1, [B.PLASTER, null], [B.OAK, null], [B.SPRUCE, null]);
  arch(b, 5, 1, D - 1, "south", 1, 2); window(b, 2, 3, D - 1); window(b, 8, 3, D - 1);
  gableRoof(b, 0, W - 1, 0, D - 1, 7, [B.BROWN_TERRACOTTA, null], "z");
  // dried gear, ropes, backpack, tools, maps, depth gauge
  b.set(1, 2, 1, B.C_ROPE); b.set(2, 3, 1, B.C_ROPE); b.set(3, 2, 1, B.BROWN_WOOL);
  b.set(8, 1, 2, B.CHEST); b.set(9, 2, 2, B.CARTOGRAPHY); b.set(6, 2, 5, B.SPRUCE);
  b.set(2, 5, 1, B.LANTERN); sign(b, 5, 4, D, "ДОМ ИСКАТЕЛЯ");
}

/* ============================ STREET POI ============================ */
function marketStall(b) {
  const W = 7, D = 5, H = 5;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.SMOOTHSTONE);
  for (const [px, pz] of [[1, 1], [5, 1], [1, 3], [5, 3]]) b.pillar(px, pz, 1, 3, B.DARKOAK);
  b.fill(1, 5, 4, 4, 1, 3, b.rng.choice([[B.RED_WOOL, null], [B.YELLOW_WOOL, null], [B.CYAN_WOOL, null]]));
  b.fill(2, 4, 1, 1, 2, 2, B.SPRUCE); b.set(2, 2, 2, B.BARREL); b.set(4, 2, 2, B.BARREL);
  lantern(b, 3, 4, 2);
}
function noticeBoard(b) {
  const W = 5, D = 3, H = 5;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.SMOOTHSTONE);
  b.pillar(1, 1, 1, 3, B.DARKOAK); b.pillar(3, 1, 1, 3, B.DARKOAK);
  b.fill(1, 3, 2, 3, 1, 1, B.OAK);
  b.set(1, 3, 1, B.WHITE_WOOL); b.set(2, 3, 1, B.YELLOW_WOOL); b.set(3, 3, 1, B.WHITE_WOOL);
  sign(b, 2, 4, 2, "ОБЪЯВЛЕНИЯ");
}
function ropeRack(b) {
  const W = 5, D = 3, H = 5;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.SMOOTHSTONE);
  b.pillar(1, 1, 1, 3, B.DARKOAK); b.pillar(3, 1, 1, 3, B.DARKOAK);
  b.fill(1, 3, 3, 3, 1, 1, B.DARKOAK);
  for (let x = 1; x <= 3; x++) b.set(x, 2, 1, B.C_ROPE);
  b.set(2, 1, 2, B.CHEST);
  sign(b, 2, 4, 2, "КАНАТЫ");
}
function memorialNiche(b) {
  const W = 5, D = 4, H = 6;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.fill(1, 3, 1, 3, 1, 1, B.CHISELED);
  b.set(2, 2, 1, B.AMETHYST); b.set(2, 3, 1, B.BUD);
  b.set(1, 2, 2, B.LANTERN); b.set(3, 2, 2, B.LANTERN);
  sign(b, 2, 4, 3, "ПАВШИМ");
}

/* ============================ EXTRA SMALL STRUCTURES & POI ============================ */
function shed(b) {
  const W = 7, D = 6, H = 4;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.COBBLE);
  b.hollow(0, W - 1, 1, 3, 0, D - 1, [B.SPRUCE, null], [B.SPRUCE, null], [B.SPRUCE, null]);
  arch(b, 3, 1, D - 1, "south", 2, 2);
  gableRoof(b, 0, W - 1, 0, D - 1, 4, [B.BROWN_TERRACOTTA, null], "x");
  b.set(1, 1, 1, B.BARREL); b.set(2, 1, 1, B.HAY); b.set(5, 1, 4, B.SPRUCE_LOG); b.set(4, 2, 4, B.CHEST);
  sign(b, 3, 3, D, "САРАЙ");
}
function canopy(b) {
  const W = 5, D = 5, H = 4;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.SMOOTHSTONE);
  for (const [px, pz] of [[1, 1], [3, 1], [1, 3], [3, 3]]) b.pillar(px, pz, 1, 3, B.DARKOAK);
  b.fill(1, 3, 4, 4, 1, 3, B.TERRA);
  b.set(2, 1, 2, B.BARREL); b.set(2, 2, 2, B.SPRUCE);
}
function laundry(b) {
  const W = 7, D = 5, H = 4;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.SMOOTHSTONE);
  b.pillar(1, 1, 1, 3, B.DARKOAK); b.pillar(5, 1, 1, 3, B.DARKOAK); b.fill(1, 5, 3, 3, 1, 1, B.DARKOAK);
  for (let x = 1; x <= 5; x++) b.set(x, 2, 1, b.rng.chance(0.5) ? B.WHITE_WOOL : B.CYAN_WOOL);
  b.set(2, 1, 3, B.CAULDRON, {}); b.set(4, 1, 3, B.BARREL);
  sign(b, 3, 3, 4, "ПРАЧЕЧНАЯ");
}
function bakery(b) {
  const W = 9, D = 8, H = 6;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.hollow(0, W - 1, 1, 4, 0, D - 1, [B.PLASTER, null], [B.OAK, null], [B.TERRA, null]);
  arch(b, 4, 1, D - 1, "south", 2, 2); window(b, 1, 2, D - 1); window(b, 7, 2, D - 1);
  gableRoof(b, 0, W - 1, 0, D - 1, 5, [B.RED_TERRACOTTA, null], "x");
  b.set(2, 1, 2, B.FURNACE); b.set(2, 2, 2, B.SMOKER); b.fill(5, 7, 1, 1, 2, 3, B.OAK);
  b.set(6, 2, 2, B.BARREL); b.set(7, 2, 3, B.CHEST); b.set(3, 3, 1, B.LANTERN);
  sign(b, 4, 4, D, "ПЕКАРНЯ");
}
function fireReservoir(b) {
  const W = 7, D = 7, H = 5;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.hollow(1, W - 2, 1, 3, 1, D - 2, [B.PRISMARINE_BRICKS, null], [B.COBBLE, null], [B.PRISMARINE, null]);
  b.fill(2, W - 3, 1, 2, 2, D - 3, WATER[0], WATER[1]);
  b.set(3, 4, 3, B.C_PIPE); b.set(3, 3, 3, B.C_VALVE);
  sign(b, 3, 3, D, "ВОДА");
}
function abandonedBuilding(b) {
  const W = 9, D = 8, H = 6;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.COBBLE);
  b.hollow(0, W - 1, 1, 4, 0, D - 1, [B.MOSSY, null], [B.COBBLE, null], [B.MOSSY, null]);
  arch(b, 4, 1, D - 1, "south", 1, 2); b.set(2, 2, D - 1, B.COBBLE); b.set(6, 2, D - 1, B.COBBLE);
  gableRoof(b, 0, W - 1, 0, D - 1, 5, [B.BROWN_TERRACOTTA, null], "x");
  b.set(1, 1, 1, B.BARREL); b.set(6, 1, 1, B.CHEST); b.set(3, 2, 1, B.COBWEB); b.set(7, 2, 5, B.COBWEB);
  b.set(5, 1, 5, B.MOSS); b.set(2, 1, 6, B.BROWN_WOOL);
  sign(b, 4, 3, D, "ЗАБРОШЕНО");
}
function houseReturnedDelver(b) {
  const W = 11, D = 9, H = 9;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.hollow(0, W - 1, 1, 6, 0, D - 1, [B.PLASTER, null], [B.OAK, null], [B.SPRUCE, null]);
  arch(b, 5, 1, D - 1, "south", 1, 2); window(b, 2, 3, D - 1); window(b, 8, 3, D - 1);
  gableRoof(b, 0, W - 1, 0, D - 1, 7, [B.BROWN_TERRACOTTA, null], "z");
  // damaged gear, relic items, repair traces, map with danger mark
  b.set(1, 2, 1, B.C_ROPE); b.set(2, 2, 1, B.BROWN_WOOL); b.set(3, 1, 1, B.CHEST);
  b.set(8, 1, 2, B.CARTOGRAPHY); b.set(9, 2, 2, B.BUD); b.set(6, 2, 5, B.SPRUCE);
  b.set(4, 1, 6, B.CRACKED); b.set(2, 5, 1, B.LANTERN);
  sign(b, 5, 4, D, "ВЕРНУЛСЯ");
}
function cartWreck(b) {
  const W = 5, D = 4, H = 3;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.SMOOTHSTONE);
  b.set(1, 1, 1, B.OAK); b.set(2, 1, 1, B.OAK); b.set(3, 1, 1, B.OAK); // broken cart bed
  b.set(1, 1, 2, B.BARREL); b.set(3, 1, 2, B.COBBLE); // spilled load + broken wheel
  b.set(2, 2, 1, B.SPRUCE);
}
function fountain(b) {
  const W = 7, D = 7, H = 4;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  ring(b, 3, 3, 1, 2, 1, B.CHISELED); disc(b, 3, 3, 1, 1, WATER[0], WATER[1]);
  b.set(3, 2, 3, B.C_PIPE); b.set(3, 3, 3, B.SEA);
  sign(b, 3, 3, 6, "ФОНТАН");
}
function greenhouse(b) {
  const W = 9, D = 7, H = 5;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.hollow(0, W - 1, 1, 3, 0, D - 1, [B.GLASS, null], [B.COARSE, null], [B.GLASS, null]);
  arch(b, 4, 1, D - 1, "south", 2, 2);
  gableRoof(b, 0, W - 1, 0, D - 1, 4, [B.GLASS, null], "x");
  for (let x = 2; x <= 6; x += 2) { b.set(x, 1, 2, B.FLOWER_POT); b.set(x, 1, 4, B.AZALEA); }
  b.set(7, 1, 5, B.WATER_CAULDRON || B.CAULDRON, {});
  sign(b, 4, 3, D, "ТЕПЛИЦА");
}
function watchtower(b) {
  const W = 9, D = 9, H = 20;
  b.hollow(0, W - 1, 0, 12, 0, D - 1, [B.CALCITE, null], [B.SMOOTHSTONE, null], [B.SMQ, null]);
  b.hollow(2, W - 3, 13, H - 1, 2, D - 3, [B.SPRUCE, null], [B.SPRUCE, null], [B.DARKOAK, null]);
  arch(b, 4, 1, D - 1, "south", 1, 2);
  b.set(4, H - 2, 4, B.BELL); b.set(6, H - 2, 6, B.C_NIXIE, {});
  b.set(4, 13, 6, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  ladderShaft(b, 1, 1, 1, H - 2, "west");
  sign(b, 4, 3, D, "БАШНЯ");
}
function relicExchange(b) {
  const W = 7, D = 5, H = 4;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.SMOOTHSTONE);
  b.pillar(1, 1, 1, 3, B.DARKOAK); b.pillar(5, 1, 1, 3, B.DARKOAK); b.fill(1, 5, 4, 4, 1, 3, B.CYAN_WOOL);
  b.fill(2, 4, 1, 1, 2, 2, B.SPRUCE); b.set(2, 2, 2, B.TINTED); b.set(4, 2, 2, B.CHEST);
  sign(b, 3, 3, 4, "ОБМЕН");
}
function knotTraining(b) {
  const W = 7, D = 6, H = 4;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.SMOOTHSTONE);
  b.pillar(1, 1, 1, 3, B.DARKOAK); b.pillar(5, 1, 1, 3, B.DARKOAK); b.fill(1, 5, 3, 3, 1, 1, B.DARKOAK);
  for (let x = 1; x <= 5; x += 2) b.set(x, 2, 1, B.C_ROPE);
  b.set(3, 1, 4, B.SPRUCE); sign(b, 3, 3, 5, "УЗЛЫ");
}
function animalPen(b) {
  const W = 9, D = 7, H = 3;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.COARSE);
  for (let x = 0; x <= W - 1; x++) { b.set(x, 1, 0, B.OAK); b.set(x, 1, D - 1, B.OAK); }
  for (let z = 0; z <= D - 1; z++) { b.set(0, 1, z, B.OAK); b.set(W - 1, 1, z, B.OAK); }
  b.set(2, 1, 2, B.HAY); b.set(6, 1, 4, B.HAY); b.set(4, 1, 3, B.CAULDRON, {});
  sign(b, 4, 2, D, "ДВОР");
}
function depthMarker(b) {
  const W = 3, D = 3, H = 5;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.CHISELED);
  b.pillar(1, 1, 1, 4, B.CHISELED);
  b.set(1, 3, 1, B.C_NIXIE, {}); b.set(1, 2, 1, B.BELL, {});
  sign(b, 1, 4, 2, "ГЛУБИНА");
}
function lanternRepair(b) {
  const W = 7, D = 6, H = 4;
  b.fill(0, W - 1, 0, 0, 0, D - 1, B.SMOOTHSTONE);
  b.hollow(0, W - 1, 1, 3, 0, D - 1, [B.SPRUCE, null], [B.SPRUCE, null], [B.SPRUCE, null]);
  arch(b, 3, 1, D - 1, "south", 1, 2);
  gableRoof(b, 0, W - 1, 0, D - 1, 4, [B.BROWN_TERRACOTTA, null], "x");
  b.fill(1, 5, 1, 1, 2, 2, B.OAK); b.set(2, 2, 2, B.LANTERN); b.set(4, 2, 2, B.LANTERN);
  b.set(5, 1, 4, B.CHEST); b.set(1, 2, 4, B.BARREL);
  sign(b, 3, 3, D, "ФОНАРИ");
}

/* ============================ registry ============================ */
const S = [
  // canonical
  ["great_gate", greatGate, "surface", 60, 30, 6001, "beard_thin"],
  ["great_pier", greatPier, "surface", 60, 30, 6002, "beard_thin"],
  ["guild_hq", guildHq, "surface", 60, 30, 6003, "beard_thin"],
  ["belchero", belchero, "surface", 60, 30, 6004, "beard_thin"],
  ["windmill", windmill, "surface", 50, 24, 6005, "beard_thin"],
  ["south_wharf", southWharf, "surface", 60, 30, 6006, "beard_thin"],
  // houses
  ["house_worker", houseWorker, "surface", 18, 8, 6101, "beard_thin"],
  ["house_delver", houseDelver, "surface", 20, 8, 6102, "beard_thin"],
  ["house_loner", houseLoner, "surface", 18, 8, 6103, "beard_thin"],
  ["house_port", housePort, "surface", 20, 8, 6104, "beard_thin"],
  ["house_merchant", houseMerchant, "surface", 22, 10, 6105, "beard_thin"],
  ["house_master", houseMaster, "surface", 22, 10, 6106, "beard_thin"],
  ["house_old", houseOld, "surface", 18, 8, 6107, "beard_thin"],
  ["house_rich", houseRich, "surface", 26, 12, 6108, "beard_thin"],
  // small industrial
  ["workshop_mechanic", workshopMechanic, "surface", 20, 10, 6201, "beard_thin"],
  ["workshop_rope", workshopRope, "surface", 20, 10, 6202, "beard_thin"],
  ["forge", forge, "surface", 20, 10, 6203, "beard_thin"],
  // port small
  ["fish_shop", fishShop, "surface", 18, 8, 6301, "beard_thin"],
  ["warehouse_cargo", warehouseCargo, "surface", 26, 12, 6302, "beard_thin"],
  ["loading_platform", loadingPlatform, "surface", 26, 12, 6303, "beard_thin"],
  // water
  ["well", well, "surface", 16, 8, 6401, "beard_thin"],
  ["pump_station", pumpStation, "surface", 18, 8, 6402, "beard_thin"],
  ["drain_hatch", drainHatch, "surface", 14, 6, 6403, "beard_thin"],
  // micro-dungeons
  ["md_01_cellar", md01Cellar, "underground", 16, 8, 6501, "beard_box"],
  ["md_02_pump", md02Pump, "underground", 16, 8, 6502, "beard_box"],
  ["md_03_warehouse", md03Warehouse, "underground", 18, 8, 6503, "beard_box"],
  ["md_04_well", md04Well, "underground", 16, 8, 6504, "beard_box"],
  ["md_05_cache", md05Cache, "surface", 14, 6, 6505, "beard_thin"],
  ["md_06_contraband", md06Contraband, "underground", 16, 8, 6506, "beard_box"],
  ["md_07_signal", md07Signal, "surface", 18, 8, 6507, "beard_thin"],
  ["md_08_collapsed", md08Collapsed, "surface", 18, 8, 6508, "beard_thin"],
  // abyss edge
  ["abyss_lookout", abyssLookout, "surface", 30, 14, 6601, "beard_thin"],
  ["abyss_guard_post", abyssGuardPost, "surface", 24, 12, 6602, "beard_thin"],
  ["abyss_signal_post", abyssSignalPost, "surface", 24, 12, 6603, "beard_thin"],
  // rare
  ["rare_old_repair", rareOldRepair, "surface", 22, 10, 6701, "beard_thin"],
  ["rare_new_build", rareNewBuild, "surface", 22, 10, 6702, "beard_thin"],
  ["rare_delver_home", rareDelverHome, "surface", 22, 10, 6703, "beard_thin"],
  // poi
  ["market_stall", marketStall, "surface", 14, 6, 6801, "beard_thin"],
  ["notice_board", noticeBoard, "surface", 12, 6, 6802, "beard_thin"],
  ["rope_rack", ropeRack, "surface", 12, 6, 6803, "beard_thin"],
  ["memorial_niche", memorialNiche, "surface", 14, 6, 6804, "beard_thin"],
  // extra small structures & POI
  ["shed", shed, "surface", 16, 6, 6901, "beard_thin"],
  ["canopy", canopy, "surface", 14, 6, 6902, "beard_thin"],
  ["laundry", laundry, "surface", 16, 6, 6903, "beard_thin"],
  ["bakery", bakery, "surface", 18, 8, 6904, "beard_thin"],
  ["fire_reservoir", fireReservoir, "surface", 16, 6, 6905, "beard_thin"],
  ["abandoned_building", abandonedBuilding, "surface", 18, 8, 6906, "beard_thin"],
  ["house_returned_delver", houseReturnedDelver, "surface", 22, 10, 6907, "beard_thin"],
  ["cart_wreck", cartWreck, "surface", 12, 6, 6908, "beard_thin"],
  ["fountain", fountain, "surface", 14, 6, 6909, "beard_thin"],
  ["greenhouse", greenhouse, "surface", 18, 8, 6910, "beard_thin"],
  ["watchtower", watchtower, "surface", 26, 12, 6911, "beard_thin"],
  ["relic_exchange", relicExchange, "surface", 14, 6, 6912, "beard_thin"],
  ["knot_training", knotTraining, "surface", 14, 6, 6913, "beard_thin"],
  ["animal_pen", animalPen, "surface", 16, 6, 6914, "beard_thin"],
  ["depth_marker", depthMarker, "surface", 12, 6, 6915, "beard_thin"],
  ["lantern_repair", lanternRepair, "surface", 16, 6, 6916, "beard_thin"],
];

/* ============================ emit ============================ */
function dumpJson(file, obj) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(obj, null, 2) + "\n"); }
function writeStructure(name, kind, spacing, sep, salt, adapt, startPool) {
  const startHeight = kind === "surface" ? { type: "minecraft:uniform", min_inclusive: { absolute: -4 }, max_inclusive: { absolute: 4 } } : { type: "minecraft:uniform", min_inclusive: { absolute: -24 }, max_inclusive: { absolute: -8 } };
  const project = kind === "surface" ? "WORLD_SURFACE_WG" : "OCEAN_FLOOR_WG";
  dumpJson(path.join(DATA, "worldgen", "structure", name + ".json"), {
    type: "minecraft:jigsaw", start_pool: startPool, size: 1, max_distance_from_center: 24, use_expansion_hack: false,
    start_height: startHeight, project_start_to_heightmap: project, biomes: "#madeinabyss:has_structure/" + name,
    step: kind === "surface" ? "surface_structures" : "underground_structures", terrain_adaptation: adapt,
  });
  dumpJson(path.join(DATA, "worldgen", "structure_set", name + ".json"), { structures: [{ structure: "madeinabyss:" + name, weight: 1 }], placement: { type: "minecraft:random_spread", salt, spacing, separation: sep, spread_type: "linear" } });
  dumpJson(path.join(DATA, "tags", "worldgen", "biome", "has_structure", name + ".json"), { values: ["#minecraft:is_overworld", "#madeinabyss:abyss_biomes"] });
}
function main() {
  const manifestPath = path.join(ROOT, "manifest.json");
  let manifest = []; try { manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")); } catch (e) { manifest = []; }
  const names = new Set(S.map(x => x[0]));
  manifest = manifest.filter(m => !names.has(m.name));
  S.forEach(([name, fn, kind, spacing, sep, salt, adapt], idx) => {
    const b = new Builder(8000 + idx * 17);
    fn(b); b.carveInterior();
    const [size, blocks] = b.build();
    writeNbt(path.join(DATA, "structures", name + ".nbt"), toNbt(size, blocks, b.palette));
    const startPool = "madeinabyss:" + name + "/start";
    dumpJson(path.join(DATA, "worldgen", "template_pool", name + ".json"), { fallback: "minecraft:empty", elements: [{ weight: 1, element: { element_type: "minecraft:single_pool_element", location: "madeinabyss:" + name, projection: "rigid", processors: "minecraft:empty" } }] });
    writeStructure(name, kind, spacing, sep, salt, adapt, startPool);
    manifest.push({ name, kind, size, blocks: blocks.length });
    console.log("built " + name.padEnd(20) + " size=" + size.join("x") + " blocks=" + blocks.length);
  });
  dumpJson(manifestPath, manifest);
  console.log("done -> " + ROOT);
}
main();