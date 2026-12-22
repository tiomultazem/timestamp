const canvas = document.getElementById('mainCanvas');
const ctx = canvas.getContext('2d');

let img = null;
let canvasWidth = 1080;
let canvasHeight = 1080;
let currentAspect = '1:1';

let photoX = 0;
let photoY = 0;
let photoScale = 1;
let hasUserEditedTextSize = false;

let textLayers = [
  {
    id: 1,
    text: '',
    x: 40,
    y: 980,
    size: 36,
    color: '#ffffff',
    bgColor: '#000000',
    bgAlpha: 0.5,
    visible: true
  }
];
let activeLayerIndex = 0;

let isDragging = false;
let activePointerId = null;
let dragTarget = null;
let startX = 0;
let startY = 0;
let dragDepth = 0;

const inputImage = document.getElementById('inputImage');
const btnSelectImage = document.getElementById('btnSelectImage');
const btnEmptyUpload = document.getElementById('emptyState');
const fileNameLabel = document.getElementById('fileNameLabel');
const dropOverlay = document.getElementById('dropOverlay');
const canvasSizeBadge = document.getElementById('canvasSizeBadge');

const aspectButtons = document.querySelectorAll('#aspectGroup .seg-btn');
const btnToggleOrientation = document.getElementById('btnToggleOrientation');
const customDims = document.getElementById('customDims');
const canvasWInput = document.getElementById('canvasW');
const canvasHInput = document.getElementById('canvasH');
const photoScaleInput = document.getElementById('photoScale');
const zoomValue = document.getElementById('zoomValue');
const btnResetPhoto = document.getElementById('btnResetPhoto');

const layerCountLabel = document.getElementById('layerCountLabel');
const layerList = document.getElementById('layerList');
const btnAddLayer = document.getElementById('btnAddLayer');
const btnDeleteLayer = document.getElementById('btnDeleteLayer');
const chkLayerVisible = document.getElementById('chkLayerVisible');
const textValueInput = document.getElementById('textValue');
const textSizeInput = document.getElementById('textSize');
const textColorInput = document.getElementById('textColor');
const textBgColorInput = document.getElementById('textBgColor');
const textBgAlphaInput = document.getElementById('textBgAlpha');
const bgAlphaValue = document.getElementById('bgAlphaValue');
const posButtons = document.querySelectorAll('.pos-btn');

const btnDownload = document.getElementById('btnDownload');
const btnThemeToggle = document.getElementById('btnThemeToggle');
const offlineBadge = document.getElementById('offlineBadge');
const pwaHeadbar = document.getElementById('pwaHeadbar');
const pwaHeadbarTitle = document.getElementById('pwaHeadbarTitle');
const pwaHeadbarDesc = document.getElementById('pwaHeadbarDesc');
const btnPwaAction = document.getElementById('btnPwaAction');
const btnPwaDismiss = document.getElementById('btnPwaDismiss');

let deferredInstallPrompt = null;
const PWA_DISMISSED_KEY = 'pwa_headbar_dismissed';

function syncThemeColorMeta(isLight) {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isLight ? '#ffffff' : '#242424');
}

function initTheme() {
  const savedTheme = localStorage.getItem('theme');
  const isLight = savedTheme === 'light';
  document.body.classList.toggle('light-theme', isLight);
  syncThemeColorMeta(isLight);
  if (btnThemeToggle) {
    btnThemeToggle.textContent = isLight ? 'Tema Gelap' : 'Tema Terang';
  }
}

if (btnThemeToggle) {
  btnThemeToggle.addEventListener('click', () => {
    const isLight = !document.body.classList.contains('light-theme');
    document.body.classList.toggle('light-theme', isLight);
    syncThemeColorMeta(isLight);
    btnThemeToggle.textContent = isLight ? 'Tema Gelap' : 'Tema Terang';
    localStorage.setItem('theme', isLight ? 'light' : 'dark');
    render();
  });
}
initTheme();

function formatDate(d) {
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function measureLayer(layer) {
  const lines = (layer.text || '').split('\n');
  const fontSize = layer.size;
  const lineHeight = fontSize * 1.25;
  ctx.save();
  ctx.font = `${fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  let maxLineWidth = 0;
  lines.forEach(line => {
    const w = ctx.measureText(line).width;
    if (w > maxLineWidth) maxLineWidth = w;
  });
  ctx.restore();
  return {
    lines,
    fontSize,
    lineHeight,
    maxLineWidth,
    totalHeight: lines.length * lineHeight,
    padding: fontSize * 0.3
  };
}

function positionLayerInCorner(layer, corner) {
  const m = measureLayer(layer);
  const margin = Math.max(20, Math.round(Math.min(canvasWidth, canvasHeight) * 0.035));
  const leftX = margin + m.padding;
  const rightX = Math.max(leftX, canvasWidth - m.maxLineWidth - m.padding - margin);
  const topY = margin + m.padding;
  const bottomY = Math.max(topY, canvasHeight - m.totalHeight - m.padding - margin);

  if (corner === 'tl') { layer.x = leftX; layer.y = topY; }
  else if (corner === 'tr') { layer.x = rightX; layer.y = topY; }
  else if (corner === 'bl') { layer.x = leftX; layer.y = bottomY; }
  else if (corner === 'br') { layer.x = rightX; layer.y = bottomY; }
}

function updateZoomUI() {
  const maxScale = Math.max(5, Math.ceil(photoScale * 2));
  photoScaleInput.max = String(maxScale);
  photoScaleInput.value = String(photoScale);
  zoomValue.textContent = `${Math.round(photoScale * 100)}%`;
}

function updateLayerUI() {
  layerCountLabel.textContent = `${textLayers.length}/10`;
  btnAddLayer.disabled = textLayers.length >= 10;
  btnDeleteLayer.disabled = textLayers.length <= 1;

  layerList.innerHTML = '';
  textLayers.forEach((layer, idx) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'layer-chip';
    if (idx === activeLayerIndex) chip.classList.add('active');
    if (!layer.visible) chip.classList.add('hidden-layer');
    const snippet = (layer.text.split('\n')[0] || '').trim() || 'Kosong';
    chip.textContent = `${idx + 1}. ${snippet.substring(0, 14)}`;
    chip.addEventListener('click', () => {
      activeLayerIndex = idx;
      updateLayerUI();
      render();
    });
    layerList.appendChild(chip);
  });

  const current = textLayers[activeLayerIndex];
  if (current) {
    chkLayerVisible.checked = current.visible;
    textValueInput.value = current.text;
    textSizeInput.value = current.size;
    textColorInput.value = current.color;
    textBgColorInput.value = current.bgColor;
    textBgAlphaInput.value = current.bgAlpha;
    bgAlphaValue.textContent = `${Math.round(current.bgAlpha * 100)}%`;
  }
}

function setCanvasSize(w, h, syncInputs = true) {
  const clampedW = Math.min(8000, Math.max(100, Math.round(w) || 1080));
  const clampedH = Math.min(8000, Math.max(100, Math.round(h) || 1080));
  const oldW = canvasWidth;
  const oldH = canvasHeight;

  canvasWidth = clampedW;
  canvasHeight = clampedH;
  canvas.width = clampedW;
  canvas.height = clampedH;
  canvas.style.aspectRatio = `${clampedW} / ${clampedH}`;
  canvasSizeBadge.textContent = `${clampedW} × ${clampedH}`;
  if (syncInputs) {
    canvasWInput.value = clampedW;
    canvasHInput.value = clampedH;
  }
  btnToggleOrientation.disabled = clampedW === clampedH;

  textLayers.forEach(layer => {
    layer.x = (layer.x / oldW) * clampedW;
    layer.y = (layer.y / oldH) * clampedH;
  });

  render();
}

function resetPhotoTransform() {
  if (!img) return;
  if (currentAspect === 'original' && img.width === canvasWidth && img.height === canvasHeight) {
    photoScale = 1;
    photoX = 0;
    photoY = 0;
  } else {
    const scaleW = canvasWidth / img.width;
    const scaleH = canvasHeight / img.height;
    photoScale = Math.max(scaleW, scaleH);
    photoX = (canvasWidth - img.width * photoScale) / 2;
    photoY = (canvasHeight - img.height * photoScale) / 2;
  }
  updateZoomUI();
  render();
}

function applyAspect(aspect) {
  currentAspect = aspect;
  aspectButtons.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.aspect === aspect);
  });

  if (aspect === 'original') {
    customDims.style.display = 'none';
    if (img) {
      setCanvasSize(img.width, img.height);
      resetPhotoTransform();
    }
  } else if (aspect === '1:1') {
    customDims.style.display = 'none';
    setCanvasSize(1080, 1080);
    resetPhotoTransform();
  } else if (aspect === '4:5') {
    customDims.style.display = 'none';
    setCanvasSize(1080, 1350);
    resetPhotoTransform();
  } else if (aspect === '16:9') {
    customDims.style.display = 'none';
    setCanvasSize(1920, 1080);
    resetPhotoTransform();
  } else {
    customDims.style.display = 'flex';
    setCanvasSize(parseInt(canvasWInput.value, 10) || 1080, parseInt(canvasHInput.value, 10) || 1080);
    resetPhotoTransform();
  }
}

aspectButtons.forEach(btn => {
  btn.addEventListener('click', () => applyAspect(btn.dataset.aspect));
});

btnToggleOrientation.addEventListener('click', () => {
  const newW = canvasHeight;
  const newH = canvasWidth;
  setCanvasSize(newW, newH);
  resetPhotoTransform();
});

[canvasWInput, canvasHInput].forEach(inp => {
  inp.addEventListener('input', () => {
    if (currentAspect !== 'custom') return;
    const w = parseInt(canvasWInput.value, 10);
    const h = parseInt(canvasHInput.value, 10);
    if (Number.isFinite(w) && w >= 100 && Number.isFinite(h) && h >= 100) {
      setCanvasSize(w, h, false);
      resetPhotoTransform();
    }
  });

  inp.addEventListener('change', () => {
    if (currentAspect !== 'custom') return;
    const w = parseInt(canvasWInput.value, 10);
    const h = parseInt(canvasHInput.value, 10);
    setCanvasSize(Number.isFinite(w) ? w : canvasWidth, Number.isFinite(h) ? h : canvasHeight, true);
    resetPhotoTransform();
  });
});

async function processImageFile(file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    alert('Berkas harus berupa gambar.');
    return;
  }

  fileNameLabel.textContent = file.name || 'Gambar tempelan';

  let dateStr = '';
  try {
    if (window.exifr) {
      const exif = await exifr.parse(file, ['DateTimeOriginal', 'CreateDate']);
      const dt = exif?.DateTimeOriginal || exif?.CreateDate;
      if (dt) dateStr = formatDate(new Date(dt));
    }
  } catch (err) {
    console.warn('EXIF read error:', err);
  }

  if (!dateStr) {
    const d = file.lastModified ? new Date(file.lastModified) : new Date();
    dateStr = formatDate(d);
  }

  const reader = new FileReader();
  reader.onerror = () => alert('Gagal membaca berkas gambar.');
  reader.onload = (evt) => {
    const nextImg = new Image();
    nextImg.onerror = () => alert('Format gambar tidak dapat dimuat.');
    nextImg.onload = () => {
      img = nextImg;
      btnEmptyUpload.classList.add('hidden');
      btnDownload.disabled = false;
      btnResetPhoto.disabled = false;
      photoScaleInput.disabled = false;

      if (currentAspect === 'original') {
        setCanvasSize(img.width, img.height);
      }
      if (!hasUserEditedTextSize) {
        textLayers[0].size = Math.round(Math.min(Math.max(Math.min(canvasWidth, canvasHeight) * 0.035, 22), 180));
      }
      textLayers[0].text = dateStr;
      positionLayerInCorner(textLayers[0], 'bl');

      updateLayerUI();
      resetPhotoTransform();
    };
    nextImg.src = evt.target.result;
  };
  reader.readAsDataURL(file);
}

function triggerFileDialog() {
  inputImage.value = '';
  inputImage.click();
}

btnSelectImage.addEventListener('click', triggerFileDialog);
btnEmptyUpload.addEventListener('click', triggerFileDialog);
btnEmptyUpload.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    triggerFileDialog();
  }
});

inputImage.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (file) processImageFile(file);
});

function hasDraggedFiles(e) {
  return e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
}

window.addEventListener('dragenter', (e) => {
  if (!hasDraggedFiles(e)) return;
  e.preventDefault();
  dragDepth++;
  dropOverlay.classList.add('active');
});

window.addEventListener('dragover', (e) => {
  if (!hasDraggedFiles(e)) return;
  e.preventDefault();
});

window.addEventListener('dragleave', (e) => {
  if (!hasDraggedFiles(e)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) dropOverlay.classList.remove('active');
});

window.addEventListener('drop', (e) => {
  if (!hasDraggedFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  dropOverlay.classList.remove('active');
  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
    processImageFile(e.dataTransfer.files[0]);
  }
});

window.addEventListener('paste', (e) => {
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  for (const item of items) {
    if (item.type.indexOf('image') !== -1) {
      const file = item.getAsFile();
      if (file) {
        processImageFile(file);
        break;
      }
    }
  }
});

photoScaleInput.addEventListener('input', () => {
  if (!img) return;
  const newScale = parseFloat(photoScaleInput.value);
  const cx = canvasWidth / 2;
  const cy = canvasHeight / 2;
  photoX = cx - (cx - photoX) * (newScale / photoScale);
  photoY = cy - (cy - photoY) * (newScale / photoScale);
  photoScale = newScale;
  zoomValue.textContent = `${Math.round(photoScale * 100)}%`;
  render();
});

btnResetPhoto.addEventListener('click', resetPhotoTransform);

btnAddLayer.addEventListener('click', () => {
  if (textLayers.length >= 10) return;
  const baseSize = textLayers[activeLayerIndex]?.size || 36;
  const newLayer = {
    id: Date.now(),
    text: `Teks ${textLayers.length + 1}`,
    x: 40,
    y: 40,
    size: baseSize,
    color: '#ffffff',
    bgColor: '#000000',
    bgAlpha: 0.5,
    visible: true
  };
  positionLayerInCorner(newLayer, 'tl');
  textLayers.push(newLayer);
  activeLayerIndex = textLayers.length - 1;
  updateLayerUI();
  render();
});

btnDeleteLayer.addEventListener('click', () => {
  if (textLayers.length <= 1) return;
  textLayers.splice(activeLayerIndex, 1);
  activeLayerIndex = Math.max(0, activeLayerIndex - 1);
  updateLayerUI();
  render();
});

chkLayerVisible.addEventListener('change', () => {
  textLayers[activeLayerIndex].visible = chkLayerVisible.checked;
  updateLayerUI();
  render();
});

textValueInput.addEventListener('input', () => {
  textLayers[activeLayerIndex].text = textValueInput.value;
  updateLayerUI();
  render();
});

textSizeInput.addEventListener('input', () => {
  hasUserEditedTextSize = true;
  const val = parseInt(textSizeInput.value, 10);
  textLayers[activeLayerIndex].size = Math.min(400, Math.max(10, val || 36));
  render();
});

textColorInput.addEventListener('input', () => {
  textLayers[activeLayerIndex].color = textColorInput.value;
  render();
});

textBgColorInput.addEventListener('input', () => {
  textLayers[activeLayerIndex].bgColor = textBgColorInput.value;
  render();
});

textBgAlphaInput.addEventListener('input', () => {
  const alpha = parseFloat(textBgAlphaInput.value);
  textLayers[activeLayerIndex].bgAlpha = alpha;
  bgAlphaValue.textContent = `${Math.round(alpha * 100)}%`;
  render();
});

posButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    const layer = textLayers[activeLayerIndex];
    if (!layer) return;
    positionLayerInCorner(layer, btn.dataset.pos);
    render();
  });
});

function render(isExport = false) {
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  const isLightTheme = document.body.classList.contains('light-theme');
  const canvasBgColor = isLightTheme ? '#ffffff' : '#242424';

  ctx.save();
  ctx.fillStyle = canvasBgColor;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  ctx.restore();

  if (img) {
    ctx.drawImage(img, photoX, photoY, img.width * photoScale, img.height * photoScale);
  }

  textLayers.forEach((layer, idx) => {
    if (!layer.visible || !layer.text) return;

    const m = measureLayer(layer);
    ctx.save();
    ctx.font = `${m.fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    const boxX = layer.x - m.padding;
    const boxY = layer.y - m.padding;
    const boxW = m.maxLineWidth + m.padding * 2;
    const boxH = m.totalHeight + m.padding * 2;

    if (layer.bgAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = layer.bgAlpha;
      ctx.fillStyle = layer.bgColor;
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.restore();
    }

    ctx.fillStyle = layer.color;
    m.lines.forEach((line, lineIdx) => {
      ctx.fillText(line, layer.x, layer.y + lineIdx * m.lineHeight);
    });

    if (!isExport && idx === activeLayerIndex) {
      const strokeW = Math.max(2, Math.round(Math.min(canvasWidth, canvasHeight) * 0.002));
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.setLineDash([]);
      ctx.strokeRect(boxX - 2, boxY - 2, boxW + 4, boxH + 4);
      ctx.strokeStyle = '#f59e0b';
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(boxX - 2, boxY - 2, boxW + 4, boxH + 4);
    }
    ctx.restore();
  });
}

function getCanvasCoordinates(e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvasWidth / rect.width;
  const scaleY = canvasHeight / rect.height;
  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top) * scaleY
  };
}

function findHitLayer(pos) {
  for (let i = textLayers.length - 1; i >= 0; i--) {
    const layer = textLayers[i];
    if (!layer.visible || !layer.text) continue;
    const m = measureLayer(layer);
    const tol = Math.max(12, m.padding);
    if (
      pos.x >= layer.x - m.padding - tol &&
      pos.x <= layer.x + m.maxLineWidth + m.padding + tol &&
      pos.y >= layer.y - m.padding - tol &&
      pos.y <= layer.y + m.totalHeight + m.padding + tol
    ) {
      return i;
    }
  }
  return -1;
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  const pos = getCanvasCoordinates(e);
  startX = pos.x;
  startY = pos.y;

  const hitIdx = findHitLayer(pos);
  if (hitIdx !== -1) {
    activeLayerIndex = hitIdx;
    dragTarget = hitIdx;
    isDragging = true;
    activePointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('dragging');
    updateLayerUI();
    render();
    return;
  }

  if (img) {
    dragTarget = 'photo';
    isDragging = true;
    activePointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('dragging');
  }
});

canvas.addEventListener('pointermove', (e) => {
  const pos = getCanvasCoordinates(e);
  if (!isDragging) {
    const hitIdx = findHitLayer(pos);
    canvas.style.cursor = hitIdx !== -1 ? 'move' : (img ? 'grab' : 'default');
    return;
  }
  if (e.pointerId !== activePointerId) return;

  const dx = pos.x - startX;
  const dy = pos.y - startY;
  startX = pos.x;
  startY = pos.y;

  if (dragTarget === 'photo') {
    photoX += dx;
    photoY += dy;
  } else if (typeof dragTarget === 'number') {
    textLayers[dragTarget].x += dx;
    textLayers[dragTarget].y += dy;
  }
  render();
});

function endPointerDrag(e) {
  if (e.pointerId !== activePointerId) return;
  isDragging = false;
  dragTarget = null;
  activePointerId = null;
  canvas.classList.remove('dragging');
  if (canvas.hasPointerCapture(e.pointerId)) {
    canvas.releasePointerCapture(e.pointerId);
  }
}

canvas.addEventListener('pointerup', endPointerDrag);
canvas.addEventListener('pointercancel', endPointerDrag);

canvas.addEventListener('wheel', (e) => {
  if (!img) return;
  e.preventDefault();
  const zoomFactor = e.deltaY < 0 ? 1.05 : 0.95;
  const maxScale = Math.max(5, parseFloat(photoScaleInput.max) || 5);
  const newScale = Math.min(Math.max(photoScale * zoomFactor, 0.1), maxScale);

  const pos = getCanvasCoordinates(e);
  photoX = pos.x - (pos.x - photoX) * (newScale / photoScale);
  photoY = pos.y - (pos.y - photoY) * (newScale / photoScale);

  photoScale = newScale;
  updateZoomUI();
  render();
}, { passive: false });

btnDownload.addEventListener('click', () => {
  if (!img) return;
  render(true);
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const timeStampStr = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const link = document.createElement('a');
  link.download = `timestamp-helper_${timeStampStr}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  render(false);
});

function updateNetworkStatus() {
  if (offlineBadge) {
    offlineBadge.hidden = navigator.onLine;
  }
}

function isStandaloneMode() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function isIosSafari() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function dismissPwaHeadbar() {
  localStorage.setItem(PWA_DISMISSED_KEY, '1');
  if (pwaHeadbar) pwaHeadbar.hidden = true;
}

async function updatePwaHeadbar() {
  if (!pwaHeadbar) return;
  if (
    window.location.protocol === 'file:' ||
    !('serviceWorker' in navigator) ||
    isStandaloneMode() ||
    localStorage.getItem(PWA_DISMISSED_KEY) === '1'
  ) {
    pwaHeadbar.hidden = true;
    return;
  }

  if (deferredInstallPrompt) {
    pwaHeadbarTitle.textContent = 'Pasang Aplikasi Offline';
    pwaHeadbarDesc.textContent = 'Bisa dibuka ulang saat sinyal hilang, muat instan, dan muncul di layar utama.';
    btnPwaAction.hidden = false;
    btnPwaAction.textContent = 'Pasang Aplikasi';
    pwaHeadbar.hidden = false;
    return;
  }

  if (isIosSafari()) {
    pwaHeadbarTitle.textContent = 'Simpan Mode Offline';
    pwaHeadbarDesc.textContent = 'Ketuk Bagikan lalu "Tambah ke Layar Utama" agar tetap tersedia offline dan tidak terhapus otomatis.';
    btnPwaAction.hidden = true;
    pwaHeadbar.hidden = false;
    return;
  }

  let isPersisted = false;
  if (navigator.storage && navigator.storage.persisted) {
    try {
      isPersisted = await navigator.storage.persisted();
    } catch {
      isPersisted = false;
    }
  }

  if (isPersisted) {
    pwaHeadbar.hidden = true;
    return;
  }

  pwaHeadbarTitle.textContent = 'Mode Offline Siap di Cache';
  pwaHeadbarDesc.textContent = 'Refresh tanpa sinyal tetap berjalan otomatis. Simpan permanen agar cache tidak terhapus sistem.';
  btnPwaAction.hidden = false;
  btnPwaAction.textContent = 'Simpan Permanen';
  pwaHeadbar.hidden = false;
}

function initPWA() {
  updateNetworkStatus();
  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);

  if (window.location.protocol === 'file:' || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then(() => updatePwaHeadbar())
      .catch(err => console.warn('Service Worker gagal didaftarkan:', err));
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    updatePwaHeadbar();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    dismissPwaHeadbar();
  });

  if (btnPwaAction) {
    btnPwaAction.addEventListener('click', async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        if (choice.outcome === 'accepted') {
          if (navigator.storage && navigator.storage.persist) {
            await navigator.storage.persist().catch(() => {});
          }
          dismissPwaHeadbar();
        } else {
          updatePwaHeadbar();
        }
        return;
      }

      if (navigator.storage && navigator.storage.persist) {
        try {
          const granted = await navigator.storage.persist();
          if (granted) {
            dismissPwaHeadbar();
          } else {
            btnPwaAction.textContent = 'Tersimpan di Cache';
            setTimeout(dismissPwaHeadbar, 900);
          }
        } catch {
          dismissPwaHeadbar();
        }
        return;
      }

      dismissPwaHeadbar();
    });
  }

  if (btnPwaDismiss) {
    btnPwaDismiss.addEventListener('click', dismissPwaHeadbar);
  }
}

setCanvasSize(1080, 1080);
updateLayerUI();
initPWA();
