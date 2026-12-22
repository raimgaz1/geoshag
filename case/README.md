# Корпус браслета БиоШаг

Параметрическая модель на [build123d](https://github.com/build123d/build123d) (Python CAD, Apache-2.0). Все детали внутри смоделированы здесь же по размерам из документации: датчик MAX30102, XIAO ESP32C3 с экраном и USB-C, аккумулятор LiPo с проводами, выключатель SS12D00, плёночная антенна. Скрипт проверяет, что детали не задевают корпус и друг друга.

Размер 35,6 × 25,6 × 15 мм. На торцах — петли с прорезью 21 × 2,4 мм: в них продевается плоская чёрная резинка 20 мм, конец загибается за перемычку и пришивается. Без пряжек и застёжек — ребёнок надевает сам. Номер браслета гравируется на крышке.

Страница с фото, 3D-моделью и списком покупок: **https://geoshag.onrender.com/band/**

## Как собрать

```bash
cd case
python -m venv .venv
.venv/Scripts/python -m pip install build123d trimesh
.venv/Scripts/python band_case.py B01     # корпус с номером B01 → out/band_body.stl, out/band_lid.stl
.venv/Scripts/python make_viewer.py       # страница 3D-просмотра → out/viewer.html и geoshag-server/public/band/
node --experimental-websocket shoot.mjs   # фото-рендеры → out/renders/ (потом ещё раз make_viewer.py)
```

## Печать

- `band_body.stl` — дном на стол, без поддержек (низ со скосом 45°).
- `band_lid.stl` — номером к столу.
- PETG или PLA **тёмного цвета** (светлый пластик пропускает свет к датчику), слой 0,2 мм, 3 периметра, заполнение 30%.
- Детали — на двусторонний вспененный скотч. Антенну XIAO приклейте к крышке изнутри.
- Резинка: отрежьте по руке ребёнка + 3 см, концы оплавьте, продевайте в прорези, загибайте за перемычку на 1,5 см и прошивайте двумя строчками.
- Крышка держится на направляющих. Для детей приклейте её каплей клея: аккумулятор не должен быть доступен.

**Перед печатью всех 12 штук:** напечатайте один корпус и проверьте посадку своих деталей. Модули MAX30102 у разных продавцов разные: если ваш другого размера или датчик стоит не там, поправьте размеры в начале `band_case.py`.

## На что ещё опираться (не изобретать велосипед)

| Проект | Лицензия | Зачем |
|---|---|---|
| [SparkFun MAX3010x](https://github.com/sparkfun/SparkFun_MAX3010x_Sensor_Library) | открытая | Драйвер датчика — уже в прошивке |
| [HeartPy](https://github.com/paulvangentcom/heartrate_analysis_python) | MIT | Анализ пульса и ВСР на сервере: чистка артефактов, RMSSD, SDNN |
| [NeuroKit2](https://github.com/neuropsychology/NeuroKit) | MIT | Полный набор метрик ВСР и стресса для научной части |
| [aromring/MAX30102_by_RF](https://github.com/aromring/MAX30102_by_RF) | без лицензии — только как образец | Более точный алгоритм пульса для MAX30102 |
| [YAPP_Box](https://github.com/mrWheel/YAPP_Box), [BOSL2](https://github.com/BelfrySCAD/BOSL2) | MIT, BSD-2 | Если удобнее OpenSCAD: готовые генераторы корпусов |
| [Ambient_Intelligence_PPG](https://github.com/freevoltage/Ambient_Intelligence_PPG) | без лицензии — как идея | Клипса MAX30102 на палец, если на запястье сигнал слабый |
| [BioPebble](https://github.com/YouFarid/BioPebble) | — | Похожий браслет: XIAO + MAX30102 — сверить решения |
