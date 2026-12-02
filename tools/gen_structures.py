#!/usr/bin/env python3
"""
Generator for "Made in Abyss"-themed worldgen content pack for NeoForge 1.21.1.

Produces:
  data/madeinabyss/structures/<name>.nbt          (structure templates)
  data/madeinabyss/worldgen/structure/<name>.json (jigsaw structure defs)
  data/madeinabyss/worldgen/structure_set/<name>.json
  data/madeinabyss/worldgen/template_pool/<name>.json
  data/madeinabyss/tags/worldgen/biome/has_structure/<name>.json
  data/madeinabyss/tags/worldgen/biome/abyss_biomes.json (placeholder)
  pack.mcmeta

All .nbt are gzip'd NBT with DataVersion 3955 (Minecraft 1.21.1).
"""

import gzip
import json
import os
import random
import struct

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data", "madeinabyss")
DATA_VERSION = 3955  # 1.21.1

# ---------------------------------------------------------------------------
# Minimal NBT writer
# ---------------------------------------------------------------------------

class T:
    __slots__ = ("t", "v")
    def __init__(self, t, v):
        self.t = t
        self.v = v

def _wstr(s: str) -> bytes:
    b = s.encode("utf-8")
    return struct.pack(">H", len(b)) + b

def _header(buf: bytearray, t: int, name: str):
    buf.append(t)
    nb = name.encode("utf-8")
    buf += struct.pack(">H", len(nb))
    buf += nb

def _payload(buf: bytearray, node: T):
    t, v = node.t, node.v
    if t == 1:
        buf.append(v & 0xFF)
    elif t == 2:
        buf += struct.pack(">h", v)
    elif t == 3:
        buf += struct.pack(">i", v)
    elif t == 4:
        buf += struct.pack(">q", v)
    elif t == 5:
        buf += struct.pack(">f", v)
    elif t == 6:
        buf += struct.pack(">d", v)
    elif t == 7:
        buf += struct.pack(">i", len(v)) + bytes(v)
    elif t == 8:
        buf += _wstr(v)
    elif t == 9:
        et, items = v
        buf.append(et)
        buf += struct.pack(">i", len(items))
        for it in items:
            _payload(buf, it)
    elif t == 10:
        for name, child in v:
            _header(buf, child.t, name)
            _payload(buf, child)
        buf.append(0)
    elif t == 11:
        buf += struct.pack(">i", len(v))
        for x in v:
            buf += struct.pack(">i", x)
    elif t == 12:
        buf += struct.pack(">i", len(v))
        for x in v:
            buf += struct.pack(">q", x)
    else:
        raise ValueError("bad tag type %r" % t)

def write_nbt(path: str, root: T):
    buf = bytearray()
    _header(buf, 10, "")
    _payload(buf, root)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with gzip.open(path, "wb") as f:
        f.write(buf)

# ---------------------------------------------------------------------------
# Block palette helpers
# ---------------------------------------------------------------------------

# no-property blocks
STONE = "minecraft:stone_bricks"
MOSSY = "minecraft:mossy_stone_bricks"
CRACKED = "minecraft:cracked_stone_bricks"
CHISELED = "minecraft:chiseled_stone_bricks"
DEEP = "minecraft:deepslate_bricks"
DEEPT = "minecraft:deepslate_tiles"
POLDEEP = "minecraft:polished_deepslate"
COBBDEEP = "minecraft:cobbled_deepslate"
AMETHYST = "minecraft:amethyst_block"
BUD = "minecraft:budding_amethyst"
BONE = "minecraft:bone_block"
OBS = "minecraft:obsidian"
CRYOBS = "minecraft:crying_obsidian"
ICE = "minecraft:packed_ice"
BLUEICE = "minecraft:blue_ice"
SEA = "minecraft:sea_lantern"
GLOW = "minecraft:glowstone"
COPPER = "minecraft:copper_block"
OXCOPPER = "minecraft:oxidized_copper"
WEXCOPPER = "minecraft:weathered_copper"
GLASS = "minecraft:glass"
TINTED = "minecraft:tinted_glass"
GOLD = "minecraft:gold_block"
IRON = "minecraft:iron_block"
MOSSBLOCK = "minecraft:moss_block"
PODZOL = "minecraft:podzol"
COARSE = "minecraft:coarse_dirt"
GRAVEL = "minecraft:gravel"
CLAY = "minecraft:clay"
SAND = "minecraft:sand"
SCULK = "minecraft:sculk"
SCULKVEIN = "minecraft:sculk_vein"  # has DOWN/UP/NORTH/... properties -> avoid
REINFORCED = "minecraft:reinforced_deepslate"
RAWGOLD = "minecraft:raw_gold_block"
RAWIRON = "minecraft:raw_iron_block"
NETHERRACK = "minecraft:netherrack"
SOUL = "minecraft:soul_sand"
AZALEA = "minecraft:azalea"
FLOWAZ = "minecraft:flowering_azalea"
BIGDRIP = "minecraft:big_dripleaf"  # has facing/tilt -> avoid
SMALLDRIP = "minecraft:small_dripleaf"
HANGROOT = "minecraft:hanging_roots"
MOSS_CARPET = "minecraft:moss_carpet"
GLOW_LICHEN = "minecraft:glow_lichen"  # has waterlogged + faces -> avoid
VERDANT = "minecraft:verdant_froglight"  # axis -> avoid
OCHRE = "minecraft:ochre_froglight"      # axis -> avoid

WATER = ("minecraft:water", {"level": "0"})
LAVA = ("minecraft:lava", {"level": "0"})
CHAIN = ("minecraft:chain", {"axis": "y", "waterlogged": "false"})

def stairs(name, facing="north", half="bottom", shape="straight"):
    return (name, {"facing": facing, "half": half, "shape": shape, "waterlogged": "false"})

def slab(name, typ="bottom"):
    return (name, {"type": typ, "waterlogged": "false"})

# ---------------------------------------------------------------------------
# Structure builder
# ---------------------------------------------------------------------------

class Builder:
    def __init__(self, seed=0):
        self.g = {}
        self.rng = random.Random(seed)
        self.palette = []
        self.pindex = {}

    def set(self, x, y, z, name, props=None):
        self.g[(int(x), int(y), int(z))] = (name, props)

    def fill(self, x1, x2, y1, y2, z1, z2, name, props=None):
        for x in range(int(x1), int(x2) + 1):
            for y in range(int(y1), int(y2) + 1):
                for z in range(int(z1), int(z2) + 1):
                    self.set(x, y, z, name, props)

    def fill_rand(self, x1, x2, y1, y2, z1, z2, choices):
        for x in range(int(x1), int(x2) + 1):
            for y in range(int(y1), int(y2) + 1):
                for z in range(int(z1), int(z2) + 1):
                    name, props = self.rng.choice(choices)
                    self.set(x, y, z, name, props)

    def hollow(self, x1, x2, y1, y2, z1, z2, wall, floor=None, ceil=None):
        for x in range(int(x1), int(x2) + 1):
            for z in range(int(z1), int(z2) + 1):
                if floor is not None:
                    self.set(x, y1, z, *floor)
                if ceil is not None:
                    self.set(x, y2, z, *ceil)
        for y in range(int(y1), int(y2) + 1):
            for x in range(int(x1), int(x2) + 1):
                self.set(x, y, z1, *wall)
                self.set(x, y, z2, *wall)
            for z in range(int(z1), int(z2) + 1):
                self.set(x1, y, z, *wall)
                self.set(x2, y, z, *wall)

    def pillar(self, x, z, y1, y2, name, props=None):
        self.fill(x, x, y1, y2, z, z, name, props)

    def rubble(self, x1, x2, z1, z2, y, choices, density=0.15):
        for x in range(int(x1), int(x2) + 1):
            for z in range(int(z1), int(z2) + 1):
                if self.rng.random() < density:
                    name, props = self.rng.choice(choices)
                    self.set(x, y, z, name, props)

    def build(self):
        # bounds
        xs = [p[0] for p in self.g]
        ys = [p[1] for p in self.g]
        zs = [p[2] for p in self.g]
        minx, maxx = min(xs), max(xs)
        miny, maxy = min(ys), max(ys)
        minz, maxz = min(zs), max(zs)
        size = (maxx - minx + 1, maxy - miny + 1, maxz - minz + 1)

        blocks = []
        for (x, y, z), (name, props) in sorted(self.g.items()):
            key = (name, tuple(sorted((props or {}).items())))
            if key not in self.pindex:
                self.pindex[key] = len(self.palette)
                self.palette.append((name, props))
            blocks.append(((x - minx, y - miny, z - minz), self.pindex[key]))
        return size, blocks

def to_nbt(size, blocks, palette):
    pal_nodes = []
    for name, props in palette:
        fields = [("Name", T(8, name))]
        if props:
            pf = [(k, T(8, str(v))) for k, v in props.items()]
            fields.append(("Properties", T(10, pf)))
        pal_nodes.append(T(10, fields))

    block_nodes = []
    for (px, py, pz), idx in blocks:
        block_nodes.append(T(10, [
            ("pos", T(9, (3, [T(3, px), T(3, py), T(3, pz)]))),
            ("state", T(3, idx)),
        ]))

    root = T(10, [
        ("DataVersion", T(3, DATA_VERSION)),
        ("size", T(9, (3, [T(3, size[0]), T(3, size[1]), T(3, size[2])]))),
        ("palette", T(9, (10, pal_nodes))),
        ("blocks", T(9, (10, block_nodes))),
        ("entities", T(9, (0, []))),
    ])
    return root

# ---------------------------------------------------------------------------
# Build functions
# ---------------------------------------------------------------------------

def b_whistle_shrine(b: Builder):
    # 15x?x15 surface shrine
    b.fill(0, 14, 0, 0, 0, 14, STONE)
    # floor pattern
    for x in range(0, 15):
        for z in range(0, 15):
            edge = x in (0, 14) or z in (0, 14)
            if edge:
                b.set(x, 1, z, CHISELED)
            else:
                b.set(x, 1, z, b.rng.choice([MOSSY, CRACKED, STONE]))
    # corner pillars
    for (px, pz) in [(2, 2), (12, 2), (2, 12), (12, 12)]:
        b.pillar(px, pz, 1, 6, STONE)
        b.set(px, 7, pz, SEA)
        b.set(px, 1, pz, CHISELED)
    # central altar
    b.fill(6, 8, 1, 2, 6, 8, GOLD)
    b.set(7, 3, 7, BUD)
    b.set(7, 4, 7, AMETHYST)
    for dx, dz in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
        b.set(7 + dx, 2, 7 + dz, SEA)
    # entrance arch (south side, z=0)
    b.fill(6, 8, 1, 4, 0, 0, STONE)
    b.set(7, 2, 0, CHISELED)
    b.set(7, 3, 0, CHISELED)
    b.set(7, 1, 0, GOLD)
    # rubble
    b.rubble(1, 13, 1, 13, 1, [(CRACKED, None), (MOSSY, None), (COBBDEEP, None)], 0.08)


def b_relic_cache(b: Builder):
    # 9x7x9 underground vault
    b.hollow(0, 8, 0, 5, 0, 8, (DEEP, None), floor=(DEEPT, None), ceil=(DEEP, None))
    # corner pillars
    for (px, pz) in [(1, 1), (7, 1), (1, 7), (7, 7)]:
        b.pillar(px, pz, 1, 4, POLDEEP)
        b.set(px, 5, pz, SEA)
    # water pool
    b.fill(3, 5, 0, 0, 3, 5, WATER)
    b.set(4, 0, 4, CLAY)
    # relic hoard
    b.fill(2, 2, 1, 1, 2, 2, GOLD)
    b.set(2, 2, 2, RAWGOLD)
    b.set(6, 1, 6, BUD)
    b.set(6, 2, 6, AMETHYST)
    # hanging chains + light
    b.set(4, 4, 1, CHAIN)
    b.set(4, 3, 1, CHAIN)
    b.set(4, 2, 1, SEA)
    # rubble
    b.rubble(1, 7, 1, 7, 1, [(COBBDEEP, None), (POLDEEP, None), (CRACKED, None)], 0.1)
    # entrance
    b.fill(4, 4, 1, 3, 0, 0, POLDEEP)


def b_abandoned_camp(b: Builder):
    # 17x?x17 surface camp
    b.fill(0, 16, 0, 0, 0, 16, MOSSBLOCK)
    for x in range(0, 17):
        for z in range(0, 17):
            if b.rng.random() < 0.25:
                b.set(x, 1, z, b.rng.choice([COARSE, PODZOL, MOSSBLOCK]))
    # central fire pit
    b.fill(7, 9, 0, 0, 7, 9, STONE)
    b.fill(8, 8, 1, 1, 8, 8, LAVA)
    b.set(7, 1, 7, GLOW)
    b.set(9, 1, 9, GLOW)
    # tents (red/white wool)
    for (tx, tz, col) in [(2, 2, "minecraft:red_wool"), (12, 3, "minecraft:white_wool"), (3, 12, "minecraft:white_wool")]:
        b.fill(tx, tx + 2, 1, 2, tz, tz + 2, col)
        b.set(tx + 1, 3, tz + 1, col)
        b.set(tx, 1, tz + 2, STONE)
    # crates / supplies
    b.fill(12, 13, 1, 1, 12, 13, COPPER)
    b.set(13, 2, 12, OXCOPPER)
    b.set(2, 1, 8, IRON)
    # broken fence via chains
    for i in range(0, 6):
        b.set(1 + i, 1, 15, CHAIN)
    # campfire smoke blocks (soul sand)
    b.set(8, 2, 8, SOUL)
    b.rubble(1, 15, 1, 15, 1, [(COBBDEEP, None), (CRACKED, None), (GRAVEL, None)], 0.12)


def b_bone_spire(b: Builder):
    # 11x30x11 tall landmark
    b.fill(0, 10, 0, 2, 0, 10, BONE)
    b.fill(1, 9, 3, 3, 1, 9, STONE)
    # tapering tower
    for y in range(4, 27):
        r = max(1, 5 - (y - 4) // 5)
        cx = cz = 5
        for x in range(cx - r, cx + r + 1):
            for z in range(cz - r, cz + r + 1):
                if abs(x - cx) == r or abs(z - cz) == r:
                    b.set(x, y, z, BONE if (y % 3 == 0) else STONE)
        # windows
        if y % 4 == 2:
            b.set(cx, y, cz - r, GLASS)
            b.set(cx + r, y, cz, GLASS)
        # light bands
        if y % 6 == 0:
            b.set(cx - r, y, cz, SEA)
            b.set(cx + r, y, cz, SEA)
    # ribs (arches)
    for y in (8, 14, 20):
        for i in range(-4, 5):
            b.set(5 + i, y, 0, BONE)
            b.set(5 + i, y, 10, BONE)
    # crown
    b.fill(3, 7, 27, 27, 3, 7, CHISELED)
    b.fill(4, 6, 28, 28, 4, 6, AMETHYST)
    b.set(5, 29, 5, SEA)
    b.set(4, 29, 5, GLOW)
    b.set(6, 29, 5, GLOW)
    b.rubble(1, 9, 1, 9, 3, [(BONE, None), (COBBDEEP, None)], 0.1)


def b_crystal_grotto(b: Builder):
    # 21x14x21 underground geode cavern
    b.hollow(0, 20, 0, 12, 0, 20, (DEEP, None), floor=(COBBDEEP, None), ceil=(DEEP, None))
    # carve irregular inner cavern (air) then fill with crystals
    cx = cy = cz = 10
    for x in range(2, 19):
        for y in range(2, 11):
            for z in range(2, 19):
                d = ((x - cx) ** 2 + (y - 6) ** 2 * 1.4 + (z - cz) ** 2) ** 0.5
                if d < 7.5 + b.rng.uniform(-1.2, 1.2):
                    b.set(x, y, z, "minecraft:air")
    # crystal clusters
    for _ in range(26):
        x = b.rng.randint(3, 17)
        z = b.rng.randint(3, 17)
        y = b.rng.randint(1, 9)
        if b.g.get((x, y, z), (None,))[0] == "minecraft:air":
            b.set(x, y, z, AMETHYST)
            if b.rng.random() < 0.4:
                b.set(x, y + 1, z, BUD)
            if b.rng.random() < 0.3:
                b.set(x, y, z, BUD)
    # central giant cluster
    b.fill(9, 11, 1, 4, 9, 11, BUD)
    b.set(10, 5, 10, AMETHYST)
    b.set(10, 6, 10, AMETHYST)
    # water pools + ice
    for (wx, wz) in [(4, 4), (15, 15), (5, 16)]:
        b.fill(wx, wx + 2, 0, 0, wz, wz + 2, WATER)
        b.set(wx, 0, wz, ICE)
    # glowing veins
    for _ in range(10):
        x = b.rng.randint(2, 18)
        z = b.rng.randint(2, 18)
        y = b.rng.randint(1, 3)
        b.set(x, y, z, GLOW if b.rng.random() < 0.5 else SEA)
    # entrance
    b.fill(10, 10, 1, 3, 0, 0, POLDEEP)


def b_watcher_outpost(b: Builder):
    # 13x20x13 surface watchtower
    b.fill(0, 12, 0, 0, 0, 12, STONE)
    b.hollow(1, 11, 1, 14, 1, 11, (STONE, None))
    # floors
    for fy in (5, 10):
        b.fill(1, 11, fy, fy, 1, 11, MOSSY)
    # arrow-slit windows
    for y in (3, 7, 12):
        b.set(6, y, 1, GLASS)
        b.set(6, y, 11, GLASS)
        b.set(1, y, 6, GLASS)
        b.set(11, y, 6, GLASS)
    # interior stairs (stone brick stairs)
    for i in range(0, 5):
        b.set(2 + i, 1 + i, 9, *stairs("minecraft:stone_brick_stairs", facing="south"))
    for i in range(0, 5):
        b.set(2 + i, 6 + i, 9, *stairs("minecraft:stone_brick_stairs", facing="south"))
    # battlements
    for x in range(1, 12):
        b.set(x, 15, 1, CHISELED)
        b.set(x, 15, 11, CHISELED)
    for z in range(1, 12):
        b.set(1, 15, z, CHISELED)
        b.set(11, 15, z, CHISELED)
    # beacon brazier
    b.set(6, 15, 6, SEA)
    b.set(6, 16, 6, GLOW)
    # banners
    b.fill(1, 1, 11, 13, 5, 6, "minecraft:blue_wool")
    b.fill(11, 11, 11, 13, 5, 6, "minecraft:blue_wool")
    # entrance arch
    b.fill(5, 7, 1, 3, 1, 1, POLDEEP)
    b.rubble(1, 11, 1, 11, 1, [(CRACKED, None), (MOSSY, None)], 0.08)


def b_first_layer_ruins(b: Builder):
    # 25x16x25 underground ruin complex (3x3 rooms + corridors)
    b.hollow(0, 24, 0, 13, 0, 24, (STONE, None), floor=(CRACKED, None), ceil=(STONE, None))
    # grid of rooms 3x3
    rooms = [(2, 2), (2, 11), (2, 20), (11, 2), (11, 11), (11, 20), (20, 2), (20, 11), (20, 20)]
    for (rx, rz) in rooms:
        # room 6x6 interior marker: pillars at corners
        for dx, dz in [(0, 0), (5, 0), (0, 5), (5, 5)]:
            b.pillar(rx + dx, rz + dz, 1, 4, MOSSY)
            b.set(rx + dx, 5, rz + dz, SEA)
        # rubble
        b.rubble(rx, rx + 5, rz, rz + 5, 1, [(CRACKED, None), (MOSSY, None), (COBBDEEP, None)], 0.12)
    # corridors between rooms (carve openings)
    for i in range(0, 3):
        # horizontal corridor along x between room col i and i+1
        pass
    # central chamber (11,11) special: water + amethyst
    b.fill(12, 15, 0, 0, 12, 15, WATER)
    b.set(13, 1, 13, BUD)
    b.set(13, 2, 13, AMETHYST)
    b.set(14, 1, 14, GOLD)
    # spawner-like detail
    b.set(3, 1, 3, "minecraft:spawner")
    b.set(21, 1, 21, "minecraft:spawner")
    # glowing veins
    for _ in range(14):
        x = b.rng.randint(1, 23)
        z = b.rng.randint(1, 23)
        b.set(x, 1, z, GLOW if b.rng.random() < 0.5 else SEA)
    # entrances
    b.fill(12, 12, 1, 3, 0, 0, POLDEEP)


def b_inverted_forest_shrine(b: Builder):
    # 31x20x31 underground inverted forest
    b.hollow(0, 30, 0, 17, 0, 30, (DEEP, None), floor=(MOSSBLOCK, None), ceil=(DEEP, None))
    # giant inverted trees hanging from ceiling
    for (tx, tz) in [(6, 6), (15, 8), (24, 6), (8, 22), (18, 24), (25, 22)]:
        for y in range(10, 17):
            b.set(tx, y, tz, BONE)
        # roots
        for dx, dz in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            b.set(tx + dx, 9, tz + dz, HANGROOT)
            b.set(tx + dx, 8, tz + dz, AZALEA if b.rng.random() < 0.5 else FLOWAZ)
        b.set(tx, 17, tz, MOSSBLOCK)
    # central shrine
    b.fill(13, 17, 1, 1, 13, 17, STONE)
    b.fill(14, 16, 2, 2, 14, 16, CHISELED)
    b.set(15, 3, 15, BUD)
    b.set(15, 4, 15, AMETHYST)
    for dx, dz in [(-2, 0), (2, 0), (0, -2), (0, 2)]:
        b.set(15 + dx, 2, 15 + dz, SEA)
    # water pool ring
    for x in range(11, 20):
        for z in range(11, 20):
            if 11 <= x <= 19 and 11 <= z <= 19 and (x in (11, 19) or z in (11, 19)):
                if (x + z) % 2 == 0:
                    b.set(x, 0, z, WATER)
    # ground foliage
    for _ in range(40):
        x = b.rng.randint(1, 29)
        z = b.rng.randint(1, 29)
        b.set(x, 1, z, b.rng.choice([MOSSBLOCK, MOSS_CARPET, AZALEA, FLOWAZ]))
    # glowing spores
    for _ in range(12):
        b.set(b.rng.randint(2, 28), b.rng.randint(2, 6), b.rng.randint(2, 28), GLOW)
    b.fill(15, 15, 1, 3, 0, 0, POLDEEP)


def b_golden_city_gate(b: Builder):
    # 27x22x20 gate to the golden city
    # base plaza
    b.fill(0, 26, 0, 0, 0, 19, STONE)
    for x in range(0, 27):
        for z in range(0, 20):
            if (x + z) % 2 == 0:
                b.set(x, 1, z, CHISELED)
            else:
                b.set(x, 1, z, GOLD if b.rng.random() < 0.15 else STONE)
    # two towers
    for tx in (3, 21):
        b.hollow(tx, tx + 4, 1, 14, 3, 7, (COPPER, None))
        b.fill(tx, tx + 4, 15, 15, 3, 7, OXCOPPER)
        for y in range(2, 14, 3):
            b.set(tx + 2, y, 3, SEA)
        # battlements
        for dx in range(0, 5):
            b.set(tx + dx, 16, 3, WEXCOPPER)
            b.set(tx + dx, 16, 7, WEXCOPPER)
    # grand arch between towers
    b.fill(8, 20, 1, 10, 4, 4, GOLD)
    b.fill(9, 19, 1, 9, 4, 4, "minecraft:air")
    b.fill(8, 20, 10, 12, 4, 4, COPPER)
    # stairs up to gate
    for i in range(0, 4):
        b.fill(11 - i, 16 + i, 1, 1, 2 + i, 2 + i, *stairs("minecraft:stone_brick_stairs", facing="north"))
    # amethyst & lantern decor
    b.set(13, 2, 1, BUD)
    b.set(14, 2, 1, AMETHYST)
    for x in (8, 20):
        b.set(x, 11, 4, SEA)
    # gold veins
    for _ in range(10):
        b.set(b.rng.randint(1, 25), 1, b.rng.randint(1, 18), GOLD)
    b.rubble(1, 25, 1, 18, 1, [(CRACKED, None), (MOSSY, None)], 0.06)


def b_sixth_layer_labyrinth(b: Builder):
    # 35x18x35 underground maze
    W = 35
    D = 35
    b.hollow(0, W - 1, 0, 14, 0, D - 1, (DEEP, None), floor=(COBBDEEP, None), ceil=(DEEP, None))
    # maze grid on odd cells
    cells = []
    for x in range(1, W - 1, 2):
        for z in range(1, D - 1, 2):
            cells.append((x, z))
    visited = set()
    stack = [(1, 1)]
    visited.add((1, 1))
    # carve passages (set air) on odd grid; walls remain DEEP
    b.fill(1, W - 2, 1, 12, 1, D - 2, DEEP)  # solid then carve
    b.fill(1, W - 2, 0, 0, 1, D - 2, COBBDEEP)
    b.fill(1, W - 2, 13, 13, 1, D - 2, DEEP)
    def carve(x, z):
        b.set(x, 1, z, "minecraft:air")
        b.set(x, 2, z, "minecraft:air")
        # clear up to ceiling
        for y in range(1, 13):
            b.set(x, y, z, "minecraft:air")
    carve(1, 1)
    while stack:
        cx, cz = stack[-1]
        nbrs = []
        for dx, dz in ((2, 0), (-2, 0), (0, 2), (0, -2)):
            nx, nz = cx + dx, cz + dz
            if 1 <= nx < W - 1 and 1 <= nz < D - 1 and (nx, nz) not in visited:
                nbrs.append((nx, nz, dx, dz))
        if not nbrs:
            stack.pop()
            continue
        nx, nz, dx, dz = b.rng.choice(nbrs)
        # carve wall between
        carve(cx + dx // 2, cz + dz // 2)
        carve(nx, nz)
        visited.add((nx, nz))
        stack.append((nx, nz))
    # central chamber
    b.fill(15, 19, 1, 6, 15, 19, "minecraft:air")
    b.fill(15, 19, 0, 0, 15, 19, POLDEEP)
    b.set(17, 1, 17, BUD)
    b.set(17, 2, 17, AMETHYST)
    b.set(17, 3, 17, AMETHYST)
    for dx, dz in [(-2, 0), (2, 0), (0, -2), (0, 2)]:
        b.set(17 + dx, 1, 17 + dz, SEA)
    # lanterns scattered in maze
    for (x, z) in cells:
        if b.rng.random() < 0.06:
            b.set(x, 1, z, GLOW)
            b.set(x, 2, z, "minecraft:air")
    # rubble
    for (x, z) in cells:
        if b.rng.random() < 0.1:
            b.set(x, 1, z, b.rng.choice([COBBDEEP, CRACKED, GRAVEL]))
    b.fill(17, 17, 1, 3, 0, 0, POLDEEP)

# ---------------------------------------------------------------------------
# Registry
# ---------------------------------------------------------------------------

STRUCTURES = [
    # name, builder, kind, spacing, separation, salt, terrain_adaptation, step
    ("whistle_shrine",        b_whistle_shrine,        "surface",    20, 8,  101, "beard_thin", "surface_structures"),
    ("relic_cache",           b_relic_cache,           "underground", 16, 6,  202, "beard_box",  "underground_structures"),
    ("abandoned_camp",        b_abandoned_camp,        "surface",    24, 10, 303, "beard_thin", "surface_structures"),
    ("bone_spire",            b_bone_spire,            "surface",    28, 12, 404, "beard_thin", "surface_structures"),
    ("crystal_grotto",        b_crystal_grotto,        "underground", 24, 10, 505, "beard_box",  "underground_structures"),
    ("watcher_outpost",       b_watcher_outpost,       "surface",    24, 10, 606, "beard_thin", "surface_structures"),
    ("first_layer_ruins",     b_first_layer_ruins,     "underground", 32, 14, 707, "beard_box",  "underground_structures"),
    ("inverted_forest_shrine",b_inverted_forest_shrine,"underground", 36, 16, 808, "beard_box",  "underground_structures"),
    ("golden_city_gate",      b_golden_city_gate,      "surface",    32, 14, 909, "beard_thin", "surface_structures"),
    ("sixth_layer_labyrinth", b_sixth_layer_labyrinth, "underground", 40, 18, 111, "beard_box",  "underground_structures"),
]

MISC = ["minecraft:stone_bricks", "minecraft:mossy_stone_bricks",
        "minecraft:cracked_stone_bricks", "minecraft:cobbled_deepslate"]

def dump_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, indent=2, ensure_ascii=False)
        f.write("\n")

def main():
    manifest = []
    for idx, (name, fn, kind, spacing, sep, salt, adapt, step) in enumerate(STRUCTURES):
        b = Builder(seed=1000 + idx)
        fn(b)
        size, blocks = b.build()
        root = to_nbt(size, blocks, b.palette)
        write_nbt(os.path.join(DATA, "structures", name + ".nbt"), root)

        # structure
        if kind == "surface":
            start_height = {"type": "minecraft:uniform",
                            "min_inclusive": {"absolute": -4},
                            "max_inclusive": {"absolute": 4}}
            project = "WORLD_SURFACE_WG"
        else:
            start_height = {"type": "minecraft:uniform",
                            "min_inclusive": {"absolute": -24},
                            "max_inclusive": {"absolute": -8}}
            project = "OCEAN_FLOOR_WG"
        structure = {
            "type": "minecraft:jigsaw",
            "start_pool": "madeinabyss:%s/start" % name,
            "size": 1,
            "max_distance_from_center": 24,
            "use_expansion_hack": False,
            "start_height": start_height,
            "project_start_to_heightmap": project,
            "biomes": "#madeinabyss:has_structure/%s" % name,
            "step": step,
            "terrain_adaptation": adapt,
        }
        dump_json(os.path.join(DATA, "worldgen", "structure", name + ".json"), structure)

        # structure_set
        sset = {
            "structures": [{"structure": "madeinabyss:%s" % name, "weight": 1}],
            "placement": {
                "type": "minecraft:random_spread",
                "salt": salt,
                "spacing": spacing,
                "separation": sep,
                "spread_type": "linear",
            },
        }
        dump_json(os.path.join(DATA, "worldgen", "structure_set", name + ".json"), sset)

        # template_pool
        pool = {
            "fallback": "minecraft:empty",
            "elements": [{
                "weight": 1,
                "element": {
                    "element_type": "minecraft:single_pool_element",
                    "location": "madeinabyss:%s" % name,
                    "projection": "rigid",
                    "processors": "minecraft:empty",
                },
            }],
        }
        dump_json(os.path.join(DATA, "worldgen", "template_pool", name + ".json"), pool)

        # biome tag
        tag = {"values": ["#minecraft:is_overworld", "#madeinabyss:abyss_biomes"]}
        dump_json(os.path.join(DATA, "tags", "worldgen", "biome", "has_structure", name + ".json"), tag)

        manifest.append({"name": name, "kind": kind, "size": list(size), "blocks": len(blocks)})
        print("built %-24s size=%s blocks=%d" % (name, size, len(blocks)))

    # placeholder biome tag the user fills with their abyss biomes
    dump_json(os.path.join(DATA, "tags", "worldgen", "biome", "abyss_biomes.json"), {"values": []})

    # pack.mcmeta
    dump_json(os.path.join(ROOT, "pack.mcmeta"), {
        "pack": {"pack_format": 48,
                 "description": "Made in Abyss themed structures (NeoForge 1.21.1)"}
    })

    dump_json(os.path.join(ROOT, "manifest.json"), manifest)
    print("done ->", ROOT)

if __name__ == "__main__":
    main()