"""Корпус браслета ГеоШаг — параметрическая модель на build123d.

    .venv/Scripts/python band_case.py [B01]

Слои снизу вверх (снизу — кожа): датчик MAX30102 лицом в окно → аккумулятор LiPo → плата XIAO ESP32C3,
плёночная антенна под крышкой. По торцам — петли с прорезью: через них продевается
плоская чёрная резинка 20 мм, конец загибается за перемычку и пришивается.
Все детали смоделированы здесь по размерам из документации (своя геометрия, без чужих моделей).

Выход (папка out/):
  band_body.stl, band_lid.stl          — для печати, уже повёрнуты как класть на стол
  preview/<деталь>/<материал>.stl      — сборка для 3D-просмотра
  meta.json                            — размеры для страницы просмотра
Перед печатью ИЗМЕРЬТЕ свои детали: модули MAX30102 у разных продавцов отличаются.
"""
import json
import shutil
import sys
from pathlib import Path
import numpy as np
import trimesh
from build123d import (Box, Cylinder, Pos, Rot, Text, Align, Axis, Plane, Spline, export_stl, fillet, chamfer,
                       extrude, sweep, mirror, Rectangle, RectangleRounded, Compound)

HERE = Path(__file__).parent
OUT = HERE / 'out'
shutil.rmtree(OUT / 'preview', ignore_errors=True)
(OUT / 'preview').mkdir(parents=True, exist_ok=True)
LABEL = sys.argv[1] if len(sys.argv) > 1 else 'B01'
C, MAX = Align.CENTER, Align.MAX
BOT = (C, C, Align.MIN)

# ---------------- размеры деталей, мм (поправьте под свои) ----------------
BATT = (30.0, 20.0, 5.0)           # LiPo 502030 300 мА·ч: длина, ширина, толщина
SENSOR_PCB = (18.0, 14.0, 1.2)     # модуль MAX30102 (фиолетовая плата)
SENSOR_FROM_CHIP = (-3.0, -1.5)    # где центр модуля относительно оптического датчика
CHIP = (5.6, 3.3, 1.55)            # MAX30102 (корпус OESIP-14)
SENSOR_PARTS_H = 1.1               # самые высокие детали на модуле, кроме датчика (SOT-23)
XIAO_PCB = (21.0, 17.8, 1.0)       # XIAO ESP32C3
USB = (7.35, 8.94, 3.16)           # разъём USB-C: вдоль платы, поперёк, высота
USB_OVERHANG = 1.3
SWITCH = (8.6, 3.6, 3.6)           # SS12D00: длина, ширина, высота
LEVER = (1.6, 4.0)                 # рычажок: сечение, вылет

# ---------------- корпус ----------------
WALL, FLOOR, LID_T = 1.8, 2.0, 1.4
GAP = 0.3
IN_X, IN_Y = BATT[0] + 2.0, BATT[1] + 2.0          # полость 32 × 22
OUT_X, OUT_Y = IN_X + 2 * WALL, IN_Y + 2 * WALL    # 35.6 × 25.6
CORNER = 4.0
WINDOW = (8.0, 6.0)
BOTTOM_CHAMFER = 1.2
ELASTIC_W, ELASTIC_T = 20.0, 1.4                   # плоская резинка для шитья 20 мм
SLOT_W = 2.4                                       # прорезь под резинку (длина — резинка + 1 мм)
LOOP_BAR, LOOP_H = 2.6, 4.5                        # перемычка, за которую загибается резинка
SLOT_X = OUT_X / 2 + 0.3                           # внутренний край прорези
BAR_X0 = SLOT_X + SLOT_W                           # перемычка от BAR_X0 до LOOP_END
LOOP_END = BAR_X0 + LOOP_BAR

Z_SENSOR = FLOOR
Z_BATT = Z_SENSOR + SENSOR_PCB[2] + GAP
Z_XIAO = Z_BATT + BATT[2] + GAP
XIAO_T = XIAO_PCB[2] + USB[2]
BODY_H = Z_XIAO + XIAO_T + 0.6                     # 0,6 мм — плёночная антенна под крышкой

PARTS = {}                                          # деталь → материал → список тел
def put(part, material, *shapes):
    PARTS.setdefault(part, {}).setdefault(material, []).extend(shapes)

# ---------------- датчик MAX30102 (детали вниз, датчик в окне) ----------------
mx, my = SENSOR_FROM_CHIP
put('sensor', 'pcb_purple', Pos(mx, my, Z_SENSOR) * fillet(Box(*SENSOR_PCB, align=BOT).edges().filter_by(Axis.Z), 0.6))
put('sensor', 'black', Pos(0, 0, Z_SENSOR) * Box(*CHIP, align=(C, C, MAX)))
put('sensor', 'glass', *[Pos(dx, 0, Z_SENSOR - CHIP[2] - 0.01) * Box(1.7, 1.5, 0.1, align=(C, C, MAX)) for dx in (-1.4, 1.4)])
put('sensor', 'black', *[Pos(x, y, Z_SENSOR) * Box(2.9, 1.6, 1.1, align=(C, C, MAX)) for x, y in ((-8.0, -4.5), (-8.0, 2.5))])
put('sensor', 'ceramic', *[Pos(x, y, Z_SENSOR) * Box(1.6, 0.8, 0.8, align=(C, C, MAX)) for x, y in ((-4.6, -5.6), (-4.6, 4.4), (2.6, -5.6), (2.6, 4.2), (-10.6, -1.0))])
hx = mx - SENSOR_PCB[0] / 2 + 1.3                   # гребёнка: VIN SCL SDA INT IRD RD GND
for i in range(7):
    y = my + (i - 3) * 2.54 * 0.72
    put('sensor', 'gold', Pos(hx, y, Z_SENSOR - 0.02) * Cylinder(0.75, SENSOR_PCB[2] + 0.04, align=BOT) - Pos(hx, y, Z_SENSOR) * Cylinder(0.45, 5))

# ---------------- аккумулятор LiPo ----------------
pouch = fillet(Box(BATT[0] - 4, BATT[1], BATT[2]).edges(), 1.2)
put('battery', 'pouch', Pos(-2, 0, Z_BATT + BATT[2] / 2) * pouch)
put('battery', 'kapton', Pos(BATT[0] / 2 - 2, 0, Z_BATT + BATT[2] / 2) * fillet(Box(4.2, BATT[1] - 1, BATT[2] - 0.6).edges().filter_by(Axis.X), 1.0))
put('battery', 'label', Pos(-3, 0, Z_BATT + BATT[2]) * Box(22, 16, 0.06, align=BOT))
for y, mat in ((-2.0, 'wire_red'), (2.0, 'wire_black')):     # провода: из торца вверх к плате и выключателю
    x0 = BATT[0] / 2 + 0.5
    put('battery', mat, Pos(x0, y, Z_BATT + 2.5) * Cylinder(0.45, BATT[2] - 0.4, align=BOT),
        Pos(x0 - 0.7, y, Z_BATT + 2.5) * Rot(0, 90, 0) * Cylinder(0.45, 1.4))

# ---------------- XIAO ESP32C3 ----------------
x0 = -IN_X / 2 + GAP + USB_OVERHANG                 # край платы у USB
xc = x0 + XIAO_PCB[0] / 2
top = Z_XIAO + XIAO_PCB[2]
put('xiao', 'pcb_black', Pos(xc, 0, Z_XIAO) * fillet(Box(*XIAO_PCB, align=BOT).edges().filter_by(Axis.Z), 1.0))
for side in (-1, 1):                                # «зубчатые» контакты по длинным краям
    put('xiao', 'gold', *[Pos(x0 + 2.0 + i * 2.54 * 1.06, side * (XIAO_PCB[1] / 2 - 0.5), Z_XIAO - 0.02) * Box(1.4, 1.1, XIAO_PCB[2] + 0.04, align=BOT) for i in range(7)])
usb = Pos(x0 - USB_OVERHANG + USB[0] / 2, 0, top) * fillet(Box(*USB, align=BOT).edges().filter_by(Axis.X), 1.2)
usb -= Pos(x0 - USB_OVERHANG - 0.1, 0, top + USB[2] / 2) * Box(5.5, USB[1] - 1.4, USB[2] - 1.2, align=(Align.MIN, C, C))
put('xiao', 'silver', usb)
put('xiao', 'black', Pos(x0 - USB_OVERHANG + 1.2, 0, top + USB[2] / 2) * Box(0.4, 6.4, 0.7))          # язычок внутри USB-C
put('xiao', 'silver', Pos(xc + 3.6, 0, top) * fillet(Box(11.4, 12.2, 1.5, align=BOT).edges().group_by(Axis.Z)[-1], 0.4))   # экран ESP32-C3
put('xiao', 'gold', Pos(xc + 9.0, XIAO_PCB[1] / 2 - 2.0, top) * Cylinder(1.0, 1.25, align=BOT))           # разъём антенны U.FL
put('xiao', 'silver', *[Pos(x0 + 7.6, y, top) * Box(3.0, 2.0, 0.6, align=BOT) for y in (-6.2, 6.2)])    # кнопки BOOT, RESET
put('xiao', 'black', *[Pos(x0 + 7.6, y, top + 0.6) * Box(1.2, 0.8, 0.3, align=BOT) for y in (-6.2, 6.2)])
put('xiao', 'led', Pos(x0 + 6.3, 3.2, top) * Box(1.0, 0.5, 0.35, align=BOT))
put('xiao', 'gold', *[Pos(xc + 7.5, y, Z_XIAO - 0.03) * Box(2.0, 1.4, 0.04, align=BOT) for y in (-1.6, 1.6)])  # BAT+ / BAT−

# ---------------- выключатель SS12D00 (в торце +X, рычажком наружу) ----------------
SW_X = IN_X / 2 - SWITCH[2] / 2 - 0.2
SW_Z = Z_XIAO + XIAO_T / 2
put('switch', 'black', Pos(SW_X, 0, SW_Z) * Box(SWITCH[2], SWITCH[0], SWITCH[1] * 0.55, align=(C, C, MAX)),
    Pos(SW_X + SWITCH[2] / 2 + LEVER[1] / 2, 0.8, SW_Z) * fillet(Box(LEVER[1], LEVER[0], LEVER[0]).edges().filter_by(Axis.X), 0.3))
put('switch', 'silver', Pos(SW_X, 0, SW_Z) * Box(SWITCH[2], SWITCH[0], SWITCH[1] * 0.45, align=BOT),
    *[Pos(SW_X - SWITCH[2] / 2 - 1.4, y, SW_Z - 0.6) * Box(2.8, 0.5, 0.5) for y in (-2.5, 0, 2.5)])

# ---------------- плёночная антенна под крышкой ----------------
put('antenna', 'fpc', Pos(1.5, -1.0, BODY_H - 0.25) * Box(24, 7.5, 0.15, align=BOT))
put('antenna', 'gold', Pos(1.5, -1.0, BODY_H - 0.27) * Box(20, 1.0, 0.03, align=BOT))

# ---------------- корпус ----------------
def rounded_block(x, y, h, r):
    return extrude(RectangleRounded(x, y, r), h)

body = rounded_block(OUT_X, OUT_Y, BODY_H, CORNER)
body = chamfer(body.edges().group_by(Axis.Z)[0], BOTTOM_CHAMFER)
loop = Pos(OUT_X / 2 - 2, 0, 0) * Box(LOOP_END - OUT_X / 2 + 2, ELASTIC_W + 5, LOOP_H, align=(Align.MIN, C, Align.MIN))
loop = fillet(loop.edges().filter_by(Axis.Z).group_by(Axis.X)[-1], 2.5)
loop -= Pos(SLOT_X, 0, -1) * Box(SLOT_W, ELASTIC_W + 1, LOOP_H + 2, align=(Align.MIN, C, Align.MIN))
loop = fillet(loop.edges().filter_by(Axis.Y).filter_by_position(Axis.X, BAR_X0 - 0.01, LOOP_END + 0.01), 0.7)   # скруглённая перемычка не режет резинку
body += loop
body += mirror(loop, Plane.YZ)
body -= Pos(0, 0, FLOOR) * rounded_block(IN_X, IN_Y, BODY_H, CORNER - WALL / 2)
body -= Pos(mx, my, FLOOR - SENSOR_PARTS_H - 0.2) * Box(SENSOR_PCB[0] + 2 * GAP, SENSOR_PCB[1] + 2 * GAP, SENSOR_PARTS_H + 0.4, align=BOT)
body -= Box(*WINDOW, 20)
body -= Pos(-OUT_X / 2, 0, top + USB[2] / 2) * extrude(Plane.YZ * RectangleRounded(USB[1] + 1.2, USB[2] + 1.0, 1.2), 6, both=True)
body -= Pos(OUT_X / 2, 0.8, SW_Z) * Box(6, LEVER[0] + 3.4, LEVER[0] + 0.6)

lid = Pos(0, 0, BODY_H) * rounded_block(OUT_X, OUT_Y, LID_T, CORNER)
lid = fillet(lid.edges().group_by(Axis.Z)[-1], 0.8)
for side in (-1, 1):
    lid += Pos(0, side * (IN_Y / 2 - 0.75), BODY_H - 1.2) * Box(IN_X - 10, 1.2, 1.2, align=BOT)
lid -= Pos(0, 0, BODY_H + LID_T - 0.5) * extrude(Text(LABEL, 7, font='Arial'), 1)
lid -= Pos(OUT_X / 2, 0, BODY_H) * Box(3, 6, 0.8)
put('body', 'plastic', body)
put('lid', 'plastic', lid)

# ---------------- резинка 20 мм (только для просмотра) ----------------
# Тело для проверки зазоров строит OCC, а сетку для просмотра — сами, сечениями вдоль пути:
# сплайновая поверхность OCC при экспорте даёт сотни тысяч треугольников.
ELASTIC_MESH = []
def band_mesh(path, n):
    r = 0.6
    hw, ht = ELASTIC_W / 2 - r, ELASTIC_T / 2 - r    # сечение: скруглённый прямоугольник (поперёк, по толщине)
    prof = np.array([(sx * hw + r * np.cos(a0 + a), sy * ht + r * np.sin(a0 + a)) for sx, sy, a0 in
                     ((1, 1, 0), (-1, 1, np.pi / 2), (-1, -1, np.pi), (1, -1, np.pi * 1.5)) for a in np.linspace(0, np.pi / 2, 5)])
    m = len(prof)
    verts = []
    for t in np.linspace(0, 1, n):
        p, d = np.array(tuple(path @ t)), np.array(tuple(path % t))
        nrm = np.cross(d / np.linalg.norm(d), (0, 1, 0))
        verts += [p + u * np.array((0, 1, 0)) + v * nrm for u, v in prof]
    faces = [f for i in range(n - 1) for j in range(m) for f in
             ((i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m), (i * m + j, (i + 1) * m + (j + 1) % m, (i + 1) * m + j))]
    for ring in (0, n - 1):                         # торцы
        verts.append(np.mean(verts[ring * m:(ring + 1) * m], axis=0))
        faces += [(len(verts) - 1, ring * m + j, ring * m + (j + 1) % m) for j in range(m)]
    return trimesh.Trimesh(np.array(verts), np.array(faces), process=False)

def band(*pts, tangents=None, n=200):
    path = Spline(*[(x, 0, z) for x, z in pts], tangents=tangents)
    ELASTIC_MESH.append(band_mesh(path, n))
    return sweep(Plane(origin=path @ 0, x_dir=(0, 1, 0), z_dir=path % 0) * RectangleRounded(ELASTIC_W, ELASTIC_T, 0.6), path), path
xo = LOOP_END + ELASTIC_T / 2 + 0.05                # снаружи перемычки
xs = SLOT_X + SLOT_W / 2                             # в прорези
wrist = [(xo, LOOP_H - 1.2), (xo, -3), (xo + 0.7, -8), (27.5, -16), (25, -27), (13.5, -35), (0, -37.5)]
main, main_path = band(*wrist, *[(-x, z) for x, z in reversed(wrist[:-1])], tangents=[(0, 0, -1), (0, 0, 1)])
put('elastic', 'elastic', main)
def on_main(z, off):                                # точка у правого конца резинки на высоте z, сдвиг off по нормали наружу
    t = min(np.linspace(0, 0.3, 600), key=lambda t: abs((main_path @ t).Z - z))
    p, d = main_path @ t, main_path % t
    nrm = np.cross(np.array(tuple(d)), (0, 1, 0))
    nrm /= np.linalg.norm(nrm)
    return p.X + off * nrm[0], z
hook, _ = band((xo, LOOP_H - 1.3), (xo, LOOP_H), (BAR_X0 + LOOP_BAR / 2, LOOP_H + ELASTIC_T / 2 + 0.25), (xs, LOOP_H), (xs, 1.6), (xs, -0.5), (xs + 0.3, -2.0), (xs + 1.1, -3.3), (xs + 2.2, -4.8),
            on_main(-6.5, -ELASTIC_T - 0.02), on_main(-10.5, -ELASTIC_T - 0.02), tangents=[(0, 0, 1), (0.33, 0, -1)], n=140)
ELASTIC_MESH.append(trimesh.Trimesh(ELASTIC_MESH[-1].vertices * (-1, 1, 1), ELASTIC_MESH[-1].faces[:, ::-1], process=False))
put('elastic', 'elastic', hook, mirror(hook, Plane.YZ))     # конец загнут за перемычку и пришит
stitches = [Pos(on_main(z, 0)[0], y, z) * Box(ELASTIC_T + 0.3, 1.5, 0.35) for z in (-5.5, -8.5) for y in (-8.4 + 2.1 * i for i in range(9))]
put('elastic', 'thread', *stitches, *[mirror(s, Plane.YZ) for s in stitches])

# ---------------- экспорт ----------------
export_stl(body, str(OUT / 'band_body.stl'))
export_stl(Rot(180, 0, 0) * lid, str(OUT / 'band_lid.stl'))
for part, mats in PARTS.items():
    (OUT / 'preview' / part).mkdir(exist_ok=True)
    for mat, shapes in mats.items():
        if mat == 'elastic':
            trimesh.util.concatenate(ELASTIC_MESH).export(OUT / 'preview' / part / f'{mat}.stl')
        else:
            export_stl(Compound(shapes) if len(shapes) > 1 else shapes[0], str(OUT / 'preview' / part / f'{mat}.stl'), tolerance=0.03, angular_tolerance=0.15)

def overlap(a, b):
    r = a & b
    return r.volume if r else 0.0
whole = {p: Compound([s for ss in m.values() for s in ss]) for p, m in PARTS.items()}
bb = (body + lid).bounding_box()
print(f'Корпус {LABEL}: {bb.size.X:.1f} × {bb.size.Y:.1f} × {bb.size.Z:.1f} мм (с петлями), без петель {OUT_X:.1f} × {OUT_Y:.1f}')
print(f'Датчик: низ на {Z_SENSOR - CHIP[2]:.2f} мм над кожей, окно {WINDOW[0]}×{WINDOW[1]}')
for p in ('sensor', 'battery', 'xiao', 'switch', 'antenna', 'elastic'):
    clash = overlap(whole[p], body) + overlap(whole[p], lid)
    print(f'  {p}: пересечение с корпусом и крышкой {clash:.2f} мм³', '— OK' if clash < 0.5 else '— ПЕРЕСЕКАЕТСЯ')
for a, b in (('sensor', 'battery'), ('battery', 'xiao'), ('xiao', 'switch'), ('xiao', 'antenna'), ('battery', 'switch')):
    print(f'  {a} / {b}: {overlap(whole[a], whole[b]):.2f} мм³')

(OUT / 'meta.json').write_text(json.dumps({
    'label': LABEL, 'size': [round(OUT_X, 1), round(OUT_Y, 1), round(BODY_H + LID_T, 1)], 'size_lugs': round(bb.size.X, 1),
    'layers': {'floor': FLOOR, 'battery': round(Z_BATT, 2), 'xiao': round(Z_XIAO, 2), 'top': round(BODY_H, 2), 'lid': round(BODY_H + LID_T, 2)},
    'sensor_gap': round(Z_SENSOR - CHIP[2], 2), 'window': list(WINDOW), 'elastic': ELASTIC_W, 'slot': [ELASTIC_W + 1, SLOT_W], 'battery': list(BATT),
    'volume_cm3': {'body': round(body.volume / 1000, 2), 'lid': round(lid.volume / 1000, 2)}
}, ensure_ascii=False), encoding='utf-8')
