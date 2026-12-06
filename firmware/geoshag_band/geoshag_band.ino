// Браслет ГеоШаг: ESP32-C3 + MAX30102.
// Находит удары сердца, запоминает интервалы между ними и раз в 2 секунды отправляет их на сервер по Wi-Fi.
// Время каждого удара — по часам браслета (millis); сервер сам переводит его на свои часы,
// поэтому ни NTP, ни настройка времени не нужны.
//
// Библиотека: «SparkFun MAX3010x Pulse and Proximity Sensor Library» (Менеджер библиотек Arduino IDE).
// Плата: «XIAO_ESP32C3» (пакет esp32 от Espressif) или «ESP32C3 Dev Module» для SuperMini.

#include <Wire.h>
#include <WiFi.h>
#include <WiFiMulti.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include "MAX30105.h"
#include "heartRate.h"
#include "config.h"

struct Beat { uint32_t t; uint16_t ibi; };

MAX30105 sensor;
WiFiMulti wifi;
QueueHandle_t beatQueue;
volatile bool contact = false;

// ---------- sensor task: reads the sensor all the time, never waits for the network ----------
void sensorTask(void*) {
  uint32_t lastBeat = 0;
  for (;;) {
    sensor.check();
    while (sensor.available()) {
      long ir = sensor.getFIFOIR();
      sensor.nextSample();
      contact = ir > CONTACT_IR;
      if (!contact) { lastBeat = 0; continue; }
      if (checkForBeat(ir)) {
        uint32_t now = millis();
        if (lastBeat) {
          uint32_t ibi = now - lastBeat;
          if (ibi >= 300 && ibi <= 2000) {
            Beat b = { now, (uint16_t)ibi };
            xQueueSend(beatQueue, &b, 0);  // if the queue is full, the beat is dropped
          }
        }
        lastBeat = now;
      }
    }
    vTaskDelay(pdMS_TO_TICKS(5));
  }
}

// ---------- network: every 2 s send what has been collected ----------
Beat pending[400];
size_t pendingCount = 0;

bool sendBeats() {
  String body;
  body.reserve(64 + pendingCount * 28);
  body += "{\"device\":\"" DEVICE_ID "\",\"now\":";
  body += millis();
  body += ",\"contact\":";
  body += contact ? "true" : "false";
  body += ",\"beats\":[";
  for (size_t i = 0; i < pendingCount; i++) {
    if (i) body += ',';
    body += "{\"t\":"; body += pending[i].t;
    body += ",\"ibi\":"; body += pending[i].ibi; body += '}';
  }
  body += "]}";

  HTTPClient http;
  WiFiClientSecure secure;
  WiFiClient plain;
  bool https = String(SERVER_URL).startsWith("https");
  if (https) {
    secure.setInsecure();  // prototype: certificate is not checked
    http.begin(secure, SERVER_URL);
  } else {
    http.begin(plain, SERVER_URL);
  }
  http.setTimeout(4000);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-key", DEVICE_KEY);
  int code = http.POST(body);
  http.end();
  Serial.printf("[%s] отправлено ударов: %u, ответ сервера: %d, контакт: %s\n",
                DEVICE_ID, (unsigned)pendingCount, code, contact ? "да" : "нет");
  return code >= 200 && code < 300;
}

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println("Браслет " DEVICE_ID);

  Wire.begin(SDA_PIN, SCL_PIN);
  if (!sensor.begin(Wire, I2C_SPEED_FAST)) {
    Serial.println("Датчик MAX30102 не найден. Проверьте провода SDA/SCL и питание.");
    for (;;) delay(1000);
  }
  // brightness, sampleAverage, ledMode (2 = red + IR), sampleRate, pulseWidth, adcRange
  sensor.setup(LED_BRIGHTNESS, 4, 2, 400, 411, 4096);
  sensor.setPulseAmplitudeRed(0x0A);
  sensor.setPulseAmplitudeGreen(0);

  beatQueue = xQueueCreate(128, sizeof(Beat));
  xTaskCreate(sensorTask, "sensor", 4096, nullptr, 3, nullptr);

  for (auto& net : WIFI_NETWORKS) wifi.addAP(net[0], net[1]);
  WiFi.mode(WIFI_STA);
}

void loop() {
  static uint32_t lastSend = 0;
  Beat b;
  while (xQueueReceive(beatQueue, &b, 0) == pdTRUE) {
    if (pendingCount < sizeof(pending) / sizeof(pending[0])) pending[pendingCount++] = b;
  }
  if (millis() - lastSend >= 2000) {
    lastSend = millis();
    if (wifi.run(3000) == WL_CONNECTED) {
      if (sendBeats()) pendingCount = 0;  // on failure keep the beats and try again in 2 s
    } else {
      Serial.println("Нет Wi-Fi — удары копятся в памяти");
    }
  }
  delay(20);
}
