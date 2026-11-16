// =====================================================================
//  TIMELESS STRIPS  -  photobooth app
//  Screens: Welcome -> Template -> Camera -> Editing -> Result (+ Gallery)
//  Built-in templates + templates uploaded from admin.html live in
//  templates-store.js
// =====================================================================

const STRIP_W = 600;   // 2in x 6in print ratio
const STRIP_H = 1800;

const DEFAULT_SLOTS = [0, 1, 2, 3].map((i) => ({
  x: 50, y: 50 + i * 430, w: 500, h: 380
}));

// Backup copy of the two built-in templates, used only if templates-store.js is missing,
// so the photobooth still works.
const FALLBACK_TEMPLATES = [
  {
    id: 'template1', name: 'Kiss Please', src: 'templates/template1.png', builtin: true,
    slots: [
      { x: 52, y: 75,   w: 483, h: 313 },
      { x: 58, y: 435,  w: 483, h: 313 },
      { x: 52, y: 801,  w: 483, h: 313 },
      { x: 52, y: 1172, w: 483, h: 313 }
    ]
  },
  {
    id: 'template2', name: 'Life in Frames', src: 'templates/template2.png', builtin: true,
    slots: [
      { x: 58, y: 75,   w: 483, h: 313 },
      { x: 58, y: 438,  w: 483, h: 313 },
      { x: 58, y: 801,  w: 483, h: 313 },
      { x: 58, y: 1164, w: 483, h: 313 }
    ]
  }
];

const STORE_OK = (typeof TemplateStore !== 'undefined' && typeof StripStore !== 'undefined');
const TEMPLATES = (typeof BUILTIN_TEMPLATES !== 'undefined') ? BUILTIN_TEMPLATES : FALLBACK_TEMPLATES;
let allTemplates = TEMPLATES.slice();
let templateCategories = (typeof BUILTIN_CATEGORIES !== 'undefined') ? BUILTIN_CATEGORIES.slice() : [];
let selectedTemplate = null;
let activeTemplateCategoryId = '';

// ===================== ELEMENTS =====================
const $ = (id) => document.getElementById(id);

const adminLink = $('admin-link');
const startBtn = $('start-btn');
const welcomeScreen = $('welcome-screen');
const templateScreen = $('template-screen');
const templateList = $('template-list');
const templateCategorySelect = $('template-category');
const templateConfirm = $('template-confirm');
const templatePreviewDialog = $('template-preview-dialog');
const templatePreviewTitle = $('template-preview-title');
const templatePreviewImage = $('template-preview-image');
const templateLabel = $('template-label');
const boothScreen = $('booth-screen');
const video = $('camera');
const stripBtn = $('strip-btn');
const changeTemplateBtn = $('change-template-btn');
const galleryBtn = $('gallery-btn');
const boothHomeBtn = $('booth-home-btn');
const canvas = $('canvas');
const countdownEl = $('countdown');
const flashEl = $('flash');
const mirrorBtn = $('mirror-btn');
const flashBtn = $('flash-btn');
const cameraFacingBtn = $('camera-facing-btn');
const cameraShotCount = $('camera-shot-count');
const cameraShotTotal = $('camera-shot-total');
const cameraShots = $('camera-shots');
const cameraShotProgress = $('camera-shot-progress');
const cameraShotMeter = $('camera-shot-meter');
const cameraShotMeterFill = $('camera-shot-meter-fill');
const backdropSelect = $('backdrop-select');
const backdropStatus = $('backdrop-status');
const gifStripStatus = $('gif-strip-status');
const finalGif = $('final-gif');
const gifDownloadBtn = $('gif-download-btn');
const gifShareBtn = $('gif-share-btn');
// pop animation every time the countdown number changes
new MutationObserver(() => {
  countdownEl.classList.remove('tick');
  if (countdownEl.textContent) { void countdownEl.offsetWidth; countdownEl.classList.add('tick'); }
}).observe(countdownEl, { childList: true, characterData: true, subtree: true });
const bgAnim = $('bg-anim');
const arCanvas = $('ar-canvas');
const arBar = $('ar-bar');
const arStatus = $('ar-status');
const editAutoCropBtn = $('edit-autocrop-btn');

const editScreen = $('edit-screen');
const editWrap = $('edit-wrap');
const editStage = $('edit-stage');
const editResetBtn = $('edit-reset-btn');
const editRetakeBtn = $('edit-retake-btn');
const editFinalizeBtn = $('edit-finalize-btn');
const filterListEl = $('filter-list');
const stickerListEl = $('sticker-list');

const resultScreen = $('result-screen');
const finalImg = $('final-strip');
const resultEmpty = $('result-empty');
const printBtn = $('print-btn');
const downloadBtn = $('download-btn');
const payFreeBadge = $('pay-free-badge');
const payDialog = $('pay-dialog');
const shareBtn = $('share-btn');
const qrBtn = $('qr-btn');
const editAgainBtn = $('edit-again-btn');
const newStripBtn = $('new-strip-btn');
const homeBtn = $('home-btn');
const galleryEl = $('gallery');


let cameraStarted = false;
let cameraRequestId = 0;
let cameraFacingMode = 'user';
let mirrorEnabled = true;
let flashEnabled = true;
let currentShotCount = 0;
let selectedBackdrop = 'none';
let segmentationMask = null;
let lastSegmentationTs = 0;
let motionFramesByShot = [];
let gifStripBlob = null;
let gifStripUrl = null;
let gifEncoderPromise = null;
let foregroundCanvas = null;
let foregroundMaskCanvas = null;

const BACKDROPS = {
  sunset: { top: '#ffbd91', bottom: '#bd84cf', glow: '#fff0b3' },
  blossom: { top: '#ffc8df', bottom: '#a9d9ce', glow: '#fff6ef' },
  ocean: { top: '#9fdded', bottom: '#8979c8', glow: '#e5fbff' },
  studio: { top: '#ffd0a8', bottom: '#ffa9c6', glow: '#fff3d1' }
};

function toast(msg) {
  const t = $('app-toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 3200);
}

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function currentSlots() {
  return (selectedTemplate && selectedTemplate.slots) || DEFAULT_SLOTS;
}

function blobToDataURL(blob) {
  return new Promise((resolve) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.readAsDataURL(blob);
  });
}

// ===================== 1. WELCOME =====================
startBtn.addEventListener('click', () => {
  adminLink.classList.add('hidden');
  welcomeScreen.classList.add('hidden');
  templateScreen.classList.remove('hidden');
  window.scrollTo(0, 0);
});

function showWelcomeScreen() {
  stopCamera();
  [templateScreen, boothScreen, editScreen, resultScreen].forEach((screen) => screen.classList.add('hidden'));
  welcomeScreen.classList.remove('hidden');
  document.body.classList.add('welcome-visible');
  window.dispatchEvent(new CustomEvent('booth-home'));
  window.scrollTo(0, 0);
}

boothHomeBtn.addEventListener('click', showWelcomeScreen);

function applyCameraMirror() {
  const transform = mirrorEnabled ? 'scaleX(-1)' : 'scaleX(1)';
  if (video) video.style.transform = transform;
  if (arCanvas) arCanvas.style.transform = transform;
}

function syncCameraTools() {
  if (!mirrorBtn || !flashBtn || !cameraFacingBtn) return;
  const selfie = cameraFacingMode === 'user';
  cameraFacingBtn.textContent = I18N.t(selfie ? 'camera.selfie' : 'camera.back');
  cameraFacingBtn.setAttribute('aria-label', I18N.t(selfie ? 'camera.switchBack' : 'camera.switchSelfie'));
  cameraFacingBtn.title = I18N.t('camera.switchHint');

  mirrorBtn.classList.toggle('is-on', mirrorEnabled);
  mirrorBtn.setAttribute('aria-pressed', String(mirrorEnabled));
  mirrorBtn.textContent = mirrorEnabled ? '↔ Mirror on' : '↔ Mirror off';

  flashBtn.classList.toggle('is-on', flashEnabled);
  flashBtn.setAttribute('aria-pressed', String(flashEnabled));
  flashBtn.textContent = flashEnabled ? '⚡ Flash on' : '⚡ Flash off';
}

function drawBackdrop(ctx, width, height) {
  const colors = BACKDROPS[selectedBackdrop];
  if (!colors) return;
  const gradient = ctx.createLinearGradient(0, 0, width * 0.12, height);
  gradient.addColorStop(0, colors.top);
  gradient.addColorStop(1, colors.bottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width * 0.76, height * 0.2, 0, width * 0.76, height * 0.2, width * 0.65);
  glow.addColorStop(0, colors.glow);
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.beginPath();
  ctx.ellipse(width * 0.18, height * 0.84, width * 0.52, height * 0.2, -0.12, 0, Math.PI * 2);
  ctx.fill();
}

function updateSegmentationMask(mask) {
  if (!mask || !mask.data || !mask.width || !mask.height) return;
  const maskCanvas = foregroundMaskCanvas || (foregroundMaskCanvas = document.createElement('canvas'));
  maskCanvas.width = mask.width;
  maskCanvas.height = mask.height;
  const maskCtx = maskCanvas.getContext('2d');
  const image = maskCtx.createImageData(mask.width, mask.height);
  const input = mask.data;
  const output = image.data;
  let confidentPixels = 0;
  for (let i = 0; i < input.length; i += 1) {
    const confidence = input[i] <= 1 ? input[i] : input[i] / 255;
    if (confidence >= 0.45) confidentPixels += 1;
    const alpha = clamp((confidence - 0.28) / 0.42, 0, 1);
    const offset = i * 4;
    output[offset] = 255;
    output[offset + 1] = 255;
    output[offset + 2] = 255;
    output[offset + 3] = Math.round(alpha * 255);
  }
  maskCtx.putImageData(image, 0, 0);
  segmentationMask = confidentPixels >= input.length * 0.002 ? maskCanvas : null;
}

function drawCameraScene(ctx, width, height, mirrorOutput) {
  const sourceWidth = video.videoWidth;
  const sourceHeight = video.videoHeight;
  if (!sourceWidth || !sourceHeight) return false;

  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.scale(width / sourceWidth, height / sourceHeight);
  if (mirrorOutput && mirrorEnabled) {
    ctx.translate(sourceWidth, 0);
    ctx.scale(-1, 1);
  }

  if (selectedBackdrop !== 'none' && segmentationMask) {
    drawBackdrop(ctx, sourceWidth, sourceHeight);
    const foreground = foregroundCanvas || (foregroundCanvas = document.createElement('canvas'));
    if (foreground.width !== sourceWidth || foreground.height !== sourceHeight) {
      foreground.width = sourceWidth;
      foreground.height = sourceHeight;
    }
    const foregroundCtx = foreground.getContext('2d');
    foregroundCtx.globalCompositeOperation = 'source-over';
    foregroundCtx.drawImage(video, 0, 0, sourceWidth, sourceHeight);
    foregroundCtx.globalCompositeOperation = 'destination-in';
    foregroundCtx.drawImage(segmentationMask, 0, 0, sourceWidth, sourceHeight);
    foregroundCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(foreground, 0, 0);
  } else {
    ctx.drawImage(video, 0, 0, sourceWidth, sourceHeight);
  }

  if (arFilter !== 'none' && arReady) drawArFaces(ctx, arFaces, arFilter);
  ctx.restore();
  return true;
}

async function selectBackdrop(backdrop) {
  selectedBackdrop = backdrop;
  segmentationMask = null;
  if (backdrop === 'none') {
    backdropStatus.textContent = 'Choose a backdrop to replace the background behind you.';
    return;
  }

  backdropStatus.textContent = 'Loading the background-removal model…';
  const ready = typeof FaceEngine !== 'undefined' && await FaceEngine.initSegmenter();
  if (!ready) {
    selectedBackdrop = 'none';
    backdropSelect.value = 'none';
    backdropStatus.textContent = 'Could not load background removal. Check your connection and try again.';
    toast('Background replacement could not start.');
    return;
  }
  lastSegmentationTs = 0;
  backdropStatus.textContent = 'Ready — stay in view for the backdrop to replace behind you.';
}

backdropSelect.addEventListener('change', () => {
  selectBackdrop(backdropSelect.value).catch((err) => {
    console.error('Could not activate background replacement:', err);
    selectedBackdrop = 'none';
    backdropSelect.value = 'none';
    backdropStatus.textContent = 'Background replacement failed. Choose a backdrop to retry.';
  });
});

function resetShotRail() {
  const total = currentSlots().length;
  currentShotCount = 0;
  if (cameraShotCount) cameraShotCount.textContent = String(currentShotCount);
  if (cameraShotTotal) cameraShotTotal.textContent = String(total);
  if (cameraShotMeter) {
    cameraShotMeter.setAttribute('aria-valuemax', String(total));
    cameraShotMeter.setAttribute('aria-valuenow', '0');
  }
  if (cameraShotMeterFill) cameraShotMeterFill.style.width = '0%';
  if (cameraShotProgress) cameraShotProgress.textContent = 'Your photos will appear here as you go.';
  if (!cameraShots) return;
  cameraShots.innerHTML = '';
  for (let i = 0; i < total; i += 1) {
    const li = document.createElement('li');
    li.className = 'camera-shot';
    if (i === 0) li.classList.add('active');
    li.innerHTML = `
      <div class="camera-shot-thumb">
        <span class="camera-shot-placeholder">📷</span>
      </div>
      <div class="camera-shot-meta">
        <span class="camera-shot-number">Shot ${i + 1}</span>
        <span class="camera-shot-status">Waiting…</span>
      </div>
    `;
    cameraShots.appendChild(li);
  }
}

function updateShotRail() {
  if (!cameraShots) return;
  const shots = [...cameraShots.children];
  shots.forEach((li, index) => {
    const isCaptured = index < currentShotCount;
    li.classList.toggle('captured', isCaptured);
    li.classList.toggle('active', index === currentShotCount && !isCaptured);
    const thumb = li.querySelector('.camera-shot-thumb');
    const status = li.querySelector('.camera-shot-status');
    const img = li.querySelector('img');
    const shot = li._shotData;
    if (shot && shot.dataUrl) {
      if (!img) {
        const newImg = document.createElement('img');
        newImg.src = shot.dataUrl;
        newImg.alt = 'Captured shot ' + (index + 1);
        thumb.innerHTML = '';
        thumb.appendChild(newImg);
      } else {
        img.src = shot.dataUrl;
      }
      li.classList.add('latest');
      if (status) status.textContent = 'Saved';
    } else {
      if (img) img.remove();
      if (thumb && !thumb.querySelector('.camera-shot-placeholder')) {
        thumb.innerHTML = '<span class="camera-shot-placeholder">📷</span>';
      }
      if (status) status.textContent = index === currentShotCount ? 'Ready' : 'Waiting…';
    }
  });
  if (cameraShotCount) cameraShotCount.textContent = String(currentShotCount);
  const total = currentSlots().length;
  if (cameraShotMeter) cameraShotMeter.setAttribute('aria-valuenow', String(currentShotCount));
  if (cameraShotMeterFill) cameraShotMeterFill.style.width =
    (total ? Math.round(currentShotCount / total * 100) : 0) + '%';
  if (cameraShotProgress) {
    cameraShotProgress.textContent = currentShotCount > 0
      ? currentShotCount === total
        ? 'All moments captured — time to edit.'
        : 'Your photos will appear here as you go.'
      : 'Your photos will appear here as you go.';
  }
  if (window.matchMedia('(max-width: 480px)').matches && currentShotCount < total) {
    const nextShot = shots[currentShotCount];
    if (nextShot) {
      cameraShots.scrollTo({
        left: cameraShots.scrollLeft +
          nextShot.getBoundingClientRect().left - cameraShots.getBoundingClientRect().left,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
      });
    }
  }
}

mirrorBtn?.addEventListener('click', () => {
  mirrorEnabled = !mirrorEnabled;
  applyCameraMirror();
  syncCameraTools();
});

flashBtn?.addEventListener('click', () => {
  flashEnabled = !flashEnabled;
  syncCameraTools();
  if (!flashEnabled) {
    flashEl.classList.remove('flash-on');
  }
});

cameraFacingBtn?.addEventListener('click', async () => {
  if (cameraFacingBtn.disabled) return;
  const previousMode = cameraFacingMode;
  const nextMode = previousMode === 'user' ? 'environment' : 'user';
  cameraFacingBtn.disabled = true;
  stopCamera();
  cameraFacingMode = nextMode;
  mirrorEnabled = nextMode === 'user';
  syncCameraTools();

  const started = await startCamera(nextMode, false);
  if (!started) {
    cameraFacingMode = previousMode;
    mirrorEnabled = previousMode === 'user';
    syncCameraTools();
    const restored = await startCamera(previousMode, false);
    toast(restored
      ? I18N.t('camera.switchFailed')
      : I18N.t('camera.switchAndRestoreFailed'));
  }
  cameraFacingBtn.disabled = false;
});

// ===================== TEMPLATE PICKER =====================
function getTemplateCategoryId(tpl) {
  if (templateCategories.some((category) => category.id === tpl.categoryId)) return tpl.categoryId;
  if (templateCategories.some((category) => category.id === DEFAULT_CATEGORY_ID)) return DEFAULT_CATEGORY_ID;
  return templateCategories[0]?.id || '';
}

function renderTemplateCategories() {
  templateCategorySelect.innerHTML = '';
  templateCategories.forEach((category) => {
    const option = document.createElement('option');
    option.value = category.id;
    option.textContent = (category.emoji ? category.emoji + ' ' : '') + category.name;
    templateCategorySelect.appendChild(option);
  });

  const activeCategoryExists = templateCategories.some((category) => category.id === activeTemplateCategoryId);
  if (!activeCategoryExists) {
    const selectedCategory = selectedTemplate && getTemplateCategoryId(selectedTemplate);
    const firstTemplateCategory = allTemplates.length ? getTemplateCategoryId(allTemplates[0]) : '';
    activeTemplateCategoryId = selectedCategory || firstTemplateCategory ||
      (templateCategories[0] && templateCategories[0].id) || '';
  }
  templateCategorySelect.value = activeTemplateCategoryId;
  templateCategorySelect.closest('.template-category-control').classList.toggle('hidden', !templateCategories.length);
}

function buildTemplateList() {
  templateList.innerHTML = '';

  if (!allTemplates.length) {
    templateList.innerHTML = '<p class="template-error">No templates yet. Add some in the Admin screen.</p>';
    return;
  }

  const visibleTemplates = activeTemplateCategoryId
    ? allTemplates.filter((tpl) => getTemplateCategoryId(tpl) === activeTemplateCategoryId)
    : allTemplates;
  if (!visibleTemplates.length) {
    templateList.innerHTML = '<p class="template-error">No templates in this category yet. Add one in the Admin screen.</p>';
    return;
  }

  visibleTemplates.forEach((tpl) => {
    const option = document.createElement('div');
    option.className = 'template-option';
    const card = document.createElement('button');
    card.className = 'template-card';
    card.type = 'button';

    const preview = document.createElement('img');
    preview.src = tpl.src;
    preview.alt = tpl.name;
    preview.classList.add('template-preview');
    preview.onerror = () => {
      option.remove();
      if (!templateList.querySelector('.template-card')) {
        templateList.innerHTML =
          '<p class="template-error">Templates not found. Check that the folder is named ' +
          '<b>templates</b> (lowercase) and sits next to index.html.</p>';
      }
    };

    const label = document.createElement('span');
    label.textContent = tpl.name;

    card.appendChild(preview);
    card.appendChild(label);

    if (selectedTemplate && selectedTemplate.id === tpl.id) card.classList.add('selected');

    card.addEventListener('click', () => {
      document.querySelectorAll('.template-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedTemplate = tpl;
      templateConfirm.disabled = false;
    });

    const previewButton = document.createElement('button');
    previewButton.className = 'template-preview-btn';
    previewButton.type = 'button';
    previewButton.textContent = I18N.t('tmpl.preview.button');
    previewButton.setAttribute('aria-label', I18N.t('tmpl.preview.aria', { name: tpl.name }));
    previewButton.addEventListener('click', () => {
      templatePreviewTitle.textContent = tpl.name;
      templatePreviewImage.src = tpl.src;
      templatePreviewImage.alt = tpl.name;
      templatePreviewDialog.showModal();
    });

    option.appendChild(card);
    option.appendChild(previewButton);
    templateList.appendChild(option);
  });
}
templateCategorySelect.addEventListener('change', () => {
  activeTemplateCategoryId = templateCategorySelect.value;
  if (selectedTemplate && getTemplateCategoryId(selectedTemplate) !== activeTemplateCategoryId) {
    selectedTemplate = null;
    templateConfirm.disabled = true;
  }
  buildTemplateList();
});
renderTemplateCategories();
buildTemplateList();

$('template-preview-close').addEventListener('click', () => templatePreviewDialog.close());
templatePreviewDialog.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    templatePreviewDialog.close();
  }
});
templatePreviewDialog.addEventListener('click', (event) => {
  if (event.target === templatePreviewDialog) templatePreviewDialog.close();
});

if (!STORE_OK) {
  templateScreen.querySelector('h1').insertAdjacentHTML('afterend',
    '<p class="template-error">⚠ <b>templates-store.js</b> was not found. ' +
    'Uploaded templates and the gallery are unavailable. Put that file in the same folder as index.html.</p>');
}

// Templates uploaded in the admin screen (saved in this browser)
async function refreshTemplates() {
  let custom = [];
  try {
    Fx.loading.show('load.templates', { delay: 350 });   // only appears if loading is slow
    custom = await TemplateStore.loadForApp();
  } catch (err) {
    console.warn('Custom templates not available:', err);
  } finally {
    Fx.loading.hide();
  }
  allTemplates = TEMPLATES.concat(custom);
  if (typeof CategoryStore !== 'undefined') {
    try {
      templateCategories = await CategoryStore.list();
    } catch (err) {
      console.error('Template categories could not be loaded:', err);
    }
  }
  renderTemplateCategories();

  if (selectedTemplate && !allTemplates.some((t) => t.id === selectedTemplate.id) &&
      !templateScreen.classList.contains('hidden')) {
    selectedTemplate = null;
    templateConfirm.disabled = true;
  }
  buildTemplateList();
}
if (STORE_OK) {
  refreshTemplates();
  TemplateStore.onChange(refreshTemplates); // live update when the admin saves
}

templateConfirm.addEventListener('click', () => {
  if (!selectedTemplate) return;

  templateScreen.classList.add('hidden');
  boothScreen.classList.remove('hidden');
  templateLabel.textContent = 'Template: ' + selectedTemplate.name;
  stripBtn.textContent = I18N.t('btn.capture', { n: currentSlots().length });
  window.scrollTo(0, 0);

  // a different template means the old edit no longer fits
  editState = null;
  stickers = [];
  currentStripId = null;
  resetShotRail();

  startCamera();
});

changeTemplateBtn.addEventListener('click', () => {
  bgAnim.classList.remove('off');
  boothScreen.classList.add('hidden');
  templateScreen.classList.remove('hidden');
  window.scrollTo(0, 0);
});

// ===================== 2. CAMERA =====================
async function startCamera(facingMode = cameraFacingMode, showError = true) {
  if (cameraStarted) return true;
  syncCameraTools();
  applyCameraMirror();
  const requestId = ++cameraRequestId;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facingMode } }
    });
    if (requestId !== cameraRequestId || boothScreen.classList.contains('hidden')) {
      stream.getTracks().forEach((track) => track.stop());
      return false;
    }
    video.srcObject = stream;
    cameraStarted = true;
    cameraFacingMode = facingMode;
    mirrorEnabled = facingMode === 'user';
    syncCameraTools();
    applyCameraMirror();
    startAr();
    return true;
  } catch (err) {
    if (requestId !== cameraRequestId) return false;
    console.error('Camera error:', err);
    if (showError) alert('Could not access camera: ' + err.message);
    return false;
  }
}

function stopCamera() {
  cameraRequestId += 1;
  const stream = video && video.srcObject;
  if (stream && typeof stream.getTracks === 'function') {
    stream.getTracks().forEach((track) => track.stop());
  }
  if (video) video.srcObject = null;
  cameraStarted = false;
}

stripBtn.addEventListener('click', () => {
  getAudioCtx(); // unlock sound (browsers need a click first)
  stripBtn.disabled = true;
  changeTemplateBtn.disabled = true;
  galleryBtn.disabled = true;
  boothHomeBtn.disabled = true;
  cameraFacingBtn.disabled = true;
  motionFramesByShot = [];
  resetGifStrip();
  resetShotRail();
  captureStrip(1, []);
});

function captureStrip(shotNumber, photos) {
  runCountdown(() => {
    capturePhotoSlot().then((result) => {
      photos.push(result.photo);
      motionFramesByShot.push(result.frames);
      const slotIndex = shotNumber - 1;
      const listItem = cameraShots?.children[slotIndex];
      if (listItem) {
        listItem._shotData = { dataUrl: result.photo };
        currentShotCount = shotNumber;
        listItem.classList.add('latest');
        updateShotRail();
      }

      if (shotNumber < currentSlots().length) {
        countdownEl.textContent = 'Next shot...';
        setTimeout(() => captureStrip(shotNumber + 1, photos), 1000);
      } else {
        countdownEl.textContent = '';
        boothHomeBtn.disabled = false;
        cameraFacingBtn.disabled = false;
        startEdit(photos);
      }
    }).catch((err) => {
      console.error('Could not capture photo slot:', err);
      countdownEl.textContent = '';
      boothHomeBtn.disabled = false;
      cameraFacingBtn.disabled = false;
      [stripBtn, changeTemplateBtn, galleryBtn].forEach((button) => { button.disabled = false; });
      toast('Could not capture the strip: ' + err.message);
    });
  });
}

const GIF_CAPTURE_WIDTH = 320;
const GIF_CAPTURE_FRAME_COUNT = 6;
const GIF_CAPTURE_INTERVAL = 100;

async function capturePhotoSlot() {
  if (!video.videoWidth || !video.videoHeight) throw new Error('The camera is not ready.');

  const frameWidth = Math.min(GIF_CAPTURE_WIDTH, video.videoWidth);
  const frameHeight = Math.max(1, Math.round(frameWidth * video.videoHeight / video.videoWidth));
  const frameCanvas = document.createElement('canvas');
  frameCanvas.width = frameWidth;
  frameCanvas.height = frameHeight;
  const frameCtx = frameCanvas.getContext('2d', { willReadFrequently: true });
  const frames = [];

  for (let i = 0; i < GIF_CAPTURE_FRAME_COUNT; i += 1) {
    if (i > 0) await wait(GIF_CAPTURE_INTERVAL);
    drawCameraScene(frameCtx, frameWidth, frameHeight, true);
    frames.push(frameCtx.getImageData(0, 0, frameWidth, frameHeight));
  }

  playShutter();
  triggerFlash();
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');
  drawCameraScene(ctx, canvas.width, canvas.height, true);
  return { photo: canvas.toDataURL('image/png'), frames };
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function loadGifEncoder() {
  if (!gifEncoderPromise) {
    gifEncoderPromise = import('https://cdn.jsdelivr.net/npm/gifenc@1.0.3/+esm')
      .catch((err) => {
        gifEncoderPromise = null;
        throw err;
      });
  }
  return gifEncoderPromise;
}

function resetGifStrip() {
  gifStripBlob = null;
  if (gifStripUrl) URL.revokeObjectURL(gifStripUrl);
  gifStripUrl = null;
  finalGif.removeAttribute('src');
  finalGif.classList.add('hidden');
  gifDownloadBtn.disabled = true;
  gifShareBtn.disabled = true;
  gifStripStatus.textContent = 'Your animated strip will appear here.';
}

async function composeGifStrip() {
  if (motionFramesByShot.length !== currentSlots().length ||
      motionFramesByShot.some((frames) => frames.length !== GIF_CAPTURE_FRAME_COUNT)) {
    throw new Error('Some motion frames are missing. Please retake the strip.');
  }

  const { GIFEncoder, quantize, applyPalette } = await loadGifEncoder();
  const slots = currentSlots();
  const hiRes = document.createElement('canvas');
  hiRes.width = STRIP_W;
  hiRes.height = STRIP_H;
  const hiCtx = hiRes.getContext('2d');
  const outputWidth = Math.round(STRIP_W * 0.4);
  const outputHeight = Math.round(outputWidth * STRIP_H / STRIP_W);
  const outputCanvas = document.createElement('canvas');
  outputCanvas.width = outputWidth;
  outputCanvas.height = outputHeight;
  const outputCtx = outputCanvas.getContext('2d', { willReadFrequently: true });
  const frameIndices = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1];
  const renderedFrames = [];
  const tpl = selectedTemplate;
  let templateImage = null;
  if (tpl.src) {
    try {
      templateImage = await loadImage(tpl.src);
    } catch (err) {
      console.error('Could not load template for animated strip:', err);
      throw new Error('Could not load the selected template for the GIF.');
    }
  }

  for (const frameIndex of frameIndices) {
    hiCtx.fillStyle = tpl.background || '#ffffff';
    hiCtx.fillRect(0, 0, STRIP_W, STRIP_H);

    slots.forEach((slot, slotIndex) => {
      const frame = motionFramesByShot[slotIndex][frameIndex];
      const frameCanvas = document.createElement('canvas');
      frameCanvas.width = frame.width;
      frameCanvas.height = frame.height;
      frameCanvas.getContext('2d').putImageData(frame, 0, 0);

      const animatedItem = {
        img: frameCanvas,
        box: editState[slotIndex].box
      };
      drawPhoto(hiCtx, animatedItem, slot);
    });

    if (templateImage) hiCtx.drawImage(templateImage, 0, 0, STRIP_W, STRIP_H);
    stickers.forEach((sticker) => {
      hiCtx.save();
      hiCtx.translate(sticker.x, sticker.y);
      hiCtx.rotate(sticker.rot);
      hiCtx.drawImage(sticker.img, -sticker.size / 2, -sticker.size / 2, sticker.size, sticker.size);
      hiCtx.restore();
    });

    outputCtx.clearRect(0, 0, outputWidth, outputHeight);
    outputCtx.drawImage(hiRes, 0, 0, outputWidth, outputHeight);
    renderedFrames.push(outputCtx.getImageData(0, 0, outputWidth, outputHeight));
  }

  const bytesPerFrame = outputWidth * outputHeight * 4;
  const paletteData = new Uint8Array(renderedFrames.length * bytesPerFrame);
  renderedFrames.forEach((frame, index) => paletteData.set(frame.data, index * bytesPerFrame));
  const palette = quantize(paletteData, 256);
  const encoder = GIFEncoder();
  renderedFrames.forEach((frame, index) => {
    encoder.writeFrame(applyPalette(frame.data, palette), outputWidth, outputHeight, index === 0
      ? { palette, delay: GIF_CAPTURE_INTERVAL, repeat: 0 }
      : { delay: GIF_CAPTURE_INTERVAL });
  });
  encoder.finish();
  return new Blob([encoder.bytes()], { type: 'image/gif' });
}

gifDownloadBtn.addEventListener('click', () => {
  if (gifStripBlob) saveWithEntitlement('gif', gifStripBlob, 'timeless-gif-strip-' + Date.now() + '.gif');
});

gifShareBtn.addEventListener('click', async () => {
  if (!gifStripBlob) return;
  const file = new File([gifStripBlob], 'timeless-gif-strip.gif', { type: 'image/gif' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'My Timeless GIF Strip' });
    } catch (err) {
      if (err && err.name !== 'AbortError') toast('Could not share the GIF: ' + err.message);
    }
  } else {
    saveWithEntitlement('gif', gifStripBlob, 'timeless-gif-strip-' + Date.now() + '.gif');
    toast('GIF sharing is not supported here, so the GIF was saved instead.');
  }
});


// ===================== AR FACE FILTERS (live) =====================
let arFilter = 'none';
let arReady = false;
let arFaces = [];
let arLoopOn = false;
let arLastTs = 0;

function buildArBar() {
  if (typeof AR_FILTERS === 'undefined') { arBar.classList.add('hidden'); return; }
  arBar.innerHTML = '';
  AR_FILTERS.forEach((f) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ar-chip' + (f.id === arFilter ? ' active' : '');
    b.innerHTML = '<span class="ar-ico">' + f.icon + '</span><span>' + f.name + '</span>';
    b.addEventListener('click', () => {
      arFilter = f.id;
      arBar.querySelectorAll('.ar-chip').forEach((c) => c.classList.toggle('active', c === b));
      if (f.id !== 'none' && !arReady) loadArEngine();
    });
    arBar.appendChild(b);
  });
}

function loadArEngine() {
  if (typeof FaceEngine === 'undefined' || arReady) return;
  arStatus.textContent = 'Loading face filters…';
  FaceEngine.initVideo().then((ok) => {
    arReady = ok;
    arStatus.textContent = ok ? '' : 'Face filters need an internet connection the first time.';
    if (ok) arLoop();
  });
}

function startAr() {
  buildArBar();
  if (typeof FaceEngine !== 'undefined') FaceEngine.preload();   // warm the models
  arLoop();
}

function arLoop() {
  if (arLoopOn) return;
  arLoopOn = true;
  const tick = () => {
    if (boothScreen.classList.contains('hidden') || !video.videoWidth) {
      if (!boothScreen.classList.contains('hidden')) { requestAnimationFrame(tick); return; }
      arLoopOn = false;           // resumed when the booth is shown again
      return;
    }
    const vw = video.videoWidth, vh = video.videoHeight;
    if (arCanvas.width !== vw || arCanvas.height !== vh) { arCanvas.width = vw; arCanvas.height = vh; }
    const now = performance.now();
    if (selectedBackdrop !== 'none' && now - lastSegmentationTs > 66) {
      const mask = FaceEngine.segmentVideo(video, now);
      if (mask) updateSegmentationMask(mask);
      lastSegmentationTs = now;
    }
    if (arFilter !== 'none' && arReady) {
      if (now - arLastTs > 33 && now > arLastTs) {       // ~30 fps detection
        const f = FaceEngine.detectVideo(video, now);
        if (f) arFaces = f;
        arLastTs = now;
      }
      arFaces = FaceEngine.step();           // smooth gliding every frame
      drawArFaces(ctx, arFaces, arFilter);
    } else if (arReady && arFaces.length) {
      FaceEngine.reset(); arFaces = [];      // filter off: forget old positions
    }
    const ctx = arCanvas.getContext('2d');
    drawCameraScene(ctx, vw, vh, false);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// resume the loop whenever the booth screen is shown again
new MutationObserver(() => {
  if (!boothScreen.classList.contains('hidden') && cameraStarted) arLoop();
}).observe(boothScreen, { attributes: true, attributeFilter: ['class'] });

function runCountdown(callback) {
  let count = 3;
  countdownEl.textContent = count;

  const timer = setInterval(() => {
    count--;
    if (count > 0) {
      countdownEl.textContent = count;
    } else {
      clearInterval(timer);
      countdownEl.textContent = '';
      callback();
    }
  }, 1000);
}

// ===================== 3. EDITING =====================
let editState = null;   // [{ img, r, minW, maxW, box:{x,y,w,h} }]  (box is relative to its slot)
let editScale = 0.4;    // on-screen scale of the 600x1800 stage
let selectedSlot = 0;
let editEls = null;
let handleDrag = null;

// ---------- Filters ----------
const FILTERS = [
  { id: 'none',    name: 'Original', ops: [] },
  { id: 'bw',      name: 'B&W',      ops: [['grayscale', 1], ['contrast', 1.15]] },
  { id: 'sepia',   name: 'Sepia',    ops: [['sepia', 0.85], ['contrast', 1.05]] },
  { id: 'warm',    name: 'Warm',     ops: [['sepia', 0.3], ['saturate', 1.35], ['brightness', 1.05]] },
  { id: 'vivid',   name: 'Vivid',    ops: [['saturate', 1.6], ['contrast', 1.1]] },
  { id: 'vintage', name: 'Vintage',  ops: [['sepia', 0.45], ['contrast', 0.9], ['brightness', 1.05], ['saturate', 1.2]] },
  { id: 'soft',    name: 'Soft',     ops: [['contrast', 0.9], ['brightness', 1.08], ['saturate', 1.1]] }
];
let currentFilter = FILTERS[0];

function filterCss(f) {
  return f.ops.length ? f.ops.map(([n, v]) => n + '(' + v + ')').join(' ') : 'none';
}

// Does this browser support ctx.filter? (Safari older than 18 does not)
const canvasFilterSupported = (() => {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const x = c.getContext('2d');
    x.filter = 'invert(1)';
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 1, 1);
    return x.getImageData(0, 0, 1, 1).data[0] < 10;
  } catch (e) { return false; }
})();

// Pixel version of the same filters (used only when ctx.filter is missing)
function applyOpsToImageData(imgData, ops) {
  const d = imgData.data;
  const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
  const steps = ops.map(([name, v]) => {
    if (name === 'grayscale' || name === 'sepia' || name === 'saturate') {
      let m;
      if (name === 'grayscale') {
        const a = 1 - v;
        m = [0.2126 + 0.7874 * a, 0.7152 - 0.7152 * a, 0.0722 - 0.0722 * a,
             0.2126 - 0.2126 * a, 0.7152 + 0.2848 * a, 0.0722 - 0.0722 * a,
             0.2126 - 0.2126 * a, 0.7152 - 0.7152 * a, 0.0722 + 0.9278 * a];
      } else if (name === 'sepia') {
        const a = 1 - v;
        m = [0.393 + 0.607 * a, 0.769 - 0.769 * a, 0.189 - 0.189 * a,
             0.349 - 0.349 * a, 0.686 + 0.314 * a, 0.168 - 0.168 * a,
             0.272 - 0.272 * a, 0.534 - 0.534 * a, 0.131 + 0.869 * a];
      } else {
        m = [0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v,
             0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v,
             0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v];
      }
      return (px) => {
        const [r, g, b] = px;
        px[0] = clamp255(m[0] * r + m[1] * g + m[2] * b);
        px[1] = clamp255(m[3] * r + m[4] * g + m[5] * b);
        px[2] = clamp255(m[6] * r + m[7] * g + m[8] * b);
      };
    }
    if (name === 'contrast') {
      return (px) => { for (let k = 0; k < 3; k++) px[k] = clamp255((px[k] - 127.5) * v + 127.5); };
    }
    // brightness
    return (px) => { for (let k = 0; k < 3; k++) px[k] = clamp255(px[k] * v); };
  });

  const px = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) {
    px[0] = d[i]; px[1] = d[i + 1]; px[2] = d[i + 2];
    for (const s of steps) s(px);
    d[i] = px[0]; d[i + 1] = px[1]; d[i + 2] = px[2];
  }
}

function buildFilterList() {
  filterListEl.innerHTML = '';
  FILTERS.forEach((f) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (f.id === currentFilter.id ? ' active' : '');
    b.dataset.id = f.id;

    const im = document.createElement('img');
    if (editState && editState[0]) im.src = editState[0].img.src;
    im.style.filter = filterCss(f);
    im.alt = '';
    const sp = document.createElement('span');
    sp.textContent = f.name;
    b.append(im, sp);

    b.addEventListener('click', () => {
      currentFilter = f;
      applyFilterToEditor();
      filterListEl.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === b));
    });
    filterListEl.appendChild(b);
  });
}

function applyFilterToEditor() {
  if (!editEls) return;
  const css = filterCss(currentFilter);
  editEls.slots.forEach(({ img }) => { img.style.filter = css; });
}

// ---------- Photos inside their windows ----------
function makeEditItem(img, slot) {
  const r = img.naturalWidth / img.naturalHeight;
  const minW = Math.max(slot.w, slot.h * r);
  const w = minW;
  const h = w / r;
  return {
    img, r, minW, maxW: minW * 4,
    box: { x: (slot.w - w) / 2, y: (slot.h - h) / 2, w, h }
  };
}

function clampBox(item, slot) {
  item.box.x = Math.min(0, Math.max(slot.w - item.box.w, item.box.x));
  item.box.y = Math.min(0, Math.max(slot.h - item.box.h, item.box.y));
}

function applyBox(i) {
  const b = editState[i].box;
  const s = editEls.slots[i].img.style;
  s.left = b.x + 'px';
  s.top = b.y + 'px';
  s.width = b.w + 'px';
  s.height = b.h + 'px';
}

// Zoom photo i by factor f, keeping the point (cx, cy) (slot coords) fixed
function zoomAt(i, f, cx, cy) {
  const item = editState[i];
  const slot = currentSlots()[i];
  const newW = Math.min(item.maxW, Math.max(item.minW, item.box.w * f));
  const f2 = newW / item.box.w;
  item.box.x = cx - (cx - item.box.x) * f2;
  item.box.y = cy - (cy - item.box.y) * f2;
  item.box.w = newW;
  item.box.h = newW / item.r;
  clampBox(item, slot);
  applyBox(i);
}

function startEdit(photos) {
  Promise.all(photos.map(loadImage)).then((imgs) => {
    const slots = currentSlots();
    editState = imgs.map((img, i) => makeEditItem(img, slots[i]));
    stickers = [];
    selectedSticker = null;
    currentFilter = FILTERS[0];
    currentStripId = null;
    selectedSlot = 0;

    boothScreen.classList.add('hidden');
    editScreen.classList.remove('hidden');
    buildFilterList();
    renderEditor();

    stripBtn.disabled = false;
    changeTemplateBtn.disabled = false;
    galleryBtn.disabled = false;
  });
}

function renderEditor() {
  const tpl = selectedTemplate;
  const slots = currentSlots();

  editStage.innerHTML = '';
  editStage.classList.remove('sticker-mode');
  editStage.style.background = tpl.background || '#ffffff';
  editEls = { slots: [], frame: null, handles: [], stickerEls: new Map(), stkCtl: null };

  // Photo windows
  slots.forEach((slot, i) => {
    const el = document.createElement('div');
    el.className = 'edit-slot';
    el.style.left = slot.x + 'px';
    el.style.top = slot.y + 'px';
    el.style.width = slot.w + 'px';
    el.style.height = slot.h + 'px';

    const img = document.createElement('img');
    img.src = editState[i].img.src;
    img.draggable = false;
    el.appendChild(img);

    editStage.appendChild(el);
    editEls.slots.push({ el, img });
    applyBox(i);
    attachSlotEvents(i);
  });
  applyFilterToEditor();

  // Template frame on top of photos
  if (tpl.src) {
    const t = document.createElement('img');
    t.src = tpl.src;
    t.className = 'edit-template';
    t.draggable = false;
    editStage.appendChild(t);
  }

  // Selection frame + corner handles for the selected photo
  const frame = document.createElement('div');
  frame.className = 'edit-frame';
  editStage.appendChild(frame);
  editEls.frame = frame;

  ['nw', 'ne', 'sw', 'se'].forEach((corner) => {
    const hnd = document.createElement('div');
    hnd.className = 'edit-handle ' + corner;
    editStage.appendChild(hnd);
    editEls.handles.push({ corner, el: hnd });
    attachHandleEvents(hnd);
  });

  // Stickers (always above the template)
  stickers.forEach(createStickerEl);
  createStickerControls();

  layoutEditor();
}

function layoutEditor() {
  if (!editEls) return;
  const byHeight = Math.min(0.6, Math.max(0.3, (window.innerHeight - 260) / STRIP_H));
  editScale = Math.min(byHeight, (window.innerWidth - 30) / STRIP_W);

  editWrap.style.width = STRIP_W * editScale + 'px';
  editWrap.style.height = STRIP_H * editScale + 'px';
  editStage.style.transform = 'scale(' + editScale + ')';
  editStage.style.setProperty('--hs', 30 / editScale + 'px');
  editStage.style.setProperty('--bw', 3 / editScale + 'px');

  positionSlotControls();
}

function positionSlotControls() {
  const slot = currentSlots()[selectedSlot];
  const hs = 30 / editScale;
  const inset = hs * 0.8;

  const f = editEls.frame.style;
  f.left = slot.x + 'px';
  f.top = slot.y + 'px';
  f.width = slot.w + 'px';
  f.height = slot.h + 'px';

  editEls.handles.forEach(({ corner, el }) => {
    const cx = corner.includes('w') ? slot.x + inset : slot.x + slot.w - inset;
    const cy = corner.includes('n') ? slot.y + inset : slot.y + slot.h - inset;
    el.style.left = cx - hs / 2 + 'px';
    el.style.top = cy - hs / 2 + 'px';
  });
}

function selectSlot(i) {
  selectedSlot = i;
  selectedSticker = null;
  updateStickerControls();
  positionSlotControls();
}

function attachSlotEvents(i) {
  const { el } = editEls.slots[i];
  const pointers = new Map();
  let drag = null;
  let pinch = null;

  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    selectSlot(i);
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const item = editState[i];
    if (pointers.size === 1) {
      drag = { sx: e.clientX, sy: e.clientY, bx: item.box.x, by: item.box.y };
      pinch = null;
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, w: item.box.w };
      drag = null;
    }
    el.classList.add('dragging');
  });

  el.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const item = editState[i];
    const slot = currentSlots()[i];

    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const rect = el.getBoundingClientRect();
      const mx = ((a.x + b.x) / 2 - rect.left) / editScale;
      const my = ((a.y + b.y) / 2 - rect.top) / editScale;
      zoomAt(i, (pinch.w * d / pinch.dist) / item.box.w, mx, my);
    } else if (drag) {
      item.box.x = drag.bx + (e.clientX - drag.sx) / editScale;
      item.box.y = drag.by + (e.clientY - drag.sy) / editScale;
      clampBox(item, slot);
      applyBox(i);
    }
  });

  const end = (e) => {
    pointers.delete(e.pointerId);
    const item = editState[i];
    if (pointers.size === 1) {
      const p = [...pointers.values()][0];
      drag = { sx: p.x, sy: p.y, bx: item.box.x, by: item.box.y };
      pinch = null;
    } else if (pointers.size === 0) {
      drag = null;
      pinch = null;
      el.classList.remove('dragging');
    }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  // Mouse wheel zoom (desktop)
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    selectSlot(i);
    const rect = el.getBoundingClientRect();
    const cx = (e.clientX - rect.left) / editScale;
    const cy = (e.clientY - rect.top) / editScale;
    zoomAt(i, e.deltaY < 0 ? 1.08 : 1 / 1.08, cx, cy);
  }, { passive: false });
}

function attachHandleEvents(hnd) {
  hnd.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    hnd.setPointerCapture(e.pointerId);

    const i = selectedSlot;
    const slot = currentSlots()[i];
    const rect = editStage.getBoundingClientRect();
    const cx = rect.left + (slot.x + slot.w / 2) * editScale;
    const cy = rect.top + (slot.y + slot.h / 2) * editScale;

    handleDrag = {
      i, cx, cy, pid: e.pointerId,
      startDist: Math.hypot(e.clientX - cx, e.clientY - cy) || 1,
      startW: editState[i].box.w
    };
  });

  hnd.addEventListener('pointermove', (e) => {
    if (!handleDrag || e.pointerId !== handleDrag.pid) return;
    const { i, cx, cy, startDist, startW } = handleDrag;
    const slot = currentSlots()[i];
    const d = Math.hypot(e.clientX - cx, e.clientY - cy);
    zoomAt(i, (startW * d / startDist) / editState[i].box.w, slot.w / 2, slot.h / 2);
  });

  const end = () => { handleDrag = null; };
  hnd.addEventListener('pointerup', end);
  hnd.addEventListener('pointercancel', end);
}

// ---------- Stickers ----------
const EMOJI_STICKERS = ['❤️', '💖', '⭐', '✨', '😎', '🥰', '😂', '😜', '🎀', '🌸', '🦋', '🔥',
                        '👑', '🎉', '💫', '🌈', '🍓', '☁️', '🌙', '🤍'];
let stickers = [];          // [{ id, img, x, y, size, rot }]  x,y = centre on the strip
let selectedSticker = null;
let stickerCounter = 0;
const emojiCache = {};

async function emojiToImage(emoji) {
  if (emojiCache[emoji]) return emojiCache[emoji];
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.font = '200px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(emoji, 128, 140);
  const img = await loadImage(c.toDataURL('image/png'));
  emojiCache[emoji] = img;
  return img;
}

function buildStickerPalette() {
  stickerListEl.innerHTML = '';
  EMOJI_STICKERS.forEach((em) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'stk-btn';
    b.textContent = em;
    b.addEventListener('click', async () => addSticker(await emojiToImage(em)));
    stickerListEl.appendChild(b);
  });

  if (typeof ICONS !== 'undefined') {
    Object.keys(ICONS).forEach((k) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'stk-btn';
      const im = document.createElement('img');
      im.src = ICONS[k];
      im.alt = '';
      b.appendChild(im);
      b.addEventListener('click', async () => addSticker(await loadImage(ICONS[k])));
      stickerListEl.appendChild(b);
    });
  }
}

function addSticker(img) {
  if (!editEls) return;
  if (stickers.length >= 30) { toast('Maximum 30 stickers.'); return; }
  const slot = currentSlots()[selectedSlot] || { x: 0, y: 0, w: STRIP_W, h: STRIP_H };
  const st = {
    id: ++stickerCounter, img,
    x: slot.x + slot.w / 2, y: slot.y + slot.h / 2,
    size: 140, rot: 0
  };
  stickers.push(st);
  createStickerEl(st);
  selectSticker(st.id);
}

function placeSticker(el, st) {
  el.style.left = st.x - st.size / 2 + 'px';
  el.style.top = st.y - st.size / 2 + 'px';
  el.style.width = st.size + 'px';
  el.style.height = st.size + 'px';
  el.style.transform = 'rotate(' + st.rot + 'rad)';
}

function createStickerEl(st) {
  const el = document.createElement('img');
  el.className = 'edit-sticker';
  el.src = st.img.src;
  el.draggable = false;
  placeSticker(el, st);
  editStage.appendChild(el);
  editEls.stickerEls.set(st.id, el);

  let drag = null;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    selectSticker(st.id);
    el.setPointerCapture(e.pointerId);
    drag = { sx: e.clientX, sy: e.clientY, x: st.x, y: st.y };
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag) return;
    st.x = clamp(drag.x + (e.clientX - drag.sx) / editScale, 0, STRIP_W);
    st.y = clamp(drag.y + (e.clientY - drag.sy) / editScale, 0, STRIP_H);
    placeSticker(el, st);
    updateStickerControls();
  });
  const end = () => { drag = null; };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

function createStickerControls() {
  const ctl = document.createElement('div');
  ctl.className = 'stk-ctl';
  ctl.style.display = 'none';

  const del = document.createElement('div');
  del.className = 'stk-del';
  del.textContent = '✕';
  del.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    removeSelectedSticker();
  });

  const hnd = document.createElement('div');
  hnd.className = 'stk-handle';
  let g = null;
  hnd.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const st = stickers.find((s) => s.id === selectedSticker);
    if (!st) return;
    hnd.setPointerCapture(e.pointerId);
    const rect = editStage.getBoundingClientRect();
    const cx = rect.left + st.x * editScale;
    const cy = rect.top + st.y * editScale;
    g = {
      st, cx, cy,
      a0: Math.atan2(e.clientY - cy, e.clientX - cx),
      d0: Math.hypot(e.clientX - cx, e.clientY - cy) || 1,
      size0: st.size, rot0: st.rot
    };
  });
  hnd.addEventListener('pointermove', (e) => {
    if (!g) return;
    const a = Math.atan2(e.clientY - g.cy, e.clientX - g.cx);
    const d = Math.hypot(e.clientX - g.cx, e.clientY - g.cy);
    g.st.size = clamp(g.size0 * d / g.d0, 40, 560);
    g.st.rot = g.rot0 + (a - g.a0);
    placeSticker(editEls.stickerEls.get(g.st.id), g.st);
    updateStickerControls();
  });
  const end = () => { g = null; };
  hnd.addEventListener('pointerup', end);
  hnd.addEventListener('pointercancel', end);

  ctl.append(del, hnd);
  editStage.appendChild(ctl);
  editEls.stkCtl = ctl;
}

function selectSticker(id) {
  selectedSticker = id;
  updateStickerControls();
}

function updateStickerControls() {
  if (!editEls || !editEls.stkCtl) return;
  const ctl = editEls.stkCtl;
  const st = stickers.find((s) => s.id === selectedSticker);
  if (!st) {
    ctl.style.display = 'none';
    editStage.classList.remove('sticker-mode');
    return;
  }
  editStage.classList.add('sticker-mode');
  ctl.style.display = 'block';
  placeSticker(ctl, st);
}

function removeSelectedSticker() {
  const idx = stickers.findIndex((s) => s.id === selectedSticker);
  if (idx < 0) return;
  const el = editEls.stickerEls.get(stickers[idx].id);
  if (el) el.remove();
  editEls.stickerEls.delete(stickers[idx].id);
  stickers.splice(idx, 1);
  selectedSticker = null;
  updateStickerControls();
}

// click on empty stage / press Delete
editStage.addEventListener('pointerdown', (e) => {
  if (e.target === editStage) { selectedSticker = null; updateStickerControls(); }
});
document.addEventListener('keydown', (e) => {
  if (editScreen.classList.contains('hidden')) return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && selectedSticker !== null) {
    e.preventDefault();
    removeSelectedSticker();
  }
});

window.addEventListener('resize', () => {
  if (!editScreen.classList.contains('hidden')) layoutEditor();
});


// ===================== AI AUTO-CROP =====================
// Detect faces in every photo, then centre and zoom each photo on its faces.
async function autoAlign() {
  if (typeof FaceEngine === 'undefined' || !editState) return;
  editAutoCropBtn.disabled = true;
  const old = editAutoCropBtn.textContent;
  editAutoCropBtn.textContent = '⏳ Finding faces…';
  try {
    const slots = currentSlots();
    let found = 0, unavailable = false;
    for (let i = 0; i < editState.length; i++) {
      const item = editState[i], slot = slots[i];
      const faces = await FaceEngine.detectImage(item.img);
      if (faces === null) { unavailable = true; break; }
      if (!faces.length) continue;
      found++;
      const nw = item.img.naturalWidth, nh = item.img.naturalHeight;
      // bounding rectangle of all faces (natural image pixels), padded
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      faces.forEach((f) => {
        x0 = Math.min(x0, f.box.x); y0 = Math.min(y0, f.box.y);
        x1 = Math.max(x1, f.box.x + f.box.w); y1 = Math.max(y1, f.box.y + f.box.h);
      });
      const padX = (x1 - x0) * 0.9, padTop = (y1 - y0) * 0.9, padBot = (y1 - y0) * 0.6;
      x0 -= padX; x1 += padX; y0 -= padTop; y1 += padBot;
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const rw = Math.max(1, x1 - x0), rh = Math.max(1, y1 - y0);
      // scale so the padded face region just fits inside the slot
      const scale = Math.min(slot.w / rw, slot.h / rh);       // slot px per image px
      let w = nw * scale;
      w = Math.min(item.maxW, Math.max(item.minW, w));
      const k = w / nw;
      item.box.w = w;
      item.box.h = nh * k;
      item.box.x = slot.w / 2 - cx * k;
      item.box.y = slot.h / 2 - cy * k;
      clampBox(item, slot);
      applyBox(i);
    }
    if (unavailable) toast('Face detection needs internet the first time.');
    else toast(found ? 'Aligned faces in ' + found + ' of ' + editState.length + ' photos ✨'
                     : 'No faces found.');
  } finally {
    editAutoCropBtn.disabled = false;
    editAutoCropBtn.textContent = old;
  }
}
editAutoCropBtn.addEventListener('click', autoAlign);

// ---------- Edit screen buttons ----------
editResetBtn.addEventListener('click', () => {
  const slots = currentSlots();
  editState = editState.map((it, i) => makeEditItem(it.img, slots[i]));
  stickers = [];
  selectedSticker = null;
  currentFilter = FILTERS[0];
  buildFilterList();
  renderEditor();
});

editRetakeBtn.addEventListener('click', () => {
  editState = null;
  stickers = [];
  currentStripId = null;
  editScreen.classList.add('hidden');
  boothScreen.classList.remove('hidden');
});

editFinalizeBtn.addEventListener('click', async () => {
  editFinalizeBtn.disabled = true;
  Fx.loading.show();
  try {
    const blob = await composeStrip();
    resetGifStrip();
    gifStripStatus.textContent = 'Building your animated strip…';
    try {
      gifStripBlob = await composeGifStrip();
      gifStripUrl = URL.createObjectURL(gifStripBlob);
      finalGif.src = gifStripUrl;
      finalGif.classList.remove('hidden');
      gifDownloadBtn.disabled = false;
      gifShareBtn.disabled = false;
      gifStripStatus.textContent = 'Every photo is animated together in a looping boomerang.';
    } catch (gifError) {
      console.error('Could not build animated strip:', gifError);
      gifStripStatus.textContent = 'The photo strip is ready, but its GIF could not be created. Retake the strip or try again.';
      toast('Photo strip saved; GIF creation failed: ' + gifError.message);
    }

    if (!currentStripId) currentStripId = 'strip-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    try {
      await StripStore.save({
        id: currentStripId, blob,
        templateName: selectedTemplate.name, createdAt: Date.now()
      });
    } catch (err) {
      console.warn('Could not save to gallery:', err);
    }
    editScreen.classList.add('hidden');
    resultScreen.classList.remove('hidden');
    showStrip(blob, false);
    renderGallery();
    Fx.confetti();                                   // celebrate the finished strip
    if (printAutoEl.checked) printStrip(blob).catch((e) => console.warn('Auto-print failed:', e));
  } catch (err) {
    console.error(err);
    toast('Something went wrong while building the strip.');
  } finally {
    Fx.loading.hide();
    editFinalizeBtn.disabled = false;
  }
});

// ===================== COMPOSE FINAL STRIP =====================
function drawPhoto(ctx, it, slot) {
  const hasFilter = currentFilter.ops.length > 0;

  if (!hasFilter || canvasFilterSupported) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(slot.x, slot.y, slot.w, slot.h);
    ctx.clip();
    if (hasFilter) ctx.filter = filterCss(currentFilter);
    ctx.drawImage(it.img, slot.x + it.box.x, slot.y + it.box.y, it.box.w, it.box.h);
    ctx.restore();
    return;
  }

  // Fallback: filter the pixels by hand, then paste into the strip
  const off = document.createElement('canvas');
  off.width = Math.round(slot.w);
  off.height = Math.round(slot.h);
  const octx = off.getContext('2d');
  octx.drawImage(it.img, it.box.x, it.box.y, it.box.w, it.box.h);
  const data = octx.getImageData(0, 0, off.width, off.height);
  applyOpsToImageData(data, currentFilter.ops);
  octx.putImageData(data, 0, 0);
  ctx.drawImage(off, slot.x, slot.y, slot.w, slot.h);
}

async function composeStrip() {
  const tpl = selectedTemplate;
  const slots = currentSlots();

  const out = document.createElement('canvas');
  out.width = STRIP_W;
  out.height = STRIP_H;
  const ctx = out.getContext('2d');

  // Background
  ctx.fillStyle = tpl.background || '#ffffff';
  ctx.fillRect(0, 0, STRIP_W, STRIP_H);

  // Photos (clipped to their windows) with the chosen filter
  slots.forEach((slot, i) => drawPhoto(ctx, editState[i], slot));

  // Template frame on top
  if (tpl.src) {
    try {
      const frame = await loadImage(tpl.src);
      ctx.drawImage(frame, 0, 0, STRIP_W, STRIP_H);
    } catch (err) {
      console.error('Could not load template:', err);
    }
  }

  // Stickers on top of everything
  stickers.forEach((st) => {
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.rotate(st.rot);
    ctx.drawImage(st.img, -st.size / 2, -st.size / 2, st.size, st.size);
    ctx.restore();
  });

  return new Promise((resolve) => out.toBlob(resolve, 'image/png'));
}

// ===================== 4. RESULT + GALLERY =====================
let currentBlob = null;
let currentUrl = null;
let currentStripId = null;
let viewingPast = false;
let galleryUrls = [];

function showStrip(blob, isPast) {
  if (currentUrl) URL.revokeObjectURL(currentUrl);
  currentBlob = blob;
  viewingPast = isPast;
  if (isPast) {
    resetGifStrip();
    gifStripStatus.textContent = 'GIFs are created with new captures and are not stored in the past-strip gallery.';
  }

  const has = !!blob;
  finalImg.classList.toggle('hidden', !has);
  resultEmpty.classList.toggle('hidden', has);
  [printBtn, downloadBtn, shareBtn, qrBtn].forEach((b) => { b.disabled = !has; });
  // "Edit Again" only for the strip that was just made in this session
  editAgainBtn.classList.toggle('hidden', !(has && !isPast && editState));

  if (has) {
    currentUrl = URL.createObjectURL(blob);
    finalImg.src = currentUrl;
  } else {
    currentUrl = null;
    finalImg.removeAttribute('src');
  }
  refreshPayBadge();
}

async function renderGallery() {
  galleryUrls.forEach((u) => URL.revokeObjectURL(u));
  galleryUrls = [];
  galleryEl.innerHTML = '';

  let recs = [];
  try {
    recs = (await StripStore.list()).reverse(); // newest first
  } catch (err) {
    console.warn('Gallery not available:', err);
  }

  if (!recs.length) {
    galleryEl.innerHTML = '<p class="muted">Your finished strips will show up here.</p>';
    return;
  }

  recs.forEach((r) => {
    const url = URL.createObjectURL(r.blob);
    galleryUrls.push(url);

    const card = document.createElement('div');
    card.className = 'g-card';

    const im = document.createElement('img');
    im.src = url;
    im.alt = 'Past strip';
    im.title = 'Click to view';
    im.addEventListener('click', () => {
      showStrip(r.blob, true);
      resultScreen.scrollIntoView({ behavior: 'smooth' });
    });

    const meta = document.createElement('div');
    meta.className = 'g-meta';
    meta.textContent = (r.templateName || 'Strip') + ' · ' +
      new Date(r.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'g-del';
    del.textContent = '🗑 Delete';
    del.addEventListener('click', async () => {
      if (!confirm('Delete this strip from the gallery?')) return;
      await StripStore.remove(r.id);
      if (r.id === currentStripId) currentStripId = null;
      await renderGallery();
    });

    card.append(im, meta, del);
    galleryEl.appendChild(card);
  });
}

// ===================== PRINT =====================
const printLayoutEl = $('print-layout');
const printCopiesEl = $('print-copies');
const printAutoEl = $('print-auto');

(function loadPrintPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem('ts-print') || '{}');
    if (p.layout) printLayoutEl.value = p.layout;
    if (p.copies) printCopiesEl.value = p.copies;
    printAutoEl.checked = !!p.auto;
  } catch (e) {}
  const save = () => {
    try {
      localStorage.setItem('ts-print', JSON.stringify({
        layout: printLayoutEl.value, copies: printCopiesEl.value, auto: printAutoEl.checked
      }));
    } catch (e) {}
  };
  [printLayoutEl, printCopiesEl, printAutoEl].forEach((el) => el.addEventListener('change', save));
})();

// Prints through a hidden iframe so no pop-up is needed (and kiosk-printing works).
async function printStrip(blob) {
  if (!blob) return;
  const dataUrl = await blobToDataURL(blob);
  const copies = Math.max(1, Math.min(10, parseInt(printCopiesEl.value, 10) || 1));
  const twoUp = printLayoutEl.value === 'twoup';
  // 2-up: one 4x6 sheet holds two 2x6 strips (cut in the middle); copies = sheets
  const sheets = twoUp ? copies : 1;
  const page = twoUp ? '4in 6in' : '2in 6in';
  const imgs = (twoUp ? 2 : 1);

  let html = '<!doctype html><html><head><meta charset="utf-8"><title>Photo strip</title><style>' +
    '@page{size:' + page + ';margin:0}' +
    'html,body{margin:0;padding:0}' +
    '.sheet{width:' + (twoUp ? '4in' : '2in') + ';height:6in;display:flex;page-break-after:always;break-after:page;overflow:hidden}' +
    '.sheet:last-child{page-break-after:auto;break-after:auto}' +
    'img{width:2in;height:6in;display:block}' +
    '</style></head><body>';
  const total = twoUp ? sheets : copies;
  for (let i = 0; i < total; i++) {
    html += '<div class="sheet">' + '<img src="' + dataUrl + '">'.repeat(imgs) + '</div>';
  }
  html += '</body></html>';

  const old = document.getElementById('print-frame');
  if (old) old.remove();
  const f = document.createElement('iframe');
  f.id = 'print-frame';
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;';
  document.body.appendChild(f);
  const doc = f.contentWindow.document;
  doc.open(); doc.write(html); doc.close();

  const imgEls = Array.from(doc.images);
  await Promise.all(imgEls.map((im) => im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; })));
  f.contentWindow.focus();
  f.contentWindow.print();
  toast('Sent to printer 🖨️');
}

printBtn.addEventListener('click', () => printStrip(currentBlob).catch((e) => {
  console.error(e); toast('Could not print.');
}));

function downloadBlob(blob, filename) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename || 'timeless-strip-' + Date.now() + '.png';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

let pendingPaidSave = null;
let checkoutPollToken = 0;
let checkoutBundles = [];
function setPayDialogMessage(text, isError) {
  const message = $('pay-dialog-message');
  message.textContent = text;
  message.classList.toggle('is-error', !!isError);
}
async function refreshPayBadge() {
  if (!payFreeBadge || typeof PaySystem === 'undefined') return;
  try {
    const state = await PaySystem.status();
    payFreeBadge.classList.remove('is-error');
    const remaining = Number(state.free_remaining || 0);
    const total = Number(state.free_total || 0);
    if (state.monthly_pass_active) {
      payFreeBadge.textContent = 'Monthly pass active · saves unlocked';
      payFreeBadge.classList.remove('is-free');
      return;
    }
    if (!state.enabled || (!state.gif_paid && !state.strip_paid)) {
      payFreeBadge.textContent = 'All saves are free';
      payFreeBadge.classList.add('is-free');
      return;
    }
    payFreeBadge.textContent = 'Free ' + remaining + ' of ' + total;
    payFreeBadge.classList.remove('is-free');
  } catch (err) {
    console.error('Could not check free-save status:', err);
    payFreeBadge.textContent = 'Free-save status unavailable while offline';
    payFreeBadge.classList.add('is-error');
  }
}

async function openPaidSaveDialog(mediaType, blob, filename, price) {
  pendingPaidSave = { mediaType, blob, filename, claimRequestId: crypto.randomUUID() };
  $('pay-voucher-input').value = '';
  setPayDialogMessage('', false);
  $('pay-gcash-checkout').textContent = 'Pay with GCash';
  $('pay-dialog-price').textContent = price == null ? '' : 'Single save: ₱' + Number(price).toFixed(2) + '. Choose a bundle for its listed price.';
  $('pay-dialog-copy').textContent = 'Your free saves are used. Pay securely with GCash to unlock the selected save or bundle.';
  const bundleSelect = $('pay-bundle-select');
  bundleSelect.replaceChildren(new Option('Single save', ''));
  $('pay-dialog-confirm').classList.remove('hidden');
  $('pay-gcash-checkout').classList.remove('hidden');
  $('pay-finish-save').classList.add('hidden');
  $('pay-qr-payment').classList.add('hidden');
  const qrImage = $('pay-qr-payment-image');
  qrImage.onerror = null;
  qrImage.removeAttribute('src');
  $('pay-dialog-confirm').disabled = false;
  $('pay-gcash-checkout').disabled = false;
  try {
    const data = await PaySystem.load();
    const qrUrl = data.settings && data.settings.payment_qr_url;
    if (qrUrl) {
      try {
        const parsedQrUrl = new URL(qrUrl, location.href);
        if (parsedQrUrl.protocol === 'http:' || parsedQrUrl.protocol === 'https:') {
          $('pay-qr-payment-label').textContent = (data.settings.payment_qr_label || 'GCash payment');
          qrImage.onerror = () => {
            $('pay-qr-payment').classList.add('hidden');
            $('pay-dialog-copy').textContent = 'Your free saves are used. Pay securely with GCash to unlock the selected save or bundle.';
            setPayDialogMessage('The uploaded GCash QR could not be loaded. Use secure checkout or a counter voucher.', true);
          };
          qrImage.src = parsedQrUrl.href;
          $('pay-qr-payment').classList.remove('hidden');
          $('pay-dialog-copy').textContent = 'Your free saves are used. Pay with secure GCash checkout or scan the manual QR below and ask staff for a voucher.';
        } else {
          setPayDialogMessage('The uploaded GCash QR URL is invalid. Use secure checkout or a counter voucher.', true);
        }
      } catch (err) {
        console.error('Could not display the uploaded GCash QR:', err);
        setPayDialogMessage('The uploaded GCash QR URL is invalid. Use secure checkout or a counter voucher.', true);
      }
    }
    checkoutBundles = data.bundles.filter((bundle) => bundle.media_type === mediaType &&
      (!bundle.event_id || bundle.event_id === PaySystem.activeEventId()))
    checkoutBundles.forEach((bundle) => bundleSelect.add(new Option(
        bundle.name + ' · ' + bundle.quantity + ' saves for ₱' + Number(bundle.price).toFixed(2),
        bundle.id
      )));
  } catch (err) {
    console.error('Could not load save bundles:', err);
    setPayDialogMessage('Bundles could not load. Try a counter voucher or reload before paying.', true);
  }
  if (!payDialog.open) payDialog.showModal();
}

async function saveWithEntitlement(mediaType, blob, filename) {
  if (!blob) return;
  const requestId = crypto.randomUUID();
  try {
    const result = await PaySystem.claim(mediaType, requestId);
    await refreshPayBadge();
    if (result.allowed) {
      downloadBlob(blob, filename);
      if (mediaType === 'strip') Fx.confetti({ count: 90 });
      return;
    }
    if (result.reason === 'payment_required') {
      await openPaidSaveDialog(mediaType, blob, filename, result.price);
      pendingPaidSave.claimRequestId = requestId;
      return;
    }
    throw new Error('Save authorization was not granted.');
  } catch (err) {
    console.error('Save authorization failed:', err);
    toast('Could not verify this save. Check the booth internet connection and try again.');
  }
}

$('pay-dialog-cancel').addEventListener('click', () => {
  pendingPaidSave = null;
  checkoutPollToken++;
  payDialog.close();
});
$('pay-dialog').addEventListener('click', (event) => {
  if (event.target === payDialog) {
    pendingPaidSave = null;
    checkoutPollToken++;
    payDialog.close();
  }
});
$('pay-dialog-confirm').addEventListener('click', async () => {
  if (!pendingPaidSave) return;
  const voucher = $('pay-voucher-input').value.trim();
  if (!voucher) {
    setPayDialogMessage('Enter a counter voucher code, or use Pay with GCash.', true);
    return;
  }
  const button = $('pay-dialog-confirm');
  button.disabled = true;
  setPayDialogMessage('Verifying…', false);
  try {
    const result = await PaySystem.purchase(pendingPaidSave.mediaType, {
      voucher, bundleId: ''
    });
    if (!result.allowed) throw new Error(result.message || 'Payment was not approved.');
    const save = pendingPaidSave;
    pendingPaidSave = null;
    payDialog.close();
    downloadBlob(save.blob, save.filename);
    if (save.mediaType === 'strip') Fx.confetti({ count: 90 });
    await refreshPayBadge();
  } catch (err) {
    setPayDialogMessage(err.message || 'Payment could not be verified. Please try again.', true);
  } finally {
    button.disabled = false;
  }
});
$('pay-bundle-select').addEventListener('change', () => {
  const selected = checkoutBundles.find((bundle) => bundle.id === $('pay-bundle-select').value);
  if (selected) {
    $('pay-dialog-price').textContent = selected.name + ': ₱' + Number(selected.price).toFixed(2) +
      ' · ' + selected.quantity + ' saves credited after payment.';
  } else if (pendingPaidSave && pendingPaidSave.price != null) {
    $('pay-dialog-price').textContent = 'Single save: ₱' + Number(pendingPaidSave.price).toFixed(2) +
      '. Choose a bundle for its listed price.';
  }
});

async function monitorCheckout(orderId, token) {
  let connectionFailures = 0;
  for (let attempt = 0; attempt < 450; attempt++) {
    if (token !== checkoutPollToken || !pendingPaidSave) return;
    try {
      const status = await PaySystem.paymentStatus(orderId);
      connectionFailures = 0;
      if (status.status === 'paid') {
        pendingPaidSave.paidOrder = status;
        setPayDialogMessage(
          'Payment confirmed! ' + status.quantity + ' ' + status.media_type.toUpperCase() +
          ' save' + (status.quantity === 1 ? '' : 's') + ' credited to this device. Preparing your save…',
          false
        );
        $('pay-gcash-checkout').classList.add('hidden');
        $('pay-dialog-confirm').classList.add('hidden');
        $('pay-finish-save').classList.remove('hidden');
        $('pay-finish-save').disabled = false;
        $('pay-finish-save').textContent = 'Finish save';
        return;
      }
      if (status.status === 'pending' && status.payment_attempt_status === 'failed') {
        setPayDialogMessage('Payment failed. Your GCash payment was declined. Retry the same secure checkout when ready.', true);
        $('pay-gcash-checkout').textContent = 'Retry GCash checkout';
        $('pay-gcash-checkout').disabled = false;
        return;
      }
      if (status.status === 'failed' || status.status === 'expired') {
        setPayDialogMessage(status.status === 'expired'
          ? 'Payment did not complete before checkout expired. Please try again.'
          : 'This checkout did not complete. You can try GCash checkout again.', true);
        $('pay-gcash-checkout').textContent = 'Retry GCash checkout';
        $('pay-gcash-checkout').disabled = false;
        return;
      }
    } catch (err) {
      console.error('Could not check PayMongo payment:', err);
      connectionFailures += 1;
      if (connectionFailures >= 4) {
        setPayDialogMessage('Connection issue, please retry. Reopening checkout will reuse this order.', true);
        $('pay-gcash-checkout').textContent = 'Retry GCash checkout';
        $('pay-gcash-checkout').disabled = false;
        return;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  if (token === checkoutPollToken) {
    setPayDialogMessage('Payment confirmation timed out. If you already paid, check the status before retrying; reopening will reuse this checkout.', true);
    $('pay-gcash-checkout').textContent = 'Check / reopen GCash checkout';
    $('pay-gcash-checkout').disabled = false;
  }
}

$('pay-gcash-checkout').addEventListener('click', async () => {
  if (!pendingPaidSave) return;
  const checkoutWindow = window.open('about:blank', '_blank');
  if (!checkoutWindow) {
    setPayDialogMessage('Allow pop-ups for this booth to open secure PayMongo checkout.', true);
    return;
  }
  checkoutWindow.opener = null;
  const button = $('pay-gcash-checkout');
  button.disabled = true;
  setPayDialogMessage('Starting secure PayMongo GCash checkout…', false);
  try {
    const result = await PaySystem.createCheckout(pendingPaidSave.mediaType, $('pay-bundle-select').value);
    if (!result.checkout_url || !result.order_id) throw new Error('PayMongo did not return a checkout link.');
    pendingPaidSave.orderId = result.order_id;
    checkoutWindow.location.replace(result.checkout_url);
    setPayDialogMessage('Complete payment in the PayMongo tab. This booth will unlock the selected save after payment is verified.', false);
    const token = ++checkoutPollToken;
    monitorCheckout(result.order_id, token);
  } catch (err) {
    checkoutWindow.close();
    button.disabled = false;
    setPayDialogMessage(err.message || 'Could not start GCash checkout.', true);
  }
});

$('pay-finish-save').addEventListener('click', async () => {
  if (!pendingPaidSave || !pendingPaidSave.paidOrder) return;
  const button = $('pay-finish-save');
  button.disabled = true;
  setPayDialogMessage('Unlocking your paid save…', false);
  try {
    const result = await PaySystem.claim(pendingPaidSave.mediaType, pendingPaidSave.claimRequestId);
    if (!result.allowed) throw new Error('Your paid save credit is not ready yet. Please wait and retry.');
    const save = pendingPaidSave;
    pendingPaidSave = null;
    checkoutPollToken++;
    payDialog.close();
    downloadBlob(save.blob, save.filename);
    if (save.mediaType === 'strip') Fx.confetti({ count: 90 });
    const remaining = Number(save.paidOrder.quantity) - 1;
    toast(remaining > 0 ? 'Saved! ' + remaining + ' bundle save' + (remaining === 1 ? '' : 's') + ' remaining on this device.' : 'Payment confirmed and save downloaded.');
    await refreshPayBadge();
  } catch (err) {
    setPayDialogMessage(err.message || 'Could not retrieve your paid save yet. Please retry.', true);
    button.disabled = false;
  }
});
window.addEventListener('pay-event-changed', () => refreshPayBadge());
window.addEventListener('storage', (event) => {
  if (event.key === 'ts-pay-active-event') refreshPayBadge();
});

downloadBtn.addEventListener('click', () => {
  if (currentBlob) saveWithEntitlement('strip', currentBlob);
});

// ---- QR / phone download link ----
let qrCache = { blob: null, link: '' };
async function openQr() {
  if (!currentBlob) return;
  const dlg = $('qr-dlg'), box = $('qr-box'), msg = $('qr-msg'), share = $('qr-share');
  const say = (key, err) => { msg.className = err ? 'err' : ''; msg.textContent = key ? I18N.t(key) : ''; };
  share.classList.add('hidden'); box.classList.remove('ready'); say('qr.making');
  box.innerHTML = '<div class="qr-spin"></div>';
  if (!dlg.open) dlg.showModal();
  try {
    if (/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname) || location.protocol === 'file:') throw new Error('local');
    if (qrCache.blob !== currentBlob) {
      const img = await CloudSync.publishStrip(currentBlob);
      const page = new URL('get.html', location.href);
      page.searchParams.set('i', img);
      page.searchParams.set('l', I18N.lang);
      qrCache = { blob: currentBlob, link: page.href };
    }
    const canvas = QR.toCanvas(qrCache.link, { scale: 8, margin: 2, level: 'M' });
    box.innerHTML = '<div class="qr-card"><span class="qr-scan"></span></div>' +
      '<i class="qr-corner tl"></i><i class="qr-corner tr"></i><i class="qr-corner bl"></i><i class="qr-corner br"></i>';
    box.firstChild.appendChild(canvas);
    box.classList.add('ready');
    say('');
    ShareUI.render($('qr-social'), qrCache.link, I18N.t('get.title'));
    share.classList.remove('hidden');
  } catch (e) {
    box.innerHTML = '';
    const k = { nocloud: 'qr.nocloud', offline: 'qr.offline', local: 'qr.local' }[e.message] || 'qr.fail';
    say(k, true);
  }
}
qrBtn.addEventListener('click', openQr);
$('qr-close').addEventListener('click', () => $('qr-dlg').close());
$('qr-dlg').addEventListener('click', (e) => { if (e.target === $('qr-dlg')) $('qr-dlg').close(); });
// keep the capture-button label in the chosen language
window.addEventListener('langchange', () => {
  syncCameraTools();
  if (selectedTemplate) stripBtn.textContent = I18N.t('btn.capture', { n: currentSlots().length });
  if ($('qr-dlg').open && qrCache.link) ShareUI.render($('qr-social'), qrCache.link, I18N.t('get.title'));
});

shareBtn.addEventListener('click', async () => {
  if (!currentBlob) return;
  const file = new File([currentBlob], 'timeless-strip.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'My Timeless Strip' });
    } catch (err) {
      if (err && err.name !== 'AbortError') toast('Could not share: ' + err.message);
    }
  } else {
    saveWithEntitlement('strip', currentBlob);
    toast("Sharing isn't supported on this browser, so the strip was saved instead.");
  }
});

editAgainBtn.addEventListener('click', () => {
  if (!editState) return;
  resultScreen.classList.add('hidden');
  editScreen.classList.remove('hidden');
  buildFilterList();
  renderEditor();
});

newStripBtn.addEventListener('click', () => {
  editState = null;
  stickers = [];
  currentStripId = null;
  resultScreen.classList.add('hidden');
  boothScreen.classList.remove('hidden');
});

homeBtn.addEventListener('click', showWelcomeScreen);

galleryBtn.addEventListener('click', async () => {
  boothScreen.classList.add('hidden');
  resultScreen.classList.remove('hidden');
  await renderGallery();
  const first = galleryEl.querySelector('.g-card img');
  if (first) first.click(); else showStrip(null, true);
  window.scrollTo(0, 0);
});

// ===================== FLASH + SHUTTER SOUND =====================
function triggerFlash() {
  if (!flashEnabled) return;
  flashEl.classList.remove('flash-on');
  void flashEl.offsetWidth; // restart the animation
  flashEl.classList.add('flash-on');

  const stream = video && video.srcObject;
  const track = stream && stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
  if (!track || !track.getCapabilities || !track.applyConstraints) return;

  const torchCap = track.getCapabilities && track.getCapabilities().torch;
  if (!torchCap) return;

  track.applyConstraints({ advanced: [{ torch: true }] }).catch(() => {});
  setTimeout(() => {
    track.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {});
  }, 180);
}

let audioCtx = null;
function getAudioCtx() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

// Synthesized camera "click" (no audio file needed)
function playShutter() {
  const ctx = getAudioCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * 0.12);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 1200;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.6, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(now);
}

// ===================== ANIMATED BACKGROUND =====================
(function loadIcons() {
  document.querySelectorAll('img[data-icon]').forEach((img) => {
    if (typeof ICONS !== 'undefined' && ICONS[img.dataset.icon]) {
      img.src = ICONS[img.dataset.icon];
    } else {
      img.remove(); // icons.js missing: just skip the icon
      console.warn('icons.js not found - make sure it is next to index.html');
    }
  });
})();

(function createSparkles() {
  const box = $('bg-sparkles');
  if (!box) return;

  const COUNT = 30;
  for (let i = 0; i < COUNT; i++) {
    const sp = document.createElement('span');
    sp.className = 'sparkle' + (Math.random() < 0.35 ? ' gold' : '');

    const size = 10 + Math.random() * 26;           // 10 - 36 px
    const duration = 2.8 + Math.random() * 3.2;     // 2.8 - 6 s
    sp.style.width = size + 'px';
    sp.style.height = size + 'px';
    sp.style.left = Math.random() * 100 + '%';
    sp.style.top = Math.random() * 100 + '%';
    sp.style.animationDuration = duration + 's';
    sp.style.animationDelay = -Math.random() * duration + 's';

    box.appendChild(sp);
  }
})();


(function createFloaters() {
  const box = $('bg-sparkles');
  if (!box) return;
  const ITEMS = ['💗', '💖', '🎈', '✨', '💕', '🎀', '🫧', '🩷'];
  const COUNT = 16;
  for (let i = 0; i < COUNT; i++) {
    const el = document.createElement('span');
    el.className = 'floater';
    const inner = document.createElement('i');
    inner.textContent = ITEMS[i % ITEMS.length];
    el.appendChild(inner);
    const dur = 18 + Math.random() * 16;                 // slow: 18 - 34 s per trip
    el.style.left = (4 + Math.random() * 92) + '%';
    el.style.fontSize = (20 + Math.random() * 26) + 'px';
    el.style.setProperty('--dur', dur + 's');
    el.style.setProperty('--delay', (-Math.random() * dur) + 's');
    el.style.setProperty('--sway', (4 + Math.random() * 4) + 's');
    el.style.setProperty('--r0', (-12 + Math.random() * 8) + 'deg');
    el.style.setProperty('--r1', (6 + Math.random() * 10) + 'deg');
    box.appendChild(el);
  }
})();

// camera icon on the left of the booth title
(function brandIcon() {
  const h = document.querySelector('#booth-screen h1');
  if (!h) return;
  const img = document.createElement('img');
  img.className = 'brand-ico'; img.alt = '';
  if (typeof ICONS !== 'undefined' && ICONS.camera) { img.src = ICONS.camera; h.insertBefore(img, h.firstChild); }
})();

// ===================== START =====================
buildStickerPalette();


// ===================== OFFLINE MODE + CLOUD BADGE =====================
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Offline mode unavailable:', e));
}

(function netBadge() {
  const badge = $('net-badge');
  if (!badge) return;
  let cloud = { state: 'off' };
  function paint() {
    const online = navigator.onLine;
    let text = online ? '● Online' : '○ Offline – working locally';
    let cls = online ? 'net-online' : 'net-offline';
    if (typeof CloudSync !== 'undefined' && CloudSync.enabled()) {
      if (cloud.state === 'syncing') text += ' · ☁ syncing…';
      else if (cloud.state === 'ok') text += cloud.live ? ' · ☁ live' : ' · ☁ synced';
      else if (cloud.state === 'error') { text += ' · ☁ sync error'; cls = 'net-error'; }
      else if (!online) text += ' · ☁ will sync later';
    }
    badge.textContent = text;
    badge.className = cls;
  }
  window.addEventListener('online', paint);
  window.addEventListener('offline', paint);
  if (typeof CloudSync !== 'undefined') {
    CloudSync.onStatus((st) => { cloud = st; paint(); });
    // another device changed something: refresh templates + gallery
    CloudSync.onPulled(() => {
      if (typeof refreshTemplates === 'function') refreshTemplates();
      if (!resultScreen.classList.contains('hidden')) renderGallery();
    });
  }
  paint();
})();