#!/usr/bin/env node
/*
 * "Made in Abyss" — Layer 0 (Orth) dungeon generator.
 * Adds the ten O-series research complexes (O-01 … O-10) as worldgen structures
 * for the `abyss:layer_0` dimension, in the SAME format as the existing pack
 * (gzip NBT, DataVersion 3955 / MC 1.21.1, jigsaw structure + structure_set +
 * template_pool + biome tag).
 *
 * Design goals (see the Layer-0 spec):
 *   - every dungeon is a finished route: entrance -> orientation -> first mechanic
 *     -> main zone (2-3 mechanisms) -> checkpoint -> reward -> exit / back path;
 *   - every critical puzzle has a Create path AND a vanilla/no-Create fallback that
 *     is physically passable (levers, redstone, rails, ladders, water, archways);
 *   - Create blocks use REAL ids from create-1.21.1-6.0.10 (verified against the jar);
 *   - each dungeon has its own visual theme and decoration / "lived-in" traces;
 *   - unique reward is a single chest (no duplicate unique reward on reset is a
 *     Controller concern handled by the mod; here we place one reward chest).
 *
 * Run:  node tools/gen_layer0_dungeons.js
 * Does NOT touch the existing structures; only adds new files + merges manifest.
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
function toT(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof T) return v;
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
  ANDESITE: "minecraft:andesite", POLANDESITE: "minecraft:polished_andesite", DIORITE: "minecraft:diorite",
  CALCITE: "minecraft:calcite", TUFF: "minecraft:tuff", TUFF_BRICKS: "minecraft:tuff_bricks",
  PLASTER: "minecraft:white_terracotta", SMQ: "minecraft:smooth_quartz", QUARTZ: "minecraft:quartz_block",
  TERRA: "minecraft:terracotta", DARKOAK: "minecraft:dark_oak_planks", SPRUCE: "minecraft:spruce_planks",
  OAK: "minecraft:oak_planks", CRIMSON: "minecraft:crimson_planks", WARPED: "minecraft:warped_planks",
  COPPER: "minecraft:copper_block", OXCOPPER: "minecraft:oxidized_copper", WEXCOPPER: "minecraft:weathered_copper",
  EXPOSED_COPPER: "minecraft:exposed_copper", GOLD: "minecraft:gold_block", IRON: "minecraft:iron_block",
  RAWGOLD: "minecraft:raw_gold_block", RAWIRON: "minecraft:raw_iron_block",
  GLASS: "minecraft:glass", TINTED: "minecraft:tinted_glass", AMETHYST: "minecraft:amethyst_block", BUD: "minecraft:budding_amethyst",
  OBS: "minecraft:obsidian", CRYOBS: "minecraft:crying_obsidian", SEA: "minecraft:sea_lantern", GLOW: "minecraft:glowstone",
  SHROOM: "minecraft:shroomlight", MAGMA: "minecraft:magma_block", BOOKSHELF: "minecraft:bookshelf",
  CHISELED_BOOKSHELF: "minecraft:chiseled_bookshelf", BARREL: "minecraft:barrel", CHEST: "minecraft:chest",
  MOSS: "minecraft:moss_block", PODZOL: "minecraft:podzol", COARSE: "minecraft:coarse_dirt", GRAVEL: "minecraft:gravel",
  CLAY: "minecraft:clay", SAND: "minecraft:sand", ICE: "minecraft:packed_ice", BLUEICE: "minecraft:blue_ice",
  MUD: "minecraft:mud", MUD_BRICKS: "minecraft:mud_bricks", PACKED_MUD: "minecraft:packed_mud",
  BONE: "minecraft:bone_block", PRISMARINE: "minecraft:prismarine", PRISMARINE_BRICKS: "minecraft:prismarine_bricks",
  DARK_PRISMARINE: "minecraft:dark_prismarine", BLACKSTONE: "minecraft:blackstone", POLBLACK: "minecraft:polished_blackstone",
  NETHERRACK: "minecraft:netherrack", QUARTZ_BRICKS: "minecraft:quartz_bricks",
  WHITE_WOOL: "minecraft:white_wool", RED_WOOL: "minecraft:red_wool", BLUE_WOOL: "minecraft:blue_wool",
  YELLOW_WOOL: "minecraft:yellow_wool", GREEN_WOOL: "minecraft:green_wool", BLACK_WOOL: "minecraft:black_wool",
  BROWN_WOOL: "minecraft:brown_wool", ORANGE_WOOL: "minecraft:orange_wool", PURPLE_WOOL: "minecraft:purple_wool",
  CYAN_WOOL: "minecraft:cyan_wool", LIME_WOOL: "minecraft:lime_wool", PINK_WOOL: "minecraft:pink_wool",
  LIGHT_BLUE_WOOL: "minecraft:light_blue_wool", MAGENTA_WOOL: "minecraft:magenta_wool",
  LANTERN: "minecraft:lantern", REDSTONE_LAMP: "minecraft:redstone_lamp", LEVER: "minecraft:lever",
  RAIL: "minecraft:rail", POWERED_RAIL: "minecraft:powered_rail", DETECTOR_RAIL: "minecraft:detector_rail",
  REDSTONE: "minecraft:redstone_wire", REDSTONE_TORCH: "minecraft:redstone_torch", TORCH: "minecraft:torch",
  WALL_TORCH: "minecraft:wall_torch", LADDER: "minecraft:ladder", SCAFFOLD: "minecraft:scaffolding",
  CHAIN: "minecraft:chain", BELL: "minecraft:bell", NOTE: "minecraft:note_block", JUKEBOX: "minecraft:jukebox",
  CAMPFIRE: "minecraft:campfire", SMOKER: "minecraft:smoker", FURNACE: "minecraft:furnace", BLAST_FURNACE: "minecraft:blast_furnace",
  CARTOGRAPHY: "minecraft:cartography_table", SMITH: "minecraft:smithing_table", GRINDSTONE: "minecraft:grindstone",
  STONECUTTER: "minecraft:stonecutter", LOOM: "minecraft:loom", BARREL2: "minecraft:barrel",
  COMPOSTER: "minecraft:composter", CAULDRON: "minecraft:cauldron", WATER_CAULDRON: "minecraft:water_cauldron",
  FLOWER_POT: "minecraft:flower_pot", POTTED: "minecraft:potted_flowering_azalea", AZALEA: "minecraft:azalea",
  FLOWAZ: "minecraft:flowering_azalea", MOSS_CARPET: "minecraft:moss_carpet", HANGROOT: "minecraft:hanging_roots",
  VINE: "minecraft:vine", WHEAT: "minecraft:wheat", HAY: "minecraft:hay_block",
  // Create (verified ids)
  C_SHAFT: "create:shaft", C_COG: "create:cogwheel", C_LCOG: "create:large_cogwheel",
  C_GEARBOX: "create:gearbox", C_GEARSHIFT: "create:gearshift", C_CLUTCH: "create:clutch",
  C_CRANK: "create:hand_crank", C_PUMP: "create:mechanical_pump", C_PIPE: "create:fluid_pipe",
  C_VALVE: "create:fluid_valve", C_TANK: "create:fluid_tank", C_PRESS: "create:mechanical_press",
  C_BASIN: "create:basin", C_BEARING: "create:mechanical_bearing", C_ROPEPULLEY: "create:rope_pulley",
  C_ROPE: "create:rope", C_WATERWHEEL: "create:water_wheel", C_LWW: "create:large_water_wheel",
  C_WINDBEARING: "create:windmill_bearing", C_ARM: "create:mechanical_arm", C_DEPLOYER: "create:deployer",
  C_SEQGEAR: "create:sequenced_gearshift", C_SPEEDCTRL: "create:rotation_speed_controller",
  C_SPEEDOMETER: "create:speedometer", C_STRESSOMETER: "create:stressometer", C_ANALOG: "create:analog_lever",
  C_REDLINK: "create:redstone_link", C_NIXIE: "create:nixie_tube", C_DISPLAY: "create:display_board",
  C_CHAINDRIVE: "create:encased_chain_drive", C_CHAINCONV: "create:chain_conveyor", C_FAN: "create:encased_fan",
  C_MILLSTONE: "create:millstone", C_CRUSH: "create:crushing_wheel", C_SAW: "create:mechanical_saw",
  C_DRILL: "create:mechanical_drill", C_GANTRY: "create:gantry_shaft", C_CHASSIS: "create:linear_chassis",
  C_GIRDER: "create:metal_girder", C_BRACKET: "create:metal_bracket", C_ANDESITE_LADDER: "create:andesite_ladder",
  C_BRASS_LADDER: "create:brass_ladder", C_BLAZE: "create:blaze_burner", C_STEAM: "create:steam_engine",
  C_CLOCKWORK: "create:clockwork_bearing", C_TURNTABLE: "create:turntable", C_ROSELAMP: "create:rose_quartz_lamp",
  C_SAILFRAME: "create:sail_frame", C_SAIL_WHITE: "create:white_sail", C_SAIL_BLUE: "create:blue_sail",
  C_SAIL_RED: "create:red_sail", C_CASING_ANDESITE: "create:andesite_casing", C_CASING_BRASS: "create:brass_casing",
  C_CASING_COPPER: "create:copper_casing", C_EXP: "create:experience_block", C_ITEMVAULT: "create:item_vault",
  C_DEPOT: "create:depot", C_CHUTE: "create:chute", C_SMARTCHUTE: "create:smart_chute",
  // Aeronautics (verified ids)
  A_PROPBEARING: "aeronautics:propeller_bearing", A_GYRO: "aeronautics:gyroscopic_propeller_bearing",
  A_PROP_ANDESITE: "aeronautics:andesite_propeller", A_PROP_WOOD: "aeronautics:wooden_propeller",
  A_PROP_SMART: "aeronautics:smart_propeller", A_LEVITITE: "aeronautics:levitite",
  A_PEARL: "aeronautics:pearlescent_levitite", A_BURNER: "aeronautics:adjustable_burner",
  A_VENT: "aeronautics:steam_vent", A_CANNON: "aeronautics:mounted_potato_cannon",
};
const WATER = ["minecraft:water", { level: "0" }];
const LAVA = ["minecraft:lava", { level: "0" }];
const CHAINP = ["minecraft:chain", { axis: "y", waterlogged: "false" }];
const LADDER = (facing) => ["minecraft:ladder", { facing, waterlogged: "false", "facing": facing }];
const stairs = (n, facing = "north", half = "bottom", shape = "straight") => [n, { facing, half, shape, waterlogged: "false" }];
const slab = (n, type = "bottom") => [n, { type, waterlogged: "false" }];
const lever = (face = "floor", facing = "north", power = "false") => ["minecraft:lever", { face, facing, powered: power }];
const railP = (shape = "north_south") => ["minecraft:rail", { shape, waterlogged: "false" }];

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
    // Any cell strictly inside the bounding box that was never explicitly set
    // becomes air, so the interior is hollow and all chambers are connected.
    for (let x = minx + 1; x <= maxx - 1; x++)
      for (let y = miny + 1; y <= maxy - 1; y++)
        for (let z = minz + 1; z <= maxz - 1; z++)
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
function arch(b, x, y, z, facing, w, h) {
  for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
    if (facing === "north" || facing === "south") b.set(x + i, y + j, z, "minecraft:air");
    else b.set(x, y + j, z + i, "minecraft:air");
  }
}
function lantern(b, x, y, z) { b.set(x, y, z, B.SEA); }
function chainLamp(b, x, y, z) { b.set(x, y, z, CHAINP[0], CHAINP[1]); b.set(x, y - 1, z, B.SEA); }
function wallTorch(b, x, y, z, facing) { b.set(x, y, z, B.WALL_TORCH, { facing }); }
function waterPool(b, x1, x2, z1, z2, y) { b.fill(x1, x2, y, y, z1, z2, WATER[0], WATER[1]); }
function chest(b, x, y, z, items) {
  const itemNodes = items.map(([slot, id, count, tag]) => {
    const f = [["Slot", new T(1, slot)], ["id", new T(8, id)], ["Count", new T(1, count)]];
    if (tag) f.push(["tag", toT(tag)]);
    return new T(10, f);
  });
  const nbt = { id: "minecraft:chest", Items: new T(9, [10, itemNodes]) };
  b.set(x, y, z, B.CHEST, { facing: "south", type: "single", waterlogged: "false" }, nbt);
}
function barrel(b, x, y, z) { b.set(x, y, z, B.BARREL, { facing: "up", open: "false" }); }
function sign(b, x, y, z, facing, text) {
  const nbt = {
    id: "minecraft:sign", front_text: {
      has_glowing_text: 0, color: "black",
      messages: new T(9, [8, [new T(8, String(text || "")), new T(8, ""), new T(8, ""), new T(8, "")]]),
    },
  };
  b.set(x, y, z, "minecraft:oak_sign", { rotation: "8", waterlogged: "false" }, nbt);
  // facing ignored for simplicity; rotation 8 = south
}
function itemFrame(b, x, y, z) { b.set(x, y, z, "minecraft:item_frame", { facing: "south", invisible: "false" }); }

/* ============================ shared room kit ============================ */
// A rectangular room with wall/floor/ceiling and an arched doorway on one side.
function room(b, x1, x2, y1, y2, z1, z2, wall, floor, ceil, door) {
  b.hollow(x1, x2, y1, y2, z1, z2, [wall, null], [floor, null], [ceil, null]);
  if (door) {
    const [dx, dz, facing, w, h] = door;
    arch(b, dx, y1 + 1, dz, facing, w, h);
  }
}
// connect two rooms along Z with a 3-wide, 3-tall corridor (carves air).
function corridorZ(b, x, z1, z2, y, w, h, floor) {
  for (let z = Math.min(z1, z2); z <= Math.max(z1, z2); z++) {
    for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) b.set(x + dx, y + dy, z, "minecraft:air");
    for (let dx = 0; dx < w; dx++) b.set(x + dx, y - 1, z, floor[0], floor[1]);
  }
}
function corridorX(b, z, x1, x2, y, w, h, floor) {
  for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) {
    for (let dz = 0; dz < w; dz++) for (let dy = 0; dy < h; dy++) b.set(x, y + dy, z + dz, "minecraft:air");
    for (let dz = 0; dz < w; dz++) b.set(x, y - 1, z + dz, floor[0], floor[1]);
  }
}
// vertical shaft with a ladder on one wall and a Create rope winch as alternative.
function ladderShaft(b, x, z, y1, y2, facing) {
  for (let y = y1; y <= y2; y++) { const L = LADDER(facing); b.set(x, y, z, L[0], L[1]); }
}

/* ============================ O-01 Observatory ============================ */
function o01Observatory(b) {
  // Theme: pale stone, brass instruments, star charts. Size ~38x34x28.
  const W = 34, D = 30, H = 26;
  // shell
  b.hollow(0, W - 1, 0, H - 1, 0, D - 1, [B.CALCITE, null], [B.POLANDESITE, null], [B.SMQ, null]);
  // entrance (south) + stairs up from a buried vestibule
  b.fill(14, 19, 0, 4, D - 1, D - 1, B.CALCITE);
  arch(b, 15, 1, D - 1, "south", 4, 3);
  for (let i = 0; i < 3; i++) b.fill(14 - i, 19 + i, 0, 0, D + i, D + i, ...stairs(B.CALCITE, "south"));
  sign(b, 13, 3, D - 2, "south", "O-01 OBSERVATORY");
  // 1. lower archive (south)
  room(b, 3, 13, 1, 7, 18, 27, B.CALCITE, B.OAK, B.SMQ);
  for (let x = 4; x <= 12; x += 4) { b.set(x, 2, 19, B.BOOKSHELF); b.set(x, 3, 19, B.BOOKSHELF); b.set(x, 5, 19, B.CHISELED_BOOKSHELF); }
  b.set(8, 2, 23, B.CARTOGRAPHY); b.set(10, 2, 23, B.BOOKSHELF); b.set(6, 2, 23, B.BOOKSHELF);
  itemFrame(b, 5, 4, 18); itemFrame(b, 11, 4, 18);
  lantern(b, 4, 6, 19); lantern(b, 12, 6, 19);
  // 2. meridian hall (center) — three rotatable pointers (Create turntables + fallback levers)
  room(b, 3, 30, 1, 12, 6, 16, B.CALCITE, B.POLANDESITE, B.SMQ);
  for (const [px, pz] of [[8, 9], [16, 9], [24, 9]]) {
    b.set(px, 1, pz, B.CHISELED); b.set(px, 2, pz, B.C_TURNTABLE);
    b.set(px, 3, pz, B.C_SHAFT); b.set(px, 4, pz, B.C_NIXIE, { });
    b.set(px + 1, 2, pz, B.LEVER[0], { face: "floor", facing: "north", powered: "false" }); // fallback
    wallTorch(b, px - 1, 4, pz, "east");
  }
  // star-chart floor mosaic
  for (let x = 6; x <= 28; x++) for (let z = 12; z <= 15; z++) if ((x + z) % 3 === 0) b.set(x, 1, z, B.GOLD);
  chainLamp(b, 10, 11, 12); chainLamp(b, 22, 11, 12);
  // 3. gallery of false lights (west) — real path marked by note blocks + white lamps
  room(b, 3, 12, 1, 8, 18, 27, B.CALCITE, B.DIORITE, B.SMQ);
  for (let z = 19; z <= 26; z += 2) {
    b.set(4, 3, z, B.GLOW); // decoy lamps
    b.set(6, 1, z, B.NOTE[0], {}); // audio cue line
  }
  for (let z = 19; z <= 26; z++) b.set(9, 1, z, B.SEA); // correct path (white pulse)
  b.set(10, 2, 27, B.CAMPFIRE[0], {});
  // 4. echo well (vertical, north-west) — resonator + echos
  b.fill(4, 8, 1, 20, 2, 6, B.CALCITE); // shaft walls
  b.fill(5, 7, 1, 19, 3, 5, "minecraft:air");
  b.set(6, 1, 4, B.NOTE[0], {}); b.set(6, 8, 4, B.NOTE[0], {}); b.set(6, 15, 4, B.NOTE[0], {});
  ladderShaft(b, 5, 3, 1, 19, "west");
  b.set(7, 1, 4, B.C_BELL || B.BELL, {}); // resonator (bell)
  // 5. upper platform (rotating sight) — Create turntable + gantry
  room(b, 14, 30, 13, 22, 3, 16, B.CALCITE, B.POLANDESITE, B.SMQ);
  b.set(22, 14, 9, B.C_TURNTABLE); b.set(22, 15, 9, B.C_GANTRY); b.set(22, 16, 9, B.C_CHASSIS);
  for (const [dx, dz] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) b.set(22 + dx, 14, 9 + dz, B.C_SHAFT);
  b.set(22, 17, 9, B.C_NIXIE, {});
  b.set(16, 14, 5, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  lantern(b, 15, 20, 4); lantern(b, 29, 20, 15);
  // 6. observer's room (reward, north-east)
  room(b, 22, 31, 13, 20, 3, 13, B.CALCITE, B.OAK, B.SMQ);
  b.set(24, 14, 5, B.BOOKSHELF); b.set(26, 14, 5, B.BOOKSHELF);
  b.set(28, 14, 5, B.CARTOGRAPHY);
  chest(b, 27, 14, 10, [[0, "minecraft:compass", 1], [1, "minecraft:map", 1], [2, "minecraft:paper", 3], [3, "minecraft:book", 1]]);
  sign(b, 23, 16, 4, "south", "OBSERVER CACHE");
  // decoration: dust sheets, tripod marks, feathers, puddles
  for (let i = 0; i < 30; i++) { const x = b.rng.int(2, W - 3), z = b.rng.int(2, D - 3); if (b.get(x, 1, z)?.[3] === B.POLANDESITE) b.set(x, 1, z, b.rng.chance(0.5) ? B.MOSSY : B.CRACKED); }
  b.set(12, 1, 24, WATER[0], WATER[1]);
}

/* ============================ O-02 Mill heart ============================ */
function o02MillHeart(b) {
  // Theme: timber, copper pipes, gears, water. Size ~44x36x30.
  const W = 40, D = 32, H = 28;
  b.hollow(0, W - 1, 0, H - 1, 0, D - 1, [B.DEEPSLATE, null], [B.COBBDEEP, null], [B.DARKOAK, null]);
  // service entry (south) behind flour store
  b.fill(17, 22, 0, 4, D - 1, D - 1, B.DEEPSLATE);
  arch(b, 18, 1, D - 1, "south", 4, 3);
  for (let i = 0; i < 3; i++) b.fill(17 - i, 22 + i, 0, 0, D + i, D + i, ...stairs(B.COBBDEEP, "south"));
  sign(b, 16, 3, D - 2, "south", "O-02 MILL HEART");
  // flour dust + sacks
  for (let i = 0; i < 8; i++) b.set(b.rng.int(17, 22), 1, b.rng.int(26, 30), B.WHITE_WOOL);
  // 1. main shaft hall (center) — vertical shaft from blades + gear lines
  room(b, 10, 30, 1, 16, 8, 24, B.DEEPSLATE, B.COBBDEEP, B.DARKOAK);
  b.fill(19, 21, 1, 15, 15, 17, B.C_SHAFT); // main vertical shaft
  b.set(20, 16, 16, B.C_GEARBOX);
  b.set(20, 14, 16, B.C_LCOG); b.set(18, 14, 16, B.C_COG); b.set(22, 14, 16, B.C_COG);
  b.set(20, 12, 16, B.C_CLUTCH);
  b.set(23, 2, 16, B.LEVER[0], { face: "floor", facing: "north", powered: "false" }); // fallback clutch
  // 2. ratio room (east) — two gear trains with speed gauges
  room(b, 24, 37, 1, 10, 8, 20, B.DEEPSLATE, B.SPRUCE, B.DARKOAK);
  for (const z of [11, 17]) {
    b.fill(27, 34, 3, 3, z, z, B.C_SHAFT);
    b.set(27, 3, z, B.C_COG); b.set(29, 3, z, B.C_LCOG); b.set(31, 3, z, B.C_COG); b.set(33, 3, z, B.C_GEARBOX);
    b.set(28, 4, z, B.C_SPEEDOMETER); b.set(32, 4, z, B.C_STRESSOMETER);
  }
  b.set(35, 2, 14, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  // 3. pump chamber (west) — water + valve + Create pump / fallback bucket
  room(b, 3, 15, 1, 10, 8, 22, B.DEEPSLATE, B.COBBDEEP, B.DARKOAK);
  waterPool(b, 4, 14, 18, 21, 1);
  b.set(6, 2, 12, B.C_PUMP); b.set(6, 3, 12, B.C_PIPE); b.fill(6, 6, 4, 4, 12, 12, B.C_PIPE);
  b.set(8, 2, 12, B.C_VALVE); b.set(8, 3, 12, B.C_TANK);
  b.set(12, 2, 20, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  b.set(4, 2, 20, B.CAULDRON[0], {}); // fallback manual basin
  lantern(b, 4, 8, 9); lantern(b, 14, 8, 21);
  // 4. counterweight platform (north) — balance a bridge
  room(b, 12, 28, 1, 12, 2, 7, B.DEEPSLATE, B.SPRUCE, B.DARKOAK);
  b.fill(13, 27, 1, 1, 4, 4, B.C_GIRDER); // bridge deck
  b.set(14, 2, 4, B.C_ROPE); b.set(14, 3, 4, B.C_ROPEPULLEY);
  b.set(20, 1, 6, B.IRON); b.set(20, 2, 6, B.C_DEPOT); // counterweight
  b.set(26, 2, 6, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  // 5. lower machine archive (reward)
  room(b, 12, 27, 1, 8, 26, 31, B.DEEPSLATE, B.DARKOAK, B.DARKOAK);
  b.set(14, 2, 27, B.BOOKSHELF); b.set(16, 2, 27, B.BOOKSHELF);
  b.set(24, 2, 27, B.C_WRENCH || B.IRON, {});
  chest(b, 20, 2, 29, [[0, "create:copper_backtank", 1], [1, "minecraft:copper_ingot", 4], [2, "minecraft:iron_ingot", 3], [3, "minecraft:book", 1]]);
  sign(b, 13, 4, 30, "south", "MILL ARCHIVE");
  // timber supports, oil drips, flour footprints
  for (let x = 11; x <= 29; x += 6) { b.pillar(x, 9, 1, 15, B.DARKOAK); b.set(x, 3, 9, CHAINP[0], CHAINP[1]); }
  b.rubble(3, W - 4, 3, D - 4, 1, [[B.COBBDEEP, null], [B.CRACKED, null]], 0.05);
}

/* ============================ O-03 Cistern ============================ */
function o03Cistern(b) {
  // Theme: wet stone, teal water, rusty grates, pipes. Size ~48x42x26.
  const W = 44, D = 38, H = 24;
  b.hollow(0, W - 1, 0, H - 1, 0, D - 1, [B.PRISMARINE_BRICKS, null], [B.DARK_PRISMARINE, null], [B.PRISMARINE, null]);
  // dry hatch (south) with schema
  b.fill(19, 24, 0, 4, D - 1, D - 1, B.PRISMARINE_BRICKS);
  arch(b, 20, 1, D - 1, "south", 4, 3);
  for (let i = 0; i < 3; i++) b.fill(19 - i, 24 + i, 0, 0, D + i, D + i, ...stairs(B.PRISMARINE_BRICKS, "south"));
  sign(b, 18, 3, D - 2, "south", "O-03 TIDAL CISTERN");
  b.set(22, 2, D - 3, B.CARTOGRAPHY);
  // 1. distribution hall (three pipes)
  room(b, 6, 37, 1, 12, 20, 34, B.PRISMARINE_BRICKS, B.DARK_PRISMARINE, B.PRISMARINE);
  for (const x of [12, 22, 32]) {
    b.set(x, 3, 22, B.C_PIPE); b.fill(x, x, 4, 8, 22, 22, B.C_PIPE);
    b.set(x, 9, 22, B.C_VALVE); b.set(x, 10, 22, B.C_TANK);
    b.set(x + 1, 2, 24, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  }
  waterPool(b, 7, 36, 30, 33, 1);
  lantern(b, 7, 10, 21); lantern(b, 36, 10, 21);
  // 2. tide gate hall (center) — massive gate, pressure diff
  room(b, 10, 33, 1, 14, 8, 18, B.PRISMARINE_BRICKS, B.DARK_PRISMARINE, B.PRISMARINE);
  b.fill(19, 24, 1, 8, 12, 12, B.C_GIRDER); // gate frame
  b.set(20, 2, 12, B.C_VALVE); b.set(23, 2, 12, B.C_PUMP);
  b.set(16, 2, 16, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  b.set(27, 2, 16, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  chainLamp(b, 15, 12, 10); chainLamp(b, 28, 12, 10);
  // 3. flooded store (west) — floating crates, raised platform
  room(b, 3, 15, 1, 10, 8, 22, B.PRISMARINE_BRICKS, B.DARK_PRISMARINE, B.PRISMARINE);
  waterPool(b, 4, 14, 9, 21, 1); waterPool(b, 4, 14, 9, 21, 2);
  b.fill(5, 8, 3, 3, 10, 13, B.SPRUCE); // raised platform
  barrel(b, 6, 4, 11); barrel(b, 9, 4, 12);
  b.set(12, 2, 20, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  // 4. pump room (north) — drain service tunnel
  room(b, 12, 30, 1, 10, 2, 7, B.PRISMARINE_BRICKS, B.DARK_PRISMARINE, B.PRISMARINE);
  b.set(16, 2, 4, B.C_PUMP); b.fill(16, 16, 3, 6, 4, 4, B.C_PIPE); b.set(16, 7, 4, B.C_TANK);
  b.set(26, 2, 4, B.C_VALVE);
  b.set(21, 2, 6, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  waterPool(b, 13, 29, 3, 6, 1);
  // 5. viewing niche (reward) behind grate
  room(b, 33, 41, 1, 8, 3, 12, B.PRISMARINE, B.DARK_PRISMARINE, B.PRISMARINE);
  b.fill(33, 33, 2, 6, 4, 11, B.IRON); // grate
  chest(b, 38, 2, 6, [[0, "minecraft:water_bucket", 1], [1, "minecraft:kelp", 3], [2, "minecraft:prismarine_shard", 3], [3, "minecraft:map", 1]]);
  sign(b, 34, 4, 5, "south", "LOWER CACHE");
  lantern(b, 40, 6, 10);
  // algae, shells, tide marks, floating scraps
  for (let i = 0; i < 40; i++) { const x = b.rng.int(2, W - 3), z = b.rng.int(2, D - 3), y = b.rng.int(1, 3); if (b.get(x, y, z)?.[3] === B.DARK_PRISMARINE) b.set(x, y, z, b.rng.chance(0.5) ? B.MOSS : B.PRISMARINE); }
}

/* ============================ O-04 Subtown ============================ */
function o04Subtown(b) {
  // Theme: oldest rough human camp — timber, chalk, hide, low ceilings. Size ~56x48x34.
  const W = 50, D = 44, H = 30;
  b.hollow(0, W - 1, 0, H - 1, 0, D - 1, [B.TUFF_BRICKS, null], [B.COBBDEEP, null], [B.TUFF, null]);
  // buried stair (south)
  b.fill(22, 27, 0, 4, D - 1, D - 1, B.TUFF_BRICKS);
  arch(b, 23, 1, D - 1, "south", 4, 3);
  for (let i = 0; i < 4; i++) b.fill(22 - i, 27 + i, 0, 0, D + i, D + i, ...stairs(B.COBBDEEP, "south"));
  sign(b, 21, 3, D - 2, "south", "O-04 SUBTOWN");
  b.set(25, 2, D - 3, B.TORCH[0], {});
  // 1. common store (south) — empty shelves, broken crates
  room(b, 6, 43, 1, 8, 28, 40, B.TUFF_BRICKS, B.COBBDEEP, B.TUFF);
  for (let x = 8; x <= 40; x += 6) { b.set(x, 2, 29, B.SPRUCE); b.set(x, 3, 29, B.SPRUCE); b.set(x, 5, 29, B.AIR || "minecraft:air"); }
  barrel(b, 10, 2, 38); barrel(b, 12, 2, 37);
  b.set(20, 2, 34, B.CAMPFIRE[0], {});
  // 2. tent street (center) — stone bases + poles silhouette
  room(b, 6, 43, 1, 10, 12, 26, B.TUFF_BRICKS, B.COARSE, B.TUFF);
  for (let x = 10; x <= 40; x += 6) {
    b.fill(x, x + 2, 1, 1, 14, 16, B.COBBDEEP); // tent base
    b.pillar(x, 14, 2, 6, B.SPRUCE); b.pillar(x + 2, 16, 2, 6, B.SPRUCE);
    b.fill(x, x + 2, 6, 6, 14, 16, B.WHITE_WOOL); // hide roof
    b.set(x + 1, 2, 15, B.TORCH[0], {});
  }
  // 3. first maps hall (west) — three fragments on a stand
  room(b, 3, 15, 1, 12, 12, 26, B.TUFF_BRICKS, B.SPRUCE, B.TUFF);
  b.set(6, 2, 16, B.CARTOGRAPHY); b.set(9, 2, 16, B.BOOKSHELF); b.set(12, 2, 16, B.BOOKSHELF);
  for (const [mx, mz] of [[7, 20], [9, 20], [11, 20]]) itemFrame(b, mx, 4, mz);
  b.set(8, 2, 23, B.NOTE[0], {});
  lantern(b, 4, 9, 13); lantern(b, 14, 9, 25);
  // 4. weighing workshop (east) — balance a lift table
  room(b, 34, 47, 1, 12, 12, 26, B.TUFF_BRICKS, B.SPRUCE, B.TUFF);
  b.fill(37, 43, 2, 2, 16, 16, B.C_GIRDER); // lift table
  b.set(38, 3, 16, B.C_ROPE); b.set(38, 4, 16, B.C_ROPEPULLEY);
  b.set(40, 2, 18, B.IRON); b.set(42, 2, 18, B.GOLD); // weights
  b.set(45, 2, 22, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  // 5. chronicler's room (reward, north)
  room(b, 18, 32, 1, 10, 3, 11, B.TUFF_BRICKS, B.SPRUCE, B.TUFF);
  b.set(20, 2, 5, B.BOOKSHELF); b.set(22, 2, 5, B.BOOKSHELF); b.set(30, 2, 5, B.BOOKSHELF);
  b.set(25, 2, 4, B.CARTOGRAPHY);
  chest(b, 25, 2, 8, [[0, "minecraft:book", 1], [1, "minecraft:map", 1], [2, "minecraft:charcoal", 4], [3, "minecraft:leather", 2]]);
  sign(b, 19, 5, 10, "south", "CHRONICLER");
  // chalk marks, pegs, rotted planks, numbered crates
  for (let i = 0; i < 40; i++) { const x = b.rng.int(3, W - 4), z = b.rng.int(3, D - 4); if (b.get(x, 1, z)?.[3] === B.COBBDEEP) b.set(x, 1, z, b.rng.chance(0.5) ? B.MOSSY : B.CRACKED); }
  b.rubble(4, W - 5, 4, D - 5, 1, [[B.COBBDEEP, null], [B.CRACKED, null], [B.GRAVEL, null]], 0.06);
}

/* ============================ O-05 Cargo descent ============================ */
function o05CargoDescent(b) {
  // Theme: long wet tunnels, rails, chains, vertical. Size ~42x38x48 (tall).
  const W = 38, D = 34, H = 46;
  b.hollow(0, W - 1, 0, H - 1, 0, D - 1, [B.DEEPSLATE, null], [B.COBBDEEP, null], [B.DEEPSLATE, null]);
  // disguised door (south) behind crates
  b.fill(16, 21, 0, 4, D - 1, D - 1, B.DEEPSLATE);
  arch(b, 17, 1, D - 1, "south", 4, 3);
  for (let i = 0; i < 3; i++) b.fill(16 - i, 21 + i, 0, 0, D + i, D + i, ...stairs(B.COBBDEEP, "south"));
  sign(b, 15, 3, D - 2, "south", "O-05 CARGO");
  // 1. cargo yard (south, tall) — platform, rails, winch, 3 hanging loads
  room(b, 4, 33, 1, 14, 20, 31, B.DEEPSLATE, B.COBBDEEP, B.DEEPSLATE);
  b.fill(6, 31, 1, 1, 22, 22, B.RAIL[0], railP("north_south"));
  b.fill(6, 31, 1, 1, 26, 26, B.RAIL[0], railP("north_south"));
  b.set(10, 2, 24, B.C_ROPEPULLEY); b.set(10, 3, 24, B.C_ROPE); b.set(10, 4, 24, B.C_ROPE);
  b.set(18, 2, 24, B.C_DEPOT); b.set(18, 3, 24, B.IRON); // hanging load
  b.set(26, 2, 24, B.LEVER[0], { face: "floor", facing: "north", powered: "false" }); // winch fallback
  for (const [hx, hz] of [[8, 28], [18, 28], [28, 28]]) { b.set(hx, 12, hz, CHAINP[0], CHAINP[1]); b.set(hx, 9, hz, CHAINP[0], CHAINP[1]); b.set(hx, 6, hz, B.BARREL); }
  b.set(30, 10, 26, B.A_PEARL); b.set(30, 11, 26, B.A_LEVITITE); // Aeronautics cargo balloon (decorative lift)
  lantern(b, 5, 12, 21); lantern(b, 32, 12, 21);
  // 2. tide lock (center) — two airlock doors, water timing
  room(b, 8, 29, 1, 12, 8, 18, B.DEEPSLATE, B.COBBDEEP, B.DEEPSLATE);
  b.fill(17, 20, 1, 8, 12, 12, B.IRON); // door A
  b.fill(17, 20, 1, 8, 16, 16, B.IRON); // door B
  b.set(14, 2, 14, B.C_VALVE); b.set(23, 2, 14, B.C_PUMP);
  b.set(18, 2, 10, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  waterPool(b, 9, 28, 13, 15, 1);
  // 3. vertical shaft (north, tall) — platforms, counterweights, safety points
  b.fill(10, 27, 15, 44, 3, 10, "minecraft:air");
  for (let y = 16; y <= 42; y += 6) {
    b.fill(11, 26, y, y, 4, 9, B.SPRUCE); // platform
    b.set(12, y + 1, 5, B.C_ROPE); b.set(12, y + 2, 5, B.C_ROPEPULLEY);
    b.set(25, y + 1, 8, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
    chainLamp(b, 18, y + 4, 6);
  }
  ladderShaft(b, 11, 4, 15, 43, "west");
  // 4. false-marker tunnel (east) — choose safe route
  room(b, 30, 37, 1, 8, 8, 30, B.DEEPSLATE, B.COBBDEEP, B.DEEPSLATE);
  for (let z = 10; z <= 28; z += 3) { b.set(31, 2, z, B.TORCH[0], {}); b.set(31, 3, z, b.rng.chance(0.5) ? B.RED_WOOL : B.GREEN_WOOL); }
  b.set(33, 2, 20, B.NOTE[0], {});
  // 5. lower station (reward, bottom) — brake + transition to layer 1
  room(b, 12, 27, 1, 8, 3, 10, B.DEEPSLATE, B.COBBDEEP, B.DEEPSLATE);
  b.set(16, 2, 5, B.C_GEARSHIFT); b.set(20, 2, 5, B.C_CLUTCH); b.set(24, 2, 5, B.C_BRAKE || B.C_COG);
  b.set(18, 2, 8, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  chest(b, 22, 2, 7, [[0, "minecraft:lead", 1], [1, "minecraft:iron_ingot", 3], [2, "minecraft:torch", 6], [3, "minecraft:book", 1]]);
  sign(b, 13, 5, 9, "south", "LOWER STATION");
  // 6. safety platform (prep) — ropes & gear check
  b.fill(13, 16, 9, 9, 11, 13, B.SPRUCE);
  b.set(14, 10, 12, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  // wet walls, old rails, chains
  b.rubble(3, W - 4, 3, D - 4, 1, [[B.COBBDEEP, null], [B.CRACKED, null]], 0.06);
}

/* ============================ O-06 Ghetto labyrinth ============================ */
function o06Ghetto(b) {
  // Theme: vertical timber shanty in the cliff. Size ~46x34x52 (tall).
  const W = 40, D = 30, H = 50;
  // rough shell of packed mud / deepslate
  b.fillRand(0, W - 1, 0, H - 1, 0, D - 1, [[B.PACKED_MUD, null], [B.DEEPSLATE, null], [B.COBBDEEP, null]]);
  // carve vertical open volume
  b.fill(2, W - 3, 1, H - 2, 2, D - 3, "minecraft:air");
  b.fill(2, W - 3, 0, 0, 2, D - 3, B.COBBDEEP);
  // upper entrance (south top)
  b.fill(16, 23, H - 4, H - 1, D - 1, D - 1, B.PACKED_MUD);
  arch(b, 17, H - 4, D - 1, "south", 5, 3);
  sign(b, 15, H - 2, D - 2, "south", "O-06 GHETTO");
  // 1. top entry board + barter
  b.set(18, H - 2, D - 3, B.BELL, {}); b.set(20, H - 2, D - 3, B.BARREL);
  // 2. stair shaft: three levels of landings and bridges
  for (let y = 6; y <= H - 8; y += 8) {
    b.fill(4, W - 5, y, y, 4, D - 5, B.SPRUCE); // landing
    b.fill(8, 14, y, y, 6, 12, "minecraft:air"); // opening
    // railings
    b.fill(4, W - 5, y + 1, y + 1, 4, 4, B.DARKOAK);
    b.set(6, y + 2, 6, B.LANTERN);
    ladderShaft(b, 5, 5, y, y + 7, "west");
    // plank bridge to the side
    b.fill(20, 30, y, y, 10, 11, B.SPRUCE);
    if (b.rng.chance(0.5)) b.set(24, y, 10, B.C_ROPE);
  }
  // 3. courtyard over the void (mid) — kitchen + NPC corner
  const cy = 22;
  b.fill(14, 26, cy, cy, 12, 20, B.SPRUCE);
  b.set(16, cy + 1, 14, B.CAMPFIRE[0], {}); b.set(18, cy + 1, 14, B.CAULDRON[0], {});
  b.set(24, cy + 1, 18, B.BARREL); b.set(22, cy + 1, 18, B.CHEST);
  b.set(20, cy + 4, 16, CHAINP[0], CHAINP[1]); b.set(20, cy + 3, 16, B.LANTERN);
  // 4. bridge store (repair a crossing)
  room(b, 28, 37, cy, cy + 5, 12, 22, B.PACKED_MUD, B.SPRUCE, B.DARKOAK);
  b.set(30, cy + 1, 14, B.SPRUCE); b.set(32, cy + 1, 14, B.SPRUCE); b.set(34, cy + 1, 14, B.SPRUCE); // parts
  b.set(33, cy + 1, 18, B.C_ROPE); b.set(33, cy + 2, 18, B.C_ROPEPULLEY);
  b.set(35, cy + 1, 20, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  // 5. quiet path (west) — sneak past watch post; noise = wool path
  for (let y = 8; y <= 18; y++) { b.set(4, y, 8, B.WHITE_WOOL); b.set(4, y, 9, B.WHITE_WOOL); }
  b.set(6, 10, 10, B.NOTE[0], {});
  // 6. lower winch (reward) — restore lift to cache
  const ly = 4;
  b.fill(10, 20, ly, ly, 4, 12, B.SPRUCE);
  b.set(14, ly + 1, 6, B.C_ROPEPULLEY); b.set(14, ly + 2, 6, B.C_ROPE); b.set(14, ly + 3, 6, B.C_ROPE);
  b.set(16, ly + 1, 8, B.IRON); b.set(16, ly + 2, 8, B.C_DEPOT);
  b.set(18, ly + 1, 10, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  chest(b, 12, ly + 1, 10, [[0, "minecraft:iron_ingot", 2], [1, "minecraft:string", 4], [2, "minecraft:map", 1]]);
  // hanging laundry, cats, patched roofs, potted plants
  for (let i = 0; i < 26; i++) { const y = b.rng.int(6, H - 6), x = b.rng.int(4, W - 5), z = b.rng.int(4, D - 5); if (b.get(x, y, z)?.[3] === "minecraft:air") b.set(x, y, z, b.rng.chance(0.5) ? B.WHITE_WOOL : B.BROWN_WOOL); }
  for (let i = 0; i < 10; i++) b.set(b.rng.int(4, W - 5), b.rng.int(6, H - 6), b.rng.int(4, D - 5), B.FLOWER_POT);
}

/* ============================ O-07 Relic archive ============================ */
function o07RelicArchive(b) {
  // Theme: dry stone, metal cases, glass, scales. Size ~40x36x24.
  const W = 36, D = 32, H = 22;
  b.hollow(0, W - 1, 0, H - 1, 0, D - 1, [B.DEEPSLATE, null], [B.POLDEEP, null], [B.DEEPSLATE, null]);
  b.fill(15, 20, 0, 4, D - 1, D - 1, B.DEEPSLATE);
  arch(b, 16, 1, D - 1, "south", 4, 3);
  for (let i = 0; i < 3; i++) b.fill(15 - i, 20 + i, 0, 0, D + i, D + i, ...stairs(B.POLDEEP, "south"));
  sign(b, 14, 3, D - 2, "south", "O-07 RELIC ARCHIVE");
  // 1. intake lobby (south) — log, gloves, inventory list
  room(b, 4, 31, 1, 8, 20, 28, B.DEEPSLATE, B.POLDEEP, B.DEEPSLATE);
  b.set(8, 2, 22, B.BOOKSHELF); b.set(10, 2, 22, B.BOOKSHELF); b.set(27, 2, 22, B.BOOKSHELF);
  b.set(18, 2, 26, B.CARTOGRAPHY);
  b.set(6, 2, 26, B.LANTERN); b.set(29, 2, 26, B.LANTERN);
  // 2. weighing room (west) — 3 samples to match
  room(b, 3, 13, 1, 10, 8, 18, B.DEEPSLATE, B.POLDEEP, B.DEEPSLATE);
  b.set(6, 2, 12, B.C_DEPOT); b.set(8, 2, 12, B.C_DEPOT); b.set(10, 2, 12, B.C_DEPOT);
  b.set(6, 3, 12, B.RAWGOLD); b.set(8, 3, 12, B.RAWIRON); b.set(10, 3, 12, B.AMETHYST);
  b.set(11, 2, 16, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  lantern(b, 4, 8, 9);
  // 3. resonance hall (center) — relic cases react to tone
  room(b, 14, 30, 1, 12, 8, 20, B.DEEPSLATE, B.POLDEEP, B.DEEPSLATE);
  for (let x = 16; x <= 28; x += 4) { b.set(x, 2, 10, B.TINTED); b.set(x, 3, 10, B.TINTED); b.set(x, 4, 10, B.TINTED); b.set(x, 2, 18, B.TINTED); }
  b.set(18, 2, 14, B.NOTE[0], {}); b.set(22, 2, 14, B.NOTE[0], {}); b.set(26, 2, 14, B.NOTE[0], {});
  b.set(20, 2, 16, B.C_REDLINK); b.set(24, 2, 16, B.C_NIXIE, {});
  chainLamp(b, 16, 10, 12); chainLamp(b, 28, 10, 12);
  // 4. storage chamber (north) — rows of cases, some sealed
  room(b, 6, 30, 1, 10, 2, 7, B.DEEPSLATE, B.POLDEEP, B.DEEPSLATE);
  for (let x = 8; x <= 28; x += 5) { b.set(x, 2, 4, B.IRON); b.set(x, 3, 4, B.TINTED); b.set(x, 5, 4, B.IRON); }
  b.set(18, 2, 6, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  // 5. appraiser's room (reward)
  room(b, 24, 33, 1, 8, 2, 7, B.DEEPSLATE, B.SPRUCE, B.DEEPSLATE);
  b.set(26, 2, 4, B.CARTOGRAPHY); b.set(30, 2, 4, B.BOOKSHELF);
  chest(b, 28, 2, 6, [[0, "minecraft:spyglass", 1], [1, "minecraft:book", 1], [2, "minecraft:amethyst_shard", 2]]);
  sign(b, 25, 5, 6, "south", "APPRAISER");
  lantern(b, 32, 6, 6);
  // dust, gloves, seals, scratches
  b.rubble(3, W - 4, 3, D - 4, 1, [[B.CRACKED, null], [B.POLDEEP, null]], 0.05);
}

/* ============================ O-08 Shipwreck cave ============================ */
function o08Shipwreck(b) {
  // Theme: sea cave, hulls, nets, tide. Size ~52x44x30.
  const W = 46, D = 40, H = 26;
  b.hollow(0, W - 1, 0, H - 1, 0, D - 1, [B.DEEPSLATE, null], [B.SAND, null], [B.DEEPSLATE, null]);
  // stone entrance (south) from beach
  b.fill(20, 25, 0, 4, D - 1, D - 1, B.DEEPSLATE);
  arch(b, 21, 1, D - 1, "south", 4, 3);
  for (let i = 0; i < 3; i++) b.fill(20 - i, 25 + i, 0, 0, D + i, D + i, ...stairs(B.SAND, "south"));
  sign(b, 19, 3, D - 2, "south", "O-08 WRECKS");
  // 1. hull hall (south) — tilted wooden hulls, plank walk
  room(b, 4, 41, 1, 12, 20, 36, B.DEEPSLATE, B.SAND, B.DEEPSLATE);
  for (const [hx, hz, len] of [[10, 24, 8], [24, 26, 10], [36, 23, 7]]) {
    b.fill(hx, hx + 2, 1, 4, hz, hz + len, B.SPRUCE); // hull side
    b.fill(hx, hx + 2, 1, 1, hz, hz + len, B.DARKOAK); // keel
    b.set(hx + 1, 5, hz + 2, B.SPRUCE); b.set(hx + 1, 6, hz + 2, B.SPRUCE); // mast stub
  }
  b.fill(6, 40, 2, 2, 30, 31, B.SPRUCE); // plank walk
  waterPool(b, 5, 40, 32, 35, 1);
  lantern(b, 5, 10, 21); lantern(b, 40, 10, 21);
  // 2. tide pocket (center) — short passage floods on cycle
  room(b, 10, 33, 1, 10, 8, 18, B.DEEPSLATE, B.SAND, B.DEEPSLATE);
  waterPool(b, 11, 32, 9, 17, 1);
  b.set(14, 2, 12, B.C_VALVE); b.set(28, 2, 12, B.C_PUMP);
  b.set(21, 2, 16, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  // 3. net cavern (west) — tangled nets block passage
  room(b, 3, 15, 1, 10, 8, 20, B.DEEPSLATE, B.SAND, B.DEEPSLATE);
  for (let z = 9; z <= 19; z++) { b.set(6, 3, z, B.WHITE_WOOL); b.set(6, 4, z, B.WHITE_WOOL); if (z % 2 === 0) b.set(6, 5, z, B.WHITE_WOOL); }
  b.set(12, 2, 18, B.LEVER[0], { face: "floor", facing: "north", powered: "false" }); // cut nets (fallback)
  b.set(4, 2, 10, B.C_SAW); // Create saw alternative
  // 4. air chamber (north) — safe rest, old campfire
  room(b, 12, 30, 1, 10, 2, 7, B.DEEPSLATE, B.SAND, B.DEEPSLATE);
  b.set(16, 2, 4, B.CAMPFIRE[0], {}); b.set(20, 2, 4, B.WHITE_WOOL); b.set(24, 2, 4, B.BARREL);
  b.set(28, 2, 6, B.LANTERN);
  // 5. boatman's cache (reward)
  room(b, 33, 42, 1, 8, 3, 12, B.DEEPSLATE, B.SAND, B.DEEPSLATE);
  b.set(35, 2, 5, B.BARREL); b.set(38, 2, 5, B.CHEST);
  chest(b, 39, 2, 8, [[0, "minecraft:cod", 3], [1, "minecraft:water_bucket", 1], [2, "minecraft:map", 1], [3, "minecraft:string", 2]]);
  sign(b, 34, 5, 11, "south", "BOAT CACHE");
  lantern(b, 41, 6, 10);
  // crabs (decor), shells, seaweed, wet walls
  for (let i = 0; i < 30; i++) { const x = b.rng.int(3, W - 4), z = b.rng.int(3, D - 4); if (b.get(x, 1, z)?.[3] === B.SAND) b.set(x, 1, z, b.rng.chance(0.5) ? B.GRAVEL : B.CLAY); }
}

/* ============================ O-09 Signal tower ============================ */
function o09SignalTower(b) {
  // Theme: stone base, timber top, bells, flags. Surface tower. Size ~28x28x42.
  const W = 24, D = 24, H = 40;
  // stone base
  b.hollow(0, W - 1, 0, 14, 0, D - 1, [B.CALCITE, null], [B.POLANDESITE, null], [B.SMQ, null]);
  // timber upper
  b.hollow(2, W - 3, 15, H - 1, 2, D - 3, [B.SPRUCE, null], [B.SPRUCE, null], [B.DARKOAK, null]);
  // door (south)
  arch(b, 10, 1, D - 1, "south", 4, 3);
  for (let i = 0; i < 3; i++) b.fill(10 - i, 13 + i, 0, 0, D + i, D + i, ...stairs(B.CALCITE, "south"));
  sign(b, 9, 3, D - 2, "south", "O-09 SIGNAL");
  // 1. lower guard room (south base) — schedule, cot, locker
  room(b, 4, 19, 1, 8, 14, 21, B.CALCITE, B.SPRUCE, B.SMQ);
  b.set(6, 2, 16, B.BOOKSHELF); b.set(8, 2, 16, B.BOOKSHELF);
  b.set(16, 2, 16, B.WHITE_WOOL); b.set(16, 3, 16, B.WHITE_WOOL); // cot
  b.set(18, 2, 18, B.BARREL);
  b.set(12, 2, 19, B.CARTOGRAPHY);
  lantern(b, 5, 6, 15); lantern(b, 18, 6, 20);
  // 2. bell hall (mid base) — several bells of different tone
  room(b, 4, 19, 9, 14, 4, 19, B.CALCITE, B.SPRUCE, B.SMQ);
  for (const [bx, bz] of [[8, 8], [12, 8], [16, 8], [8, 15], [16, 15]]) { b.set(bx, 12, bz, B.BELL, {}); b.set(bx, 13, bz, CHAINP[0], CHAINP[1]); }
  b.set(12, 10, 12, B.NOTE[0], {});
  // 3. flag platform (upper) — restore flag code
  room(b, 4, 19, 16, 24, 4, 19, B.SPRUCE, B.SPRUCE, B.DARKOAK);
  for (const [fx, fz, col] of [[7, 7, B.RED_WOOL], [12, 7, B.BLUE_WOOL], [17, 7, B.YELLOW_WOOL], [7, 16, B.GREEN_WOOL], [17, 16, B.WHITE_WOOL]]) {
    b.pillar(fx, fz, 17, 21, B.DARKOAK); b.fill(fx, fx, 20, 21, fz, fz, col);
  }
  b.set(12, 17, 12, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  chainLamp(b, 6, 23, 6); chainLamp(b, 17, 23, 17);
  // 4. wind gallery (upper mid) — vane + stabilization
  b.set(12, 20, 12, B.C_WINDBEARING); b.set(12, 21, 12, B.C_SAILFRAME); b.set(12, 22, 12, B.C_SAIL_WHITE);
  b.set(15, 20, 12, B.A_PROPBEARING); b.set(15, 21, 12, B.A_PROP_ANDESITE); // Aeronautics signal propeller
  b.set(15, 17, 12, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  // 5. top post (reward) — send signal / cache
  room(b, 6, 17, 26, 34, 6, 17, B.SPRUCE, B.SPRUCE, B.DARKOAK);
  b.set(9, 27, 9, B.C_NIXIE, {}); b.set(14, 27, 9, B.C_REDLINK);
  b.set(11, 27, 14, B.BELL, {});
  chest(b, 14, 27, 14, [[0, "minecraft:firework_star", 2], [1, "minecraft:map", 1], [2, "minecraft:torch", 4]]);
  sign(b, 7, 29, 16, "south", "SIGNAL POST");
  lantern(b, 7, 32, 7); lantern(b, 16, 32, 16);
  // ladder up the interior
  ladderShaft(b, 5, 5, 1, 33, "west");
  // weather marks, fuel store
  b.set(4, 2, 4, B.BARREL); b.set(19, 2, 4, B.BARREL);
}

/* ============================ O-10 Red-whistle training ============================ */
function o10Training(b) {
  // Theme: safe stone terrace, training gear, bright. Surface. Size ~36x28x18.
  const W = 32, D = 26, H = 16;
  // terrace floor
  b.fill(0, W - 1, 0, 1, 0, D - 1, B.CALCITE);
  b.fill(1, W - 2, 2, 2, 1, D - 2, B.POLANDESITE);
  // low perimeter wall (open-air)
  b.fill(0, W - 1, 2, 3, 0, 0, B.CALCITE); b.fill(0, W - 1, 2, 3, D - 1, D - 1, B.CALCITE);
  b.fill(0, 0, 2, 3, 0, D - 1, B.CALCITE); b.fill(W - 1, W - 1, 2, 3, 0, D - 1, B.CALCITE);
  // entrance gap (south)
  arch(b, 14, 2, D - 1, "south", 4, 2);
  for (let i = 0; i < 2; i++) b.fill(14 - i, 17 + i, 1, 1, D + i, D + i, ...stairs(B.CALCITE, "south"));
  sign(b, 13, 3, D - 2, "south", "O-10 TRAINING");
  // 1. gear rack (south-west)
  b.set(4, 3, 20, B.C_ITEMVAULT); b.set(6, 3, 20, B.BARREL); b.set(8, 3, 20, B.BOOKSHELF);
  b.set(5, 3, 18, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  // 2. stone wall with 3 safe ledges (climb)
  b.fill(10, 16, 3, 8, 6, 6, B.CALCITE);
  b.fill(11, 15, 3, 3, 7, 7, B.CHISELED); b.fill(11, 15, 5, 5, 7, 7, B.CHISELED); b.fill(11, 15, 7, 7, 7, 7, B.CHISELED);
  b.set(12, 9, 7, "minecraft:ladder", { facing: "south", waterlogged: "false" });
  // 3. suspension bridge with safety line
  b.fill(20, 28, 4, 4, 6, 7, B.SPRUCE);
  b.set(20, 5, 6, B.DARKOAK); b.set(28, 5, 6, B.DARKOAK);
  b.set(24, 6, 6, B.C_ROPE); b.set(24, 7, 6, B.C_ROPE);
  b.set(22, 5, 6, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  // 4. hand lift (Create rope pulley + fallback winch)
  b.fill(4, 8, 3, 3, 4, 8, B.SPRUCE);
  b.set(6, 4, 6, B.C_ROPEPULLEY); b.set(6, 5, 6, B.C_ROPE); b.set(6, 6, 6, B.C_DEPOT);
  b.set(6, 3, 8, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  // 5. water reservoir with valve
  b.fill(10, 16, 3, 3, 18, 22, B.PRISMARINE_BRICKS);
  waterPool(b, 11, 15, 19, 21, 3);
  b.set(13, 4, 18, B.C_VALVE); b.set(13, 5, 18, B.C_PIPE);
  b.set(15, 3, 20, B.LEVER[0], { face: "floor", facing: "north", powered: "false" });
  // 6. supply carry lane (crates to move)
  b.set(22, 3, 18, B.BARREL); b.set(24, 3, 18, B.BARREL); b.set(26, 3, 18, B.BARREL);
  b.set(24, 3, 21, B.C_DEPOT); b.set(24, 4, 21, B.C_CHUTE);
  // 7. final lookout (north) with view to the Gate
  b.fill(12, 20, 3, 3, 2, 4, B.CHISELED);
  b.set(14, 4, 3, B.BELL, {}); b.set(18, 4, 3, B.C_NIXIE, {});
  chest(b, 16, 4, 3, [[0, "minecraft:lead", 1], [1, "minecraft:torch", 4], [2, "minecraft:bread", 3], [3, "minecraft:book", 1]]);
  sign(b, 13, 5, 4, "south", "LOOKOUT");
  // dummies + targets
  for (const [dx, dz] of [[10, 12], [22, 12]]) { b.pillar(dx, dz, 3, 5, B.DARKOAK); b.set(dx, 5, dz, B.WHITE_WOOL); b.set(dx, 6, dz, B.RED_WOOL); }
  lantern(b, 3, 6, 3); lantern(b, 28, 6, 22);
}

/* ============================ registry ============================ */
const DUNGEONS = [
  { name: "o_01_observatory", fn: o01Observatory, kind: "underground", spacing: 34, sep: 16, salt: 5101, adapt: "beard_box", size: [38, 34, 28] },
  { name: "o_02_mill_heart", fn: o02MillHeart, kind: "underground", spacing: 34, sep: 16, salt: 5102, adapt: "beard_box", size: [44, 36, 30] },
  { name: "o_03_cistern", fn: o03Cistern, kind: "underground", spacing: 36, sep: 16, salt: 5103, adapt: "beard_box", size: [48, 42, 26] },
  { name: "o_04_subtown", fn: o04Subtown, kind: "underground", spacing: 40, sep: 18, salt: 5104, adapt: "beard_box", size: [56, 48, 34] },
  { name: "o_05_cargo_descent", fn: o05CargoDescent, kind: "underground", spacing: 36, sep: 16, salt: 5105, adapt: "beard_box", size: [42, 38, 48] },
  { name: "o_06_ghetto_labyrinth", fn: o06Ghetto, kind: "underground", spacing: 36, sep: 16, salt: 5106, adapt: "beard_box", size: [46, 34, 52] },
  { name: "o_07_relic_archive", fn: o07RelicArchive, kind: "underground", spacing: 34, sep: 16, salt: 5107, adapt: "beard_box", size: [40, 36, 24] },
  { name: "o_08_shipwreck_cave", fn: o08Shipwreck, kind: "underground", spacing: 38, sep: 16, salt: 5108, adapt: "beard_box", size: [52, 44, 30] },
  { name: "o_09_signal_tower", fn: o09SignalTower, kind: "surface", spacing: 40, sep: 20, salt: 5109, adapt: "beard_thin", size: [28, 28, 42] },
  { name: "o_10_training", fn: o10Training, kind: "surface", spacing: 34, sep: 18, salt: 5110, adapt: "beard_thin", size: [36, 28, 18] },
];

/* ============================ metadata (spec §8.5) ============================ */
const META = {
  o_01_observatory: { display_name: "Обсерватория первых карт", district: "north-east", mechanics: ["N1", "N2", "N4", "S3"], create_mode: "none", required_parts: ["entrance", "archive", "meridian_hall", "false_lights", "echo_well", "upper_platform", "reward"], controller_flags: ["map_piece_1", "bearing_north", "bearing_east", "false_beacons_solved", "echo_route_found", "observatory_cache_open", "reward_claimed"], reward: "Старая карта Орта", fallback: "Поворотные указатели через таблички/рычаги вместо Create-туретблов" },
  o_02_mill_heart: { display_name: "Сердце северных мельниц", district: "north", mechanics: ["K1", "K2", "F1", "G1"], create_mode: "optional", required_parts: ["entrance", "main_shaft", "ratio_room", "pump_room", "counterweight", "reward"], controller_flags: ["main_shaft_connected", "ratio_correct", "water_pressure_ok", "counterweight_balanced", "mill_archive_open", "reward_claimed"], reward: "Ремкомплект механизма", fallback: "Ручной вороток + редстоун-схема + ручная помпа" },
  o_03_cistern: { display_name: "Цистерна приливов", district: "south", mechanics: ["F1", "F2", "F5", "G2", "L3"], create_mode: "optional", required_parts: ["entrance", "distribution", "tide_gate", "flooded_store", "pump", "reward"], controller_flags: ["cistern_inlet_open", "reservoir_a_full", "reservoir_b_level", "tide_gate_open", "pump_repaired", "lower_cache_reached", "reward_claimed"], reward: "Водостойкий контейнер", fallback: "Ручная помпа, 4-позиционные клапаны, вёдра, аварийная заслонка" },
  o_04_subtown: { display_name: "Подгород первых стоянок", district: "central", mechanics: ["N2", "N4", "G2", "S1", "L2"], create_mode: "none", required_parts: ["entrance", "store", "tent_street", "map_hall", "weighing", "reward"], controller_flags: ["camp_marker_found", "map_fragments_placed", "lift_weight_balanced", "old_signal_tuned", "chronicler_room_open", "reward_claimed"], reward: "Архив основания Орта", fallback: "Ручной подъёмный стол, резонатор, метки лагеря" },
  o_05_cargo_descent: { display_name: "Старый грузовой спуск", district: "south", mechanics: ["G1", "G3", "K1", "F5", "L3", "L4"], create_mode: "optional", required_parts: ["entrance", "cargo_yard", "tide_lock", "vertical_shaft", "false_marker", "lower_station", "safety"], controller_flags: ["cargo_balance_ok", "tide_cycle_safe", "brake_repaired", "false_marker_route", "lower_station_powered", "illegal_descent_unlocked", "reward_claimed"], reward: "Усиленная страховочная связка", fallback: "Ручные лебёдки, цепные блоки, противовесы, ведёрный слив, резервный тормоз" },
  o_06_ghetto_labyrinth: { display_name: "Вертикальный лабиринт гетто", district: "cliff", mechanics: ["G3", "N1", "E3", "L1", "L2"], create_mode: "none", required_parts: ["entrance", "stair_shaft", "courtyard", "bridge_store", "quiet_path", "lower_winch"], controller_flags: ["upper_route_marked", "bridge_parts_found", "bridge_repaired", "quiet_path_open", "lift_balanced", "ghetto_trust_level", "reward_claimed"], reward: "Короткая карта гетто", fallback: "Социальное прохождение (помощь жителям) + ручной подъёмник" },
  o_07_relic_archive: { display_name: "Запечатанный архив реликвий", district: "east", mechanics: ["S1", "K2", "G2", "L2"], create_mode: "none", required_parts: ["entrance", "intake", "weighing", "resonance", "storage", "reward"], controller_flags: ["archive_log_found", "weights_matched", "resonance_tuned", "safe_case_selected", "archive_reward_claimed", "reward_claimed"], reward: "Оценочная лупа", fallback: "Ручные весы, последовательность нот, маркировка ящиков" },
  o_08_shipwreck_cave: { display_name: "Пещера выброшенных кораблей", district: "coast", mechanics: ["F5", "N3", "E1", "L2"], create_mode: "none", required_parts: ["entrance", "hull_hall", "tide_pocket", "net_cavern", "air_chamber", "reward"], controller_flags: ["tide_window_known", "net_passage_open", "air_pocket_found", "boat_cache_open", "reward_claimed"], reward: "Карта приливов", fallback: "Ожидание прилива, нож/пила Create, тепловой индикатор" },
  o_09_signal_tower: { display_name: "Башня дальнего сигнала", district: "caldera", mechanics: ["S1", "S2", "N1", "N4", "L4"], create_mode: "optional", required_parts: ["entrance", "guard", "bell_hall", "flag_platform", "wind_gallery", "top_post"], controller_flags: ["bell_sequence_ok", "flag_code_set", "wind_direction_known", "signal_sent", "signal_acknowledged", "reward_claimed"], reward: "Сигнальный фонарь", fallback: "Ручной колокол, флаги, флюгер, подтверждение снизу" },
  o_10_training: { display_name: "Полигон Красных свистков", district: "west", mechanics: ["G3", "L2", "L3", "N2", "K1", "F1"], create_mode: "none", required_parts: ["rack", "climb_wall", "bridge", "hand_lift", "water", "carry", "lookout"], controller_flags: ["rope_tied", "mask_checked", "lamp_checked", "bridge_crossed", "cargo_delivered", "training_signal_sent", "red_whistle_trial_complete", "reward_claimed"], reward: "Стартовый комплект T0", fallback: "Полностью ванильное прохождение (канаты, рычаги, лестницы)" },
};

/* ============================ emit ============================ */
function dumpJson(file, obj) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(obj, null, 2) + "\n"); }

function writeStructure(name, kind, spacing, sep, salt, adapt, startPool) {
  const startHeight = kind === "surface"
    ? { type: "minecraft:uniform", min_inclusive: { absolute: -4 }, max_inclusive: { absolute: 4 } }
    : { type: "minecraft:uniform", min_inclusive: { absolute: -24 }, max_inclusive: { absolute: -8 } };
  const project = kind === "surface" ? "WORLD_SURFACE_WG" : "OCEAN_FLOOR_WG";
  dumpJson(path.join(DATA, "worldgen", "structure", name + ".json"), {
    type: "minecraft:jigsaw", start_pool: startPool, size: 1,
    max_distance_from_center: 24, use_expansion_hack: false,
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
  const manifestPath = path.join(ROOT, "manifest.json");
  let manifest = [];
  try { manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")); } catch (e) { manifest = []; }
  const names = new Set(DUNGEONS.map(d => d.name));
  manifest = manifest.filter(m => !names.has(m.name));

  DUNGEONS.forEach((d, idx) => {
    const b = new Builder(7000 + idx * 13);
    d.fn(b);
    b.carveInterior();
    const [size, blocks] = b.build();
    writeNbt(path.join(DATA, "structures", d.name + ".nbt"), toNbt(size, blocks, b.palette));
    const startPool = "madeinabyss:" + d.name + "/start";
    dumpJson(path.join(DATA, "worldgen", "template_pool", d.name + ".json"), {
      fallback: "minecraft:empty",
      elements: [{ weight: 1, element: { element_type: "minecraft:single_pool_element", location: "madeinabyss:" + d.name, projection: "rigid", processors: "minecraft:empty" } }],
    });
    writeStructure(d.name, d.kind, d.spacing, d.sep, d.salt, d.adapt, startPool);
    const m = META[d.name];
    dumpJson(path.join(DATA, "dungeon_data", d.name + ".json"), {
      schema_version: 1,
      id: "abyss:" + d.name,
      display_name: m.display_name,
      layer: 0,
      district: m.district,
      unique_in_world: true,
      max_per_layer: 1,
      size: size,
      mechanics: m.mechanics,
      create_mode: m.create_mode,
      required_parts: m.required_parts,
      fallback_required: true,
      controller_flags: m.controller_flags,
      reward: m.reward,
      fallback: m.fallback,
      reset_policy: "mechanisms_only_keep_reward",
      activation_radius: 48,
      max_ticking_block_entities_per_room: 60,
      max_active_entities_per_room: 25,
    });
    manifest.push({ name: d.name, kind: d.kind, size, blocks: blocks.length });
    console.log("built " + d.name.padEnd(24) + " size=" + size.join("x") + " blocks=" + blocks.length);
  });

  dumpJson(manifestPath, manifest);
  console.log("done -> " + ROOT);
}

main();