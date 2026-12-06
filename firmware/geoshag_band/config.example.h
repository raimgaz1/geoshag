// Скопируйте этот файл в config.h (рядом) и впишите свои значения.
// config.h не нужно никому отправлять: в нём пароль Wi-Fi и ключ браслетов.

#pragma once

// Номер браслета: у каждого свой (B01, B02, ...). Его видно в панели учителя.
#define DEVICE_ID "B01"

// Ключ браслетов: то же значение, что DEVICE_KEY на сервере.
#define DEVICE_KEY "dev-device-key"

// Адрес сервера. Для проверки дома можно указать компьютер в той же сети:
// "http://192.168.1.10:3000/api/hr"
#define SERVER_URL "https://geoshag.onrender.com/api/hr"

// Сети Wi-Fi (только 2,4 ГГц). Браслет подключится к той, что доступна.
static const char* WIFI_NETWORKS[][2] = {
  { "Школа_WiFi", "пароль" },
  { "Телефон_учителя", "пароль" },
};

// Пины датчика. XIAO ESP32C3: SDA 6, SCL 7. ESP32-C3 SuperMini: SDA 8, SCL 9.
#define SDA_PIN 6
#define SCL_PIN 7

// Яркость ИК-светодиода датчика (0x00–0xFF). На запястье нужно ярче, на пальце — слабее.
#define LED_BRIGHTNESS 0x3F

// Ниже этого ИК-сигнала считаем, что датчик не касается кожи.
#define CONTACT_IR 50000
