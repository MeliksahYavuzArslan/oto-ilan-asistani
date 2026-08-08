// ─────────────────────────────────────────────
//  Yardımcı: Storage İşlemleri
// ─────────────────────────────────────────────
function getListings(cb) {
  chrome.storage.local.get({ listings: [] }, (data) => cb(data.listings));
}

function saveListings(listings, cb) {
  chrome.storage.local.set({ listings }, () => {
    if (chrome.runtime.lastError) {
      console.error('[İlan Kopyalayıcı] Kayıt hatası:', chrome.runtime.lastError.message);
      setStatus(chrome.i18n.getMessage('statusSaveError'), 'red');
    }
    if (cb) cb();
  });
}

// ─────────────────────────────────────────────
//  Yardımcı: Listeyi render et
// ─────────────────────────────────────────────
function renderList(listings) {
  const container = document.getElementById('listContainer');
  const emptyMsg  = document.getElementById('emptyMsg');
  const selBar    = document.getElementById('selectionBar');
  const exportBar = document.getElementById('exportBar');

  Array.from(container.children).forEach(el => {
    if (el.id !== 'emptyMsg') el.remove();
  });

  if (listings.length === 0) {
    emptyMsg.style.display = 'block';
    selBar.classList.remove('visible');
    exportBar.classList.remove('visible');
    updateCounter(0);
    return;
  }

  emptyMsg.style.display = 'none';
  selBar.classList.add('visible');
  exportBar.classList.add('visible');
  updateCounter(listings.length);

  listings.forEach((item, idx) => {
    const div = document.createElement('div');
    div.className = 'listing-item';
    div.dataset.idx = idx;

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'item-cb';
    cb.dataset.idx = idx;

    const info = document.createElement('div');
    info.className = 'listing-info';

    const titleEl = document.createElement('div');
    titleEl.className = 'listing-title';
    titleEl.textContent = item.title || chrome.i18n.getMessage('noTitle');

    const urlEl = document.createElement('div');
    urlEl.className = 'listing-url';
    try {
      const u = new URL(item.url);
      let clean = u.hostname.replace('www.', '') + u.pathname;
      if (u.searchParams.has('id')) clean += '?id=' + u.searchParams.get('id');
      urlEl.textContent = clean;
    } catch {
      urlEl.textContent = item.url;
    }

    info.appendChild(titleEl);
    info.appendChild(urlEl);

    // Eksik alan uyarısı
    if (Array.isArray(item.missingFields) && item.missingFields.length > 0) {
      const warnEl = document.createElement('div');
      warnEl.className = 'listing-warning';
      warnEl.textContent = chrome.i18n.getMessage('warningMissingFields', [item.missingFields.join(', ')]);
      warnEl.title = chrome.i18n.getMessage('warningMissingFieldsTooltip');
      info.appendChild(warnEl);
    }

    const delBtn = document.createElement('button');
    delBtn.className = 'delete-btn';
    delBtn.textContent = '×';
    delBtn.dataset.idx = idx;

    div.appendChild(cb);
    div.appendChild(info);
    div.appendChild(delBtn);
    container.appendChild(div);

    div.addEventListener('click', (e) => {
      if (e.target === delBtn) return;
      cb.checked = !cb.checked;
      div.classList.toggle('selected', cb.checked);
      updateSelectedCount();
    });

    cb.addEventListener('click', (e) => {
      e.stopPropagation();
      div.classList.toggle('selected', cb.checked);
      updateSelectedCount();
    });

    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteListing(idx);
    });
  });

  updateSelectedCount();
}

// ─────────────────────────────────────────────
//  Yardımcı: UI Güncelleyiciler
// ─────────────────────────────────────────────
function updateCounter(count) {
  const msg = count === 0 
    ? chrome.i18n.getMessage('counterZero')
    : chrome.i18n.getMessage('counterFormat', [count]);
  document.getElementById('counter').textContent = msg;
}

function updateSelectedCount() {
  const total    = document.querySelectorAll('.item-cb').length;
  const selected = document.querySelectorAll('.item-cb:checked').length;
  const msg = selected > 0 
    ? chrome.i18n.getMessage('selectedFormat', [selected, total])
    : '';
  document.getElementById('selectedCount').textContent = msg;
  const selAll = document.getElementById('selectAll');
  selAll.indeterminate = selected > 0 && selected < total;
  selAll.checked = total > 0 && selected === total;
}

function setStatus(msg, color = 'green') {
  const el = document.getElementById('status');
  el.style.color = color;
  el.textContent = msg;
  clearTimeout(setStatus._t);
  setStatus._t = setTimeout(() => { el.textContent = ''; }, 3000);
}

// ─────────────────────────────────────────────
//  Yardımcı: İşlem fonksiyonları
// ─────────────────────────────────────────────
function buildAiInstruction(count) {
  const topN = Math.min(5, count);
  return chrome.i18n.getMessage('aiInstructionPrompt', [count, topN]);
}

// content metninden hızlı karşılaştırma tablosu için birkaç anahtar alanı ayıklar.
function extractSummaryFields(content) {
  const priceMatch  = content.match(/€\s*([\d.,]+)|([\d.,]+)\s*€/);
  const kmMatch     = content.match(/Kilometerstand:?\s*([\d.,]+)\s*km/i) || content.match(/([\d.,]+)\s*km/);
  const ezMatch     = content.match(/Erstzulassung:?\s*(\d{2}\/\d{4})/i) || content.match(/EZ:?\s*(\d{2}\/\d{4})/i) || content.match(/(\d{2}\/\d{4})/);
  const halterMatch = content.match(/Fahrzeughalter:?\s*(\d+)/i) || content.match(/Fahrzeughalter\n(\d+)/i);

  return {
    price:  priceMatch  ? (priceMatch[1] || priceMatch[2]) + ' €' : '?',
    km:     kmMatch     ? kmMatch[1] + ' km'   : '?',
    ez:     ezMatch     ? ezMatch[1]           : '?',
    halter: halterMatch ? halterMatch[1]       : '?'
  };
}

function buildText(listings, indices) {
  const instruction = buildAiInstruction(indices.length);

  const summaryRows = indices.map((i, order) => {
    const item = listings[i];
    const f = extractSummaryFields(item.content);
    const title = (item.title || chrome.i18n.getMessage('noTitle')).slice(0, 40);
    return `${order + 1}. ${title} | ${f.price} | ${f.km} | EZ:${f.ez} | Sahip:${f.halter}`;
  }).join('\n');

  const summaryTableLabel = chrome.i18n.getMessage('summaryTable');
  const detailedListingsLabel = chrome.i18n.getMessage('detailedListings');

  const fullListings = indices
    .map((i, order) => {
      const listingLabel = chrome.i18n.getMessage('listingLabel', [order + 1]);
      return `${listingLabel}\n${listings[i].content}`;
    })
    .join('\n\n=========================================\n\n');

  return `${instruction}\n\n${summaryTableLabel}:\n${summaryRows}\n\n=========================================\n\n${detailedListingsLabel}:\n\n${fullListings}`;
}

function copyToClipboard(text, btnId, successMsg) {
  const btn = document.getElementById(btnId);
  const originalText = btn.innerText;
  
  navigator.clipboard.writeText(text).then(() => {
    btn.innerText = chrome.i18n.getMessage('statusCopied');
    btn.style.background = "#27ae60";
    btn.style.color = "#fff";
    
    setTimeout(() => {
      btn.innerText = originalText;
      btn.style.background = "";
      btn.style.color = "";
    }, 1000);
  }).catch((err) => {
    console.error('[İlan Kopyalayıcı] Panoya yazma hatası:', err);
    setStatus(chrome.i18n.getMessage('statusClipboardError'), 'red');
  });
}

function deleteListing(idx) {
  getListings((listings) => {
    listings.splice(idx, 1);
    saveListings(listings, () => {
      renderList(listings);
      setStatus(chrome.i18n.getMessage('statusDeleted'), 'green');
    });
  });
}

// Strateji için site tespit edici
function isListingPage(url) {
  if (!url) return false;
  if (url.includes('autoscout24') && /\/(angebote|fahrzeuge|listings|offerte|annonces|aanbod)\//.test(url)) return true;
  if (url.includes('mobile.de') && /\/(fahrzeuge\/details\.html|auto-inserat\/)/.test(url)) return true;
  return false;
}

// ─────────────────────────────────────────────
//  İLAN ÇEKME ANA FONKSİYONU (Canlı RAM/JSON Parsing + DOM Fallback)
// ─────────────────────────────────────────────
function extractCarDataFromDOM() {
  const currentUrl = window.location.href;
  const result = [];
  const missing = [];
  
  // Yedek DOM Tarayıcı
  function queryWithFallback(selectors) {
    for (const selector of selectors) {
      try {
        const el = document.querySelector(selector);
        if (el && el.innerText && el.innerText.trim()) return el;
      } catch (e) {}
    }
    return null;
  }

  // 1. AUTOSCOUT24 İŞLEMLERİ
  if (currentUrl.includes('autoscout24')) {
    const cleanUrl = currentUrl.split('?')[0];
    let finalTitle = 'Unknown Vehicle';
    let isJsonSuccess = false;

    try {
      // Doğrudan sayfanın canlı belleğindeki (window) değişkene sızıyoruz
      if (window.__NEXT_DATA__ && window.__NEXT_DATA__.props) {
        const details = window.__NEXT_DATA__.props.pageProps?.listingDetails;
        if (details) {
          const make = details.vehicle?.make || '';
          const model = details.vehicle?.model || '';
          const version = details.vehicle?.modelVersionInput || '';
          finalTitle = `${make} ${model} ${version}`.trim();
          if (!finalTitle) finalTitle = details.title || 'Unknown Vehicle';

          result.push('=== ' + finalTitle + ' ===');
          result.push('URL: ' + cleanUrl);

          const price = details.prices?.public?.price || details.prices?.dealer?.price;
          if (price) {
            result.push('Preis: ' + price);
          } else { missing.push('Preis'); }

          result.push('\n--- Fahrzeugdetails ---');
          if (details.vehicle?.mileageInKm) result.push('Kilometerstand: ' + details.vehicle.mileageInKm);
          if (details.vehicle?.firstRegistrationDate) result.push('Erstzulassung: ' + details.vehicle.firstRegistrationDate);
          if (details.vehicle?.transmissionType) result.push('Getriebe: ' + details.vehicle.transmissionType);
          if (details.vehicle?.powerInHp) result.push('Leistung: ' + details.vehicle.powerInHp);
          if (details.vehicle?.fuelCategory?.formatted) result.push('Kraftstoff: ' + details.vehicle.fuelCategory.formatted);
          if (details.vehicle?.bodyColorOriginal || details.vehicle?.bodyColor?.formatted) { 
            result.push('Farbe: ' + (details.vehicle.bodyColorOriginal || details.vehicle.bodyColor.formatted)); 
          }

          let featuresList = [];
          const eqData = details.vehicle?.equipment;
          if (eqData) {
            if (Array.isArray(eqData.as24)) {
              featuresList = eqData.as24.map(item => item.id?.formatted || item.id?.raw || item.id || item);
            } else if (Array.isArray(eqData)) {
              featuresList = eqData.map(item => item.id?.formatted || item.id?.raw || item.id || item);
            } else if (typeof eqData === 'object') {
              Object.values(eqData).forEach(category => {
                if (Array.isArray(category)) {
                  category.forEach(item => {
                    featuresList.push(item.id?.formatted || item.id?.raw || item.id || item);
                  });
                }
              });
            }
          }
          featuresList = featuresList.filter(f => typeof f === 'string' && f.trim() !== '');
          
          if (featuresList.length > 0) {
            result.push('\n--- Ausstattung ---');
            result.push(featuresList.join(', '));
          } else { missing.push('Ausstattung'); }

          if (details.description) {
            result.push('\n--- Fahrzeugbeschreibung laut Anbieter ---');
            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = details.description.replace(/<br\s*\/?>/gi, '\n'); 
            result.push(tempDiv.innerText.trim());
          } else { missing.push('Beschreibung'); }

          isJsonSuccess = true;
        }
      }
    } catch(e) {}

    // Canlı bellek başarısız olursa HTML'i kazı (Fallback)
    if (!isJsonSuccess) {
       const titleEl = queryWithFallback(['h1[class*="headline"]', 'h1[class*="Title"]', 'h1[data-testid="ad-title"]', 'h1']);
       finalTitle = titleEl ? titleEl.innerText.split('\n')[0].trim() : 'Unknown Vehicle';
       result.push('=== ' + finalTitle + ' ===');
       result.push('URL: ' + cleanUrl);
       
       const priceEl = queryWithFallback(['[data-testid="price"]', 'div[class*="Price-module"]', '[class*="price-tag"]']);
       if(priceEl) result.push('Preis: ' + priceEl.innerText.trim()); else missing.push('Preis');

       const detailsEl = queryWithFallback(['dl[data-testid="ad-details-section"]', 'div[class*="Details-module"]', 'section[class*="details"]']);
       if(detailsEl) { result.push('\n--- Fahrzeugdetails ---'); result.push(detailsEl.innerText.trim()); } else missing.push('Fahrzeugdetails');

       const featuresEl = queryWithFallback(['[data-testid="equipment-section"]', 'div[class*="Equipment"]', 'div[class*="features"]']);
       if(featuresEl) { result.push('\n--- Ausstattung ---'); result.push(featuresEl.innerText.trim().replace(/\n+/g, ', ')); } else missing.push('Ausstattung');

       const descBox = queryWithFallback(['[data-testid="ad-description-text"]', 'div[class*="Description"]']);
       if(descBox) { result.push('\n--- Fahrzeugbeschreibung laut Anbieter ---'); result.push(descBox.innerText.trim()); } else missing.push('Beschreibung');
    }
    
    return { content: result.join('\n'), url: cleanUrl, title: finalTitle, missingFields: missing };
  } 
  
  // 2. MOBILE.DE İŞLEMLERİ
  else if (currentUrl.includes('mobile.de')) {
    let cleanUrl = currentUrl;
    try {
      const u = new URL(currentUrl);
      if (u.searchParams.has('id')) cleanUrl = u.origin + u.pathname + '?id=' + u.searchParams.get('id');
    } catch (e) {}

    let finalTitle = 'Unknown Vehicle';
    let isJsonSuccess = false;

    try {
      // Doğrudan sayfanın canlı belleğindeki (window) değişkene sızıyoruz
      if (window.__INITIAL_STATE__) {
        const ads = window.__INITIAL_STATE__.search?.vip?.ads;
        if (ads) {
          const adKeys = Object.keys(ads);
          if (adKeys.length > 0) {
            const adData = ads[adKeys[0]]?.data?.ad;
            if (adData) {
              finalTitle = adData.title || 'Unknown Vehicle';
              result.push('=== ' + finalTitle + ' ===');
              result.push('URL: ' + cleanUrl);

              if (adData.price?.gross) {
                result.push('Preis: ' + adData.price.gross);
              } else { missing.push('Preis'); }

              if (adData.attributes && adData.attributes.length > 0) {
                result.push('\n--- Fahrzeugdetails ---');
                adData.attributes.forEach(attr => {
                  if (attr.label && attr.value) {
                    const val = Array.isArray(attr.value) ? attr.value.join(', ') : attr.value;
                    result.push(`${attr.label}: ${val}`);
                  }
                });
              } else { missing.push('Fahrzeugdetails'); }

              if (adData.features && adData.features.length > 0) {
                result.push('\n--- Ausstattung ---');
                result.push(adData.features.join(', '));
              } else { missing.push('Ausstattung'); }

              if (adData.htmlDescription) {
                result.push('\n--- Fahrzeugbeschreibung laut Anbieter ---');
                const tempDiv = document.createElement('div');
                tempDiv.innerHTML = adData.htmlDescription.replace(/<br\s*\/?>/gi, '\n');
                result.push(tempDiv.innerText.trim());
              } else { missing.push('Beschreibung'); }

              isJsonSuccess = true;
            }
          }
        }
      }
    } catch (e) {}

    // Canlı bellek başarısız olursa HTML'i kazı (Fallback)
    if (!isJsonSuccess) {
       const titleEl = queryWithFallback(['h1#ad-title', 'h1[class*="headline"]', 'h1[itemprop="name"]', 'h1']);
       finalTitle = titleEl ? titleEl.innerText.split('\n')[0].trim() : 'Unknown Vehicle';
       result.push('=== ' + finalTitle + ' ===');
       result.push('URL: ' + cleanUrl);

       const priceEl = queryWithFallback(['[data-testid="prime-price"]', 'span[class*="price"]', '.Price-amount']);
       if(priceEl) result.push('Preis: ' + priceEl.innerText.trim()); else missing.push('Preis');

       const detailsEl = queryWithFallback(['#technical-data', '[data-testid="technical-data"]', 'div[class*="technical-data"]']);
       if(detailsEl) { result.push('\n--- Fahrzeugdetails ---'); result.push(detailsEl.innerText.trim()); } else missing.push('Fahrzeugdetails');

       const featuresEl = queryWithFallback(['#features', '[data-testid="features"]', 'div[class*="features"]']);
       if(featuresEl) { result.push('\n--- Ausstattung ---'); result.push(featuresEl.innerText.trim().replace(/\n+/g, ', ')); } else missing.push('Ausstattung');

       const descBox = queryWithFallback(['#description', '[data-testid="description"]', 'div[class*="description"]']);
       if(descBox) { result.push('\n--- Fahrzeugbeschreibung laut Anbieter ---'); result.push(descBox.innerText.trim()); } else missing.push('Beschreibung');
    }

    return { content: result.join('\n'), url: cleanUrl, title: finalTitle, missingFields: missing };
  }
  
  return { content: 'Geçersiz sayfa', url: currentUrl, title: 'Unknown', missingFields: [] };
}

// ─────────────────────────────────────────────
//  Sekme başına zaman aşımlı script çalıştırma
// ─────────────────────────────────────────────
function executeScriptWithTimeout(tab, timeoutMs = 8000) {
  const scriptPromise = chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: extractCarDataFromDOM,
    world: "MAIN"
  }).then(res => ({ tab, data: res?.[0]?.result || null }));

  const timeoutPromise = new Promise((resolve) => {
    setTimeout(() => {
      console.warn(`[İlan Kopyalayıcı] Tab "${tab.title}" (${tab.url}) zaman aşımına uğradı (${timeoutMs}ms).`);
      resolve({ tab, data: null, timedOut: true });
    }, timeoutMs);
  });

  return Promise.race([scriptPromise, timeoutPromise]).catch((err) => {
    console.error(`[İlan Kopyalayıcı] Tab "${tab.title}" (${tab.url}) için script hatası:`, err);
    return { tab, data: null };
  });
}

// ─────────────────────────────────────────────
//  DOM Events & İ18n Yükleyici
// ─────────────────────────────────────────────
function localizeHtml() {
  document.querySelectorAll('#toolbar button, #selectionBar label span, #selectionBar button, #emptyMsg, #exportBtn, #counter').forEach(el => {
    if (el.textContent.trim().startsWith('__MSG_')) {
      const key = el.textContent.trim().replace(/^__MSG_/, '').replace(/__$/, '');
      const msg = chrome.i18n.getMessage(key);
      if (msg) el.textContent = msg;
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  localizeHtml();
  getListings(renderList);
});

document.getElementById('selectAll').addEventListener('change', (e) => {
  document.querySelectorAll('.item-cb').forEach(cb => {
    cb.checked = e.target.checked;
    cb.closest('.listing-item').classList.toggle('selected', e.target.checked);
  });
  updateSelectedCount();
});

document.getElementById('copySelectedBtn').addEventListener('click', () => {
  const indices = Array.from(document.querySelectorAll('.item-cb:checked')).map(cb => parseInt(cb.dataset.idx));
  if (indices.length === 0) { 
    setStatus(chrome.i18n.getMessage('statusNoneSelected'), 'red'); 
    return; 
  }
  getListings((listings) => {
    copyToClipboard(buildText(listings, indices), 'copySelectedBtn', 'copied');
  });
});

document.getElementById('copyAllBtn').addEventListener('click', () => {
  getListings((listings) => {
    if (listings.length === 0) { 
      setStatus(chrome.i18n.getMessage('statusMemoryEmpty'), 'red'); 
      return; 
    }
    copyToClipboard(buildText(listings, listings.map((_, i) => i)), 'copyAllBtn', 'copied');
  });
});

document.getElementById('addBtn').addEventListener('click', async () => {
  let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!isListingPage(tab.url)) { 
    setStatus(chrome.i18n.getMessage('statusInvalidPage'), 'red'); 
    return; 
  }
  
  setStatus(chrome.i18n.getMessage('statusCopying'), 'green');
  getListings((listings) => {
    let u = new URL(tab.url);
    let cleanUrl = u.hostname.includes('mobile.de') ? (u.origin + u.pathname + (u.searchParams.get('id') ? '?id=' + u.searchParams.get('id') : '')) : tab.url.split('?')[0];

    if (listings.some(l => l.url === cleanUrl)) { 
      setStatus(chrome.i18n.getMessage('statusAlreadyExists'), 'red'); 
      return; 
    }
    
    chrome.scripting.executeScript({ 
      target: { tabId: tab.id }, 
      func: extractCarDataFromDOM,
      world: "MAIN" 
    }, (results) => {
      if (chrome.runtime.lastError) {
        console.error('[İlan Kopyalayıcı] executeScript hatası:', chrome.runtime.lastError.message);
        setStatus(chrome.i18n.getMessage('statusScriptError'), 'red');
        return;
      }
      if (results?.[0]?.result) {
        const item = results[0].result;
        listings.push(item);
        saveListings(listings, () => {
          renderList(listings);
          if (Array.isArray(item.missingFields) && item.missingFields.length > 0) {
            setStatus(chrome.i18n.getMessage('statusAddedWithMissing', [item.missingFields.length]), '#b8860b');
          } else {
            setStatus(chrome.i18n.getMessage('statusAdded'), 'green');
          }
        });
      } else { 
        setStatus(chrome.i18n.getMessage('statusNoData'), 'red'); 
      }
    });
  });
});

document.getElementById('addAllBtn').addEventListener('click', async () => {
  let tabs = await chrome.tabs.query({ currentWindow: true });
  let listingTabs = tabs.filter(t => isListingPage(t.url));
  
  if (listingTabs.length === 0) { 
    setStatus(chrome.i18n.getMessage('statusNoListingTabs'), 'red'); 
    return; 
  }

  const total = listingTabs.length;
  let completed = 0;
  setStatus(chrome.i18n.getMessage('statusScanning', [0, total]), 'green');
  
  let promises = listingTabs.map(tab =>
    executeScriptWithTimeout(tab).then((result) => {
      completed++;
      setStatus(chrome.i18n.getMessage('statusScanning', [completed, total]), 'green');
      return result;
    })
  );
  let outcomes = await Promise.all(promises);
  let validResults = outcomes.filter(o => o.data && o.data.content && o.data.url).map(o => o.data);
  let failedCount = listingTabs.length - validResults.length;
  let timedOutCount = outcomes.filter(o => o.timedOut).length;
  let withMissingCount = validResults.filter(r => Array.isArray(r.missingFields) && r.missingFields.length > 0).length;

  if (validResults.length === 0) { 
    setStatus(chrome.i18n.getMessage('statusExtractError'), 'red'); 
    return; 
  }
  
  getListings((listings) => {
    let addedCount = 0;
    const existingUrls = new Set(listings.map(l => l.url));
    validResults.forEach(item => { 
      if (!existingUrls.has(item.url)) { 
        listings.push(item); 
        existingUrls.add(item.url); 
        addedCount++; 
      } 
    });
    if (addedCount === 0) { 
      setStatus(chrome.i18n.getMessage('statusAllDuplicate'), 'red'); 
      return; 
    }
    saveListings(listings, () => {
      renderList(listings);
      let msg = chrome.i18n.getMessage('statusAddedFormat', [addedCount]);
      if (timedOutCount > 0) msg += ` (${chrome.i18n.getMessage('statusAddedWithTimeout', [addedCount, timedOutCount]).split('(')[1]}`;
      else if (failedCount > 0) msg += ` (${chrome.i18n.getMessage('statusAddedWithFailed', [addedCount, failedCount]).split('(')[1]}`;
      if (withMissingCount > 0) msg += ` ${chrome.i18n.getMessage('statusAddedWithMissingCount', [withMissingCount])}`;
      setStatus(msg, (failedCount > 0 || withMissingCount > 0) ? '#b8860b' : 'green');
    });
  });
});

document.getElementById('clearBtn').addEventListener('click', () => {
  getListings((listings) => {
    if (listings.length === 0) { 
      setStatus(chrome.i18n.getMessage('statusAlreadyEmpty'), 'red'); 
      return; 
    }
    const confirmMsg = chrome.i18n.getMessage('confirmClear', [listings.length]);
    if (!confirm(confirmMsg)) return;
    saveListings([], () => { 
      renderList([]); 
      setStatus(chrome.i18n.getMessage('statusCleared'), 'green'); 
    });
  });
});

document.getElementById('exportBtn').addEventListener('click', () => {
  getListings((listings) => {
    if (listings.length === 0) { 
      setStatus(chrome.i18n.getMessage('statusMemoryEmpty'), 'red'); 
      return; 
    }
    const text = buildText(listings, listings.map((_, i) => i));
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ilanlar_${new Date().toISOString().slice(0,10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus(chrome.i18n.getMessage('statusDownloaded'), 'green');
  });
});