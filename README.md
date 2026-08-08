# Oto İlan Asistanı - i18n Kurulum Rehberi

**6 Dil Desteği Kurulumu**

---

## Desteklenen Diller

✅ **Türkçe (tr)** - Default  
✅ **İngilizce (en)**  
✅ **Almanca (de)**  
✅ **Fransızca (fr)**  
✅ **İspanyolca (es)**  
✅ **Arapça (ar)**  
✅ **Farsça (fa)**  

---

## Kurulum Adımları

### 1️⃣ Klasör Yapısını Oluştur

Extension root'ında şu klasör yapısını oluştur:

```
extension/
├── manifest.json           (GÜNCELLENMİŞ)
├── popup.html             (GÜNCELLENMİŞ)
├── popup.js               (GÜNCELLENMİŞ)
├── icon16.png
├── icon48.png
├── icon128.png
└── _locales/
    ├── tr/
    │   └── messages.json
    ├── en/
    │   └── messages.json
    ├── de/
    │   └── messages.json
    ├── fr/
    │   └── messages.json
    ├── es/
    │   └── messages.json
    ├── ar/
    │   └── messages.json
    └── fa/
        └── messages.json
```

### 2️⃣ Dosyaları Güncelle

1. **manifest.json** → `manifest_updated.json` ile değiştir
2. **popup.html** → `popup_updated.html` ile değiştir
3. **popup.js** → `popup_updated.js` ile değiştir

### 3️⃣ messages.json Dosyalarını Yerleştir

Her dil klasöründe ilgili `messages.json` kopyala:

```bash
_locales/tr/messages.json     ← tr_messages.json
_locales/en/messages.json     ← en_messages.json
_locales/de/messages.json     ← de_messages.json
_locales/fr/messages.json     ← fr_messages.json
_locales/es/messages.json     ← es_messages.json
_locales/ar/messages.json     ← ar_messages.json
_locales/fa/messages.json     ← fa_messages.json
```

### 4️⃣ Chrome'da Test Et

1. **Chrome ayarlarında dili değiştir:**
   - `chrome://settings/languages` → Chrome dilini değiştir
   - Extension otomatik o dilde yüklenecek

2. **Extension'ı yeniden yükle:**
   - `chrome://extensions/`
   - "Geliştirici modu" → Aç
   - "Paketsiz uzantı yükle" → Extension klasörünü seç

3. **Her dile geçerek test et:**
   - Düğmeler, mesajlar vb. dilin kodu ile görünmeli
   - Buttons, error messages vs. her dilde çalışmalı

---

## Dosya Detayları

### manifest.json

```json
{
  ...
  "name": "__MSG_appName__",
  "description": "__MSG_appDescription__",
  "default_locale": "tr",
  ...
}
```

**Değişiklik:** `"default_locale": "tr"` eklendi.

---

### popup.html

Tüm hardcoded metinler `__MSG_keyName__` formatına:

```html
<!-- Eski -->
<button id="addBtn">+ Şu Anki İlan</button>

<!-- Yeni -->
<button id="addBtn">__MSG_btnAddCurrent__</button>
```

---

### popup.js

Tüm dinamik metinler `chrome.i18n.getMessage()` kullanıyor:

```javascript
// Eski
setStatus('İlan eklendi!', 'green');

// Yeni
setStatus(chrome.i18n.getMessage('statusAdded'), 'green');
```

**Parametreli metinler:**

```javascript
// Eski
document.getElementById('counter').textContent = `Hafızada: ${count} ilan`;

// Yeni
const msg = chrome.i18n.getMessage('counterFormat', [count]);
document.getElementById('counter').textContent = msg;
```

---

## Messages.json Yapısı

Her `messages.json` şu formatta:

```json
{
  "btnAddCurrent": {
    "message": "Button text here",
    "description": "Button description"
  },
  "statusAdded": {
    "message": "Listing added!",
    "description": "Success message"
  },
  "counterFormat": {
    "message": "Memory: $count$ listings",
    "description": "Counter with placeholder",
    "placeholders": {
      "count": {
        "content": "$1"
      }
    }
  }
}
```

**Parametreler:**
- `$1`, `$2`, etc. → Fonksiyona geçilen parametreler
- `$count$`, `$selected$` → messages.json'da placeholder adı
- `chrome.i18n.getMessage('key', [val1, val2])` → JS'de kullanım

---

## Sık Karşılaşılan Sorunlar

### ❌ Metinler İngilizce görünüyor

✅ **Çözüm:**
- `default_locale: "tr"` manifest'te var mı?
- `_locales/` klasörü root'ta mı?
- messages.json dosyalarında syntax hataları var mı? (JSON validator kullan)

### ❌ Düğmeler boş

✅ **Çözüm:**
- `__MSG_keyName__` format doğru mu?
- messages.json'da `btnAddCurrent` key'i var mı?
- Extension yeniden yüklendi mi?

### ❌ Dil değişmiyor

✅ **Çözüm:**
- Chrome'un dili değiştirdin mi? (`chrome://settings/languages`)
- Extension yeniden yükle (`chrome://extensions/`)
- Popup açık değilse kapatıp tekrar aç

### ❌ Parametreli metinler çalışmıyor

✅ **Çözüm:**
- `getMessage('key', [val])` parametreyi array olarak geç
- messages.json'da `placeholders` bölümü doğru mu?

---

## Yayınlamak için (Chrome Web Store)

1. **Dosyaları zip'le:**
   ```
   oto-ilan-asistani-v1.2.zip
   - manifest.json
   - popup.html
   - popup.js
   - icon*.png
   - _locales/
   ```

2. **Chrome Web Store'a yükle:**
   - Developer Dashboard → "Yeni item" → Zip dosyasını seç
   - i18n otomatik algılanacak (7 dil)

3. **Descriptions'u her dil için güncelle:**
   - "Yönet" bölümünde her dil için description ayarla
   - Store listing'i 7 dilde yap (isteğe bağlı, ama önerilen)

---

## Kaynaklar

- [Chrome i18n Docs](https://developer.chrome.com/docs/extensions/reference/api/i18n/)
- [Messages.json Formatı](https://developer.chrome.com/docs/extensions/reference/api/i18n/#overview)
- [Dil Kodları](https://en.wikipedia.org/wiki/IETF_language_tag)

---

## Yardım

Sorularınız varsa:
- Manifest'te `"default_locale": "tr"` var mı? ✅
- _locales klasörü yapısı doğru mu? ✅
- messages.json'da syntax hatası yok mu? ✅
- Extension yeniden yüklendi mi? ✅

Yukarıdakileri kontrol ettikten sonra hala sorun olursa Chrome DevTools console'una bakabilirsin.
