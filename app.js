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
    fontFamily: 'mono',
    fontWeight: 'normal',
    textAlign: 'left',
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
let resizeState = null;
let startX = 0;
let startY = 0;
let dragDepth = 0;

const FONT_STACKS = {
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", "Noto Serif", serif',
  courier: '"Courier New", Courier, monospace'
};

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
const textFontSelect = document.getElementById('textFont');
const textWeightSelect = document.getElementById('textWeight');
const alignButtons = document.querySelectorAll('#textAlignGroup .align-btn');
const textSizeInput = document.getElementById('textSize');
const textColorInput = document.getElementById('textColor');
const textBgColorInput = document.getElementById('textBgColor');
const textBgAlphaInput = document.getElementById('textBgAlpha');
const bgAlphaValue = document.getElementById('bgAlphaValue');
const posButtons = document.querySelectorAll('.pos-btn');
const exifModal = document.getElementById('exifModal');
const btnCloseExif = document.getElementById('btnCloseExif');
const exifHelpLinks = document.querySelectorAll('[data-exif-help]');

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
let currentCanvasRgb = [36, 36, 36];
let canvasBgOverride = null;
let themeAnimFrame = null;

function syncThemeColorMeta(isLight) {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isLight ? '#ffffff' : '#242424');
}

function updateThemeButtonLabel(isLight) {
  if (!btnThemeToggle) return;
  const label = isLight ? 'Ganti ke tema gelap' : 'Ganti ke tema terang';
  btnThemeToggle.setAttribute('aria-label', label);
  btnThemeToggle.setAttribute('title', label);
}

function animateCanvasTheme(toLight) {
  const target = toLight ? [255, 255, 255] : [36, 36, 36];
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    currentCanvasRgb = target;
    canvasBgOverride = null;
    render();
    return;
  }
  if (themeAnimFrame) cancelAnimationFrame(themeAnimFrame);

  const from = [...currentCanvasRgb];
  const duration = 350;
  const start = performance.now();

  function step(now) {
    const t = Math.min(1, (now - start) / duration);
    const ease = 1 - Math.pow(1 - t, 3);
    const r = Math.round(from[0] + (target[0] - from[0]) * ease);
    const g = Math.round(from[1] + (target[1] - from[1]) * ease);
    const b = Math.round(from[2] + (target[2] - from[2]) * ease);
    currentCanvasRgb = [r, g, b];
    canvasBgOverride = `rgb(${r}, ${g}, ${b})`;
    render();
    if (t < 1) {
      themeAnimFrame = requestAnimationFrame(step);
    } else {
      currentCanvasRgb = target;
      canvasBgOverride = null;
      themeAnimFrame = null;
      render();
    }
  }
  themeAnimFrame = requestAnimationFrame(step);
}

function initTheme() {
  const savedTheme = localStorage.getItem('theme');
  const isLight = savedTheme === 'light';
  document.body.classList.toggle('light-theme', isLight);
  currentCanvasRgb = isLight ? [255, 255, 255] : [36, 36, 36];
  syncThemeColorMeta(isLight);
  updateThemeButtonLabel(isLight);
  requestAnimationFrame(() => document.body.classList.add('theme-animated'));
}

if (btnThemeToggle) {
  btnThemeToggle.addEventListener('click', () => {
    const isLight = !document.body.classList.contains('light-theme');
    document.body.classList.toggle('light-theme', isLight);
    syncThemeColorMeta(isLight);
    updateThemeButtonLabel(isLight);
    localStorage.setItem('theme', isLight ? 'light' : 'dark');
    animateCanvasTheme(isLight);
  });
}
initTheme();

function formatDate(d) {
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function getLayerFont(layer) {
  const weight = layer.fontWeight === 'bold' ? 'bold ' : '';
  const stack = FONT_STACKS[layer.fontFamily] || FONT_STACKS.mono;
  return `${weight}${layer.size}px ${stack}`;
}

function measureLayer(layer) {
  const lines = (layer.text || '').split('\n');
  const fontSize = layer.size;
  const lineHeight = fontSize * 1.25;
  ctx.save();
  ctx.font = getLayerFont(layer);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  const sample = ctx.measureText('Mg');
  const fallbackAscent = sample.actualBoundingBoxAscent ?? fontSize * 0.72;
  const fallbackDescent = sample.actualBoundingBoxDescent ?? fontSize * 0.18;

  let maxLineWidth = 0;
  const lineMetrics = lines.map(line => {
    const metrics = ctx.measureText(line);
    const hasContent = line.trim().length > 0;
    const ascent = hasContent && metrics.actualBoundingBoxAscent !== undefined
      ? metrics.actualBoundingBoxAscent
      : fallbackAscent;
    const descent = hasContent && metrics.actualBoundingBoxDescent !== undefined
      ? metrics.actualBoundingBoxDescent
      : fallbackDescent;
    const hasHorizontalBounds = hasContent &&
      metrics.actualBoundingBoxLeft !== undefined &&
      metrics.actualBoundingBoxRight !== undefined;
    const left = hasHorizontalBounds ? metrics.actualBoundingBoxLeft : metrics.width / 2;
    const right = hasHorizontalBounds ? metrics.actualBoundingBoxRight : metrics.width / 2;
    const inkWidth = hasHorizontalBounds ? left + right : metrics.width;
    if (inkWidth > maxLineWidth) maxLineWidth = inkWidth;
    return {
      text: line,
      ascent,
      descent,
      left,
      right,
      xOffset: hasHorizontalBounds ? (left - right) / 2 : 0
    };
  });
  ctx.restore();

  if (maxLineWidth === 0) {
    maxLineWidth = fontSize * 0.4;
  }

  const firstAscent = lineMetrics[0].ascent;
  const lastDescent = lineMetrics[lineMetrics.length - 1].descent;
  const totalHeight = Math.max(
    fontSize * 0.75,
    firstAscent + (lines.length - 1) * lineHeight + lastDescent
  );

  return {
    lines,
    lineMetrics,
    firstAscent,
    fontSize,
    lineHeight,
    maxLineWidth,
    totalHeight,
    padding: fontSize * 0.3
  };
}

function getLayerBox(layer) {
  const m = measureLayer(layer);
  return {
    x: layer.x - m.padding,
    y: layer.y - m.padding,
    w: m.maxLineWidth + m.padding * 2,
    h: m.totalHeight + m.padding * 2,
    m
  };
}

function getLayerHandles(box) {
  return {
    tl: { x: box.x, y: box.y },
    tr: { x: box.x + box.w, y: box.y },
    bl: { x: box.x, y: box.y + box.h },
    br: { x: box.x + box.w, y: box.y + box.h }
  };
}

function getDisplayScale() {
  const rect = canvas.getBoundingClientRect();
  return canvasWidth / Math.max(1, rect.width);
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
    if (textFontSelect) textFontSelect.value = current.fontFamily || 'mono';
    if (textWeightSelect) textWeightSelect.value = current.fontWeight || 'normal';
    const currentAlign = current.textAlign || 'left';
    alignButtons.forEach(btn => {
      const isActive = btn.dataset.align === currentAlign;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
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

exifHelpLinks.forEach(link => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (exifModal && typeof exifModal.showModal === 'function') {
      exifModal.showModal();
    }
  });
});

if (btnCloseExif && exifModal) {
  btnCloseExif.addEventListener('click', () => exifModal.close());
}

if (exifModal) {
  exifModal.addEventListener('click', (e) => {
    if (e.target === exifModal) exifModal.close();
  });
}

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
  const active = textLayers[activeLayerIndex];
  const baseSize = active?.size || 36;
  const newLayer = {
    id: Date.now(),
    text: `Teks ${textLayers.length + 1}`,
    x: 40,
    y: 40,
    size: baseSize,
    fontFamily: active?.fontFamily || 'mono',
    fontWeight: active?.fontWeight || 'normal',
    textAlign: active?.textAlign || 'left',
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

if (textFontSelect) {
  textFontSelect.addEventListener('change', () => {
    textLayers[activeLayerIndex].fontFamily = textFontSelect.value;
    render();
  });
}

if (textWeightSelect) {
  textWeightSelect.addEventListener('change', () => {
    textLayers[activeLayerIndex].fontWeight = textWeightSelect.value;
    render();
  });
}

alignButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    const layer = textLayers[activeLayerIndex];
    if (!layer) return;
    layer.textAlign = btn.dataset.align;
    updateLayerUI();
    render();
  });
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
  const canvasBgColor = !isExport && canvasBgOverride
    ? canvasBgOverride
    : (isLightTheme ? '#ffffff' : '#242424');

  ctx.save();
  ctx.fillStyle = canvasBgColor;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  ctx.restore();

  if (img) {
    ctx.drawImage(img, photoX, photoY, img.width * photoScale, img.height * photoScale);
  }

  textLayers.forEach((layer, idx) => {
    if (!layer.visible || !layer.text) return;

    const { x: boxX, y: boxY, w: boxW, h: boxH, m } = getLayerBox(layer);
    ctx.save();
    ctx.font = getLayerFont(layer);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    if (layer.bgAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = layer.bgAlpha;
      ctx.fillStyle = layer.bgColor;
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.restore();
    }

    ctx.fillStyle = layer.color;
    const align = layer.textAlign || 'left';
    const contentLeftX = boxX + m.padding;
    const contentRightX = boxX + boxW - m.padding;
    const centerX = boxX + boxW / 2;
    const baseLine0 = boxY + m.padding + m.firstAscent;
    m.lineMetrics.forEach((lm, lineIdx) => {
      let drawX = centerX + lm.xOffset;
      if (align === 'left') {
        drawX = contentLeftX + lm.left;
      } else if (align === 'right') {
        drawX = contentRightX - lm.right;
      }
      ctx.fillText(lm.text, drawX, baseLine0 + lineIdx * m.lineHeight);
    });

    if (!isExport && idx === activeLayerIndex) {
      const displayScale = getDisplayScale();
      const strokeW = Math.max(1.5 * displayScale, 2);
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.setLineDash([]);
      ctx.strokeRect(boxX - strokeW, boxY - strokeW, boxW + strokeW * 2, boxH + strokeW * 2);
      ctx.strokeStyle = '#34d399';
      ctx.setLineDash([6 * displayScale, 4 * displayScale]);
      ctx.strokeRect(boxX - strokeW, boxY - strokeW, boxW + strokeW * 2, boxH + strokeW * 2);

      const handleSize = 8 * displayScale;
      const half = handleSize / 2;
      ctx.setLineDash([]);
      const handles = getLayerHandles({ x: boxX, y: boxY, w: boxW, h: boxH });
      Object.values(handles).forEach(h => {
        ctx.fillStyle = '#10b981';
        ctx.fillRect(h.x - half, h.y - half, handleSize, handleSize);
        ctx.lineWidth = Math.max(1.25 * displayScale, 1.5);
        ctx.strokeStyle = '#042419';
        ctx.strokeRect(h.x - half, h.y - half, handleSize, handleSize);
      });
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

function findHitHandle(pos, pointerType = 'mouse') {
  const layer = textLayers[activeLayerIndex];
  if (!layer || !layer.visible || !layer.text) return null;

  const displayScale = getDisplayScale();
  const box = getLayerBox(layer);
  const hitRadius = (pointerType === 'touch' ? 16 : 10) * displayScale;

  if (pointerType === 'touch' && box.w < 40 * displayScale) {
    const centerX = box.x + box.w / 2;
    const centerY = box.y + box.h / 2;
    if (Math.abs(pos.x - centerX) < box.w * 0.25 && Math.abs(pos.y - centerY) < box.h * 0.25) {
      return null;
    }
  }

  const handles = getLayerHandles(box);
  for (const key of ['br', 'bl', 'tr', 'tl']) {
    const h = handles[key];
    if (Math.abs(pos.x - h.x) <= hitRadius && Math.abs(pos.y - h.y) <= hitRadius) {
      return key;
    }
  }
  return null;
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

function getResizeCursor(handle) {
  return handle === 'tl' || handle === 'br' ? 'nwse-resize' : 'nesw-resize';
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  const pos = getCanvasCoordinates(e);
  startX = pos.x;
  startY = pos.y;

  const hitHandle = findHitHandle(pos, e.pointerType);
  if (hitHandle) {
    const layer = textLayers[activeLayerIndex];
    const box = getLayerBox(layer);
    const anchors = {
      tl: { x: box.x + box.w, y: box.y + box.h },
      tr: { x: box.x, y: box.y + box.h },
      bl: { x: box.x + box.w, y: box.y },
      br: { x: box.x, y: box.y }
    };
    const anchor = anchors[hitHandle];
    const v0x = pos.x - anchor.x;
    const v0y = pos.y - anchor.y;
    resizeState = {
      layerIndex: activeLayerIndex,
      handle: hitHandle,
      anchorX: anchor.x,
      anchorY: anchor.y,
      origSize: layer.size,
      v0x,
      v0y,
      v0LenSq: Math.max(1e-6, v0x * v0x + v0y * v0y)
    };
    dragTarget = 'resize';
    isDragging = true;
    activePointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = getResizeCursor(hitHandle);
    return;
  }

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
    const hitHandle = findHitHandle(pos, e.pointerType);
    if (hitHandle) {
      canvas.style.cursor = getResizeCursor(hitHandle);
      return;
    }
    const hitIdx = findHitLayer(pos);
    canvas.style.cursor = hitIdx !== -1 ? 'move' : (img ? 'grab' : 'default');
    return;
  }
  if (e.pointerId !== activePointerId) return;

  if (dragTarget === 'resize' && resizeState) {
    const layer = textLayers[resizeState.layerIndex];
    const v1x = pos.x - resizeState.anchorX;
    const v1y = pos.y - resizeState.anchorY;
    const proj = (v1x * resizeState.v0x + v1y * resizeState.v0y) / resizeState.v0LenSq;
    const scale = Math.max(0.05, proj);
    const newSize = Math.round(Math.min(400, Math.max(10, resizeState.origSize * scale)));

    if (newSize !== layer.size) {
      layer.size = newSize;
      hasUserEditedTextSize = true;
      textSizeInput.value = String(newSize);
      const m = measureLayer(layer);
      const newBoxW = m.maxLineWidth + m.padding * 2;
      const newBoxH = m.totalHeight + m.padding * 2;

      let newBoxX = resizeState.anchorX;
      let newBoxY = resizeState.anchorY;
      if (resizeState.handle === 'tl' || resizeState.handle === 'bl') {
        newBoxX = resizeState.anchorX - newBoxW;
      }
      if (resizeState.handle === 'tl' || resizeState.handle === 'tr') {
        newBoxY = resizeState.anchorY - newBoxH;
      }
      layer.x = newBoxX + m.padding;
      layer.y = newBoxY + m.padding;
    }
    render();
    return;
  }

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
  resizeState = null;
  activePointerId = null;
  canvas.classList.remove('dragging');
  canvas.style.cursor = '';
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

  pwaHeadbarTitle.textContent = 'Aplikasi siap diunduh,';
  pwaHeadbarDesc.textContent = 'agar anda bisa mengaksesnya tanpa internet.';
  btnPwaAction.hidden = false;
  btnPwaAction.textContent = 'Unduh';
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
