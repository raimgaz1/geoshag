// Проверка датчика MAX30102 на Arduino Uno / Nano, пока не пришли ESP32.
// Подключение: VIN → 5V, GND → GND, SDA → A4, SCL → A5.
// Библиотека: «SparkFun MAX3010x Pulse and Proximity Sensor Library».
// Откройте «Монитор порта» (115200) и положите палец на датчик — появится пульс.

#include <Wire.h>
#include "MAX30105.h"
#include "heartRate.h"

MAX30105 sensor;
const byte AVG = 4;
byte rates[AVG];
byte rateSpot = 0;
long lastBeat = 0;
float bpm = 0;
int bpmAvg = 0;

void setup() {
  Serial.begin(115200);
  if (!sensor.begin(Wire, I2C_SPEED_FAST)) {
    Serial.println("Датчик не найден. Проверьте провода.");
    while (1);
  }
  sensor.setup();
  sensor.setPulseAmplitudeRed(0x0A);
  sensor.setPulseAmplitudeGreen(0);
  Serial.println("Положите палец на датчик");
}

void loop() {
  long ir = sensor.getIR();
  if (checkForBeat(ir)) {
    long delta = millis() - lastBeat;
    lastBeat = millis();
    bpm = 60 / (delta / 1000.0);
    if (bpm > 40 && bpm < 200) {
      rates[rateSpot++] = (byte)bpm;
      rateSpot %= AVG;
      bpmAvg = 0;
      for (byte i = 0; i < AVG; i++) bpmAvg += rates[i];
      bpmAvg /= AVG;
    }
  }
  Serial.print("ИК=");
  Serial.print(ir);
  Serial.print("  пульс=");
  Serial.print(bpm, 0);
  Serial.print("  средний=");
  Serial.print(bpmAvg);
  if (ir < 50000) Serial.print("  (нет пальца)");
  Serial.println();
}
