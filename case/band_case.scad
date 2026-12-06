// Корпус браслета ГеоШаг: XIAO ESP32C3 + MAX30102 + LiPo ~30×20×5 мм.
// Печать: PETG или PLA ТЁМНОГО цвета (светлый пластик пропускает свет и мешает датчику).
// Слой 0,2 мм, без поддержек: корпус дном вниз, крышка плоской стороной вниз.
// Перед печатью измерьте свои детали штангенциркулем и поправьте размеры ниже.

wall      = 1.6;
inL       = 34;    // внутренняя длина
inW       = 24;    // внутренняя ширина
inH       = 13;    // внутренняя высота: датчик 2.5 + аккумулятор 5.5 + плата 3.5 + провода
corner    = 3;
win       = 11;    // окно датчика в дне (датчик смотрит на кожу)
usbW      = 10;    // разъём USB-C платы — в торце +X, у верхнего края
usbH      = 4.5;
swW       = 9;     // окно выключателя SS12D00 — на боковой стенке
swH       = 4;
strapW    = 22;    // под ремешок 20 мм
strapT    = 3.2;
lug       = 6;     // насколько ушки выступают за корпус
lugH      = 4.5;
gap       = 0.25;  // зазор крышки

L = inL + 2 * wall;
W = inW + 2 * wall;
$fn = 40;

module rbox(l, w, h, r) {
  hull() for (x = [r, l - r], y = [r, w - r]) translate([x, y, 0]) cylinder(r = r, h = h);
}

module body() {
  difference() {
    union() {
      rbox(L, W, inH + wall, corner);
      // ушки для ремешка с прорезью
      for (side = [0, 1]) translate([side ? L - 1 : -lug + 1, 0, 0]) difference() {
        hull() {
          translate([0, 2, 0]) cube([lug, W - 4, lugH]);
        }
        translate([(lug - strapT) / 2 + (side ? 0.5 : -0.5), (W - strapW) / 2, -1]) cube([strapT, strapW, lugH + 2]);
      }
    }
    // полость
    translate([wall, wall, wall]) rbox(inL, inW, inH + 1, max(corner - wall, 0.5));
    // окно датчика в дне
    translate([L / 2 - win / 2, W / 2 - win / 2, -1]) cube([win, win, wall + 2]);
    // USB-C в торце +X
    translate([L - wall - 1, W / 2 - usbW / 2, wall + inH - usbH - 0.5]) cube([wall + 2, usbW, usbH + 1]);
    // выключатель на боковой стенке -Y
    translate([wall + 6, -1, wall + inH - swH - 4]) cube([swW, wall + 2, swH]);
  }
}

module lid() {
  rbox(L, W, 1.6, corner);
  translate([wall + gap, wall + gap, 1.6]) difference() {
    rbox(inL - 2 * gap, inW - 2 * gap, 2, max(corner - wall, 0.5));
    translate([1.2, 1.2, -1]) rbox(inL - 2 * gap - 2.4, inW - 2 * gap - 2.4, 4, 0.5);
  }
}

body();
translate([0, W + 10, 0]) lid();
