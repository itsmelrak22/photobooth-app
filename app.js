const video = document.getElementById("video");
const resultCanvas = document.getElementById("resultCanvas");
const resultCtx = resultCanvas.getContext("2d");
const thumbs = document.getElementById("thumbs");
const statusEl = document.getElementById("status");
const countdownOverlay = document.getElementById("countdownOverlay");

const startBtn = document.getElementById("startBtn");
const captureBtn = document.getElementById("captureBtn");
const downloadBtn = document.getElementById("downloadBtn");
const resetBtn = document.getElementById("resetBtn");
const retakeBtn = document.getElementById("retakeBtn");
const printBtn = document.getElementById("printBtn");
const fullscreenBtn = document.getElementById("fullscreenBtn");

const canvasSizeEl = document.getElementById("canvasSize");
const photoCountEl = document.getElementById("photoCount");
const templateEl = document.getElementById("template");
const spacingEl = document.getElementById("spacing");
const countdownEl = document.getElementById("countdown");

const overlayDropzone = document.getElementById("overlayDropzone");
const overlayInput = document.getElementById("overlayInput");
const overlayOpacityEl = document.getElementById("overlayOpacity");

let stream = null;
let capturedImages = [];
let targetCount = Number(photoCountEl.value);
let busy = false;

let overlayImage = null;
let overlayOpacity = 1;

function setStatus(message) {
  statusEl.textContent = message;
}

function parseCanvasSize() {
  const [width, height] = canvasSizeEl.value.split("x").map(Number);
  return { width, height };
}

function getTemplateColors(template) {
  switch (template) {
    case "dark":
      return { bg: "#0f172a", frame: "#111827", accent: "#f8fafc" };
    case "pastel":
      return { bg: "#fdf2f8", frame: "#f9a8d4", accent: "#7c3aed" };
    case "neon":
      return { bg: "#050816", frame: "#22c55e", accent: "#06b6d4" };
    default:
      return { bg: "#ffffff", frame: "#e2e8f0", accent: "#111827" };
  }
}

async function startCamera() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "user"
      },
      audio: false
    });

    video.srcObject = stream;
    await video.play();

    // Mirror preview for front camera
    video.classList.add("scale-x-[-1]");

    captureBtn.disabled = false;
    setStatus("Camera ready. Capture your first photo.");
    drawStrip();
  } catch (err) {
    console.error(err);
    setStatus("Camera access failed. Please allow camera permissions.");
  }
}

function captureFrame() {
  const { videoWidth, videoHeight } = video;
  if (!videoWidth || !videoHeight) return null;

  const canvas = document.createElement("canvas");
  canvas.width = videoWidth;
  canvas.height = videoHeight;
  const ctx = canvas.getContext("2d");

  // Mirror capture too, so it matches preview
  ctx.save();
  ctx.translate(videoWidth, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, videoWidth, videoHeight);
  ctx.restore();

  return canvas.toDataURL("image/png");
}

function renderThumbs() {
  thumbs.innerHTML = "";
  capturedImages.forEach((src, index) => {
    const wrap = document.createElement("div");
    wrap.className = "bg-slate-800 rounded-xl p-2 border border-slate-700";

    const img = document.createElement("img");
    img.src = src;
    img.alt = `Capture ${index + 1}`;
    img.className = "w-full aspect-[3/4] object-cover rounded-lg";

    const label = document.createElement("div");
    label.className = "text-xs text-slate-300 mt-2 text-center";
    label.textContent = `Photo ${index + 1}`;

    wrap.appendChild(img);
    wrap.appendChild(label);
    thumbs.appendChild(wrap);
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawCoverImage(ctx, img, x, y, w, h) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;

  let drawW, drawH, offsetX, offsetY;

  if (imgRatio > boxRatio) {
    drawH = h;
    drawW = h * imgRatio;
    offsetX = x - (drawW - w) / 2;
    offsetY = y;
  } else {
    drawW = w;
    drawH = w / imgRatio;
    offsetX = x;
    offsetY = y - (drawH - h) / 2;
  }

  ctx.save();
  ctx.beginPath();
  roundRect(ctx, x, y, w, h, 20);
  ctx.clip();
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  ctx.restore();
}

async function renderImagesSequentially(width, height, margin, headerH, slotW, slotH, spacing, count, bg, frame, accent) {
  const ctx = resultCtx;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Header
  ctx.fillStyle = accent;
  ctx.font = `bold ${Math.round(width * 0.04)}px Arial`;
  ctx.textAlign = "center";
  ctx.fillText("PHOTOBOOTH", width / 2, margin + 40);

  for (let i = 0; i < count; i++) {
    const y = headerH + margin + i * (slotH + spacing);
    const x = margin;

    ctx.fillStyle = frame;
    roundRect(ctx, x, y, slotW, slotH, 28);
    ctx.fill();

    const src = capturedImages[i];
    if (!src) continue;

    const img = await loadImage(src);

    const pad = 16;
    const innerX = x + pad;
    const innerY = y + pad;
    const innerW = slotW - pad * 2;
    const innerH = slotH - pad * 2;

    drawCoverImage(ctx, img, innerX, innerY, innerW, innerH);
  }

  // Overlay PNG
  if (overlayImage) {
    ctx.save();
    ctx.globalAlpha = overlayOpacity;
    ctx.drawImage(overlayImage, 0, 0, width, height);
    ctx.restore();
  }

  // Footer
  ctx.fillStyle = accent;
  ctx.font = `${Math.round(width * 0.02)}px Arial`;
  ctx.textAlign = "center";
  ctx.fillText("Made with frontend-only Canvas API", width / 2, height - margin);

  downloadBtn.disabled = capturedImages.length === 0;
  printBtn.disabled = capturedImages.length === 0;
}

function drawStrip() {
  const { width, height } = parseCanvasSize();
  const template = templateEl.value;
  const { bg, frame, accent } = getTemplateColors(template);
  const spacing = Number(spacingEl.value);
  const count = targetCount;

  resultCanvas.width = width;
  resultCanvas.height = height;

  const margin = Math.round(width * 0.06);
  const headerH = Math.round(height * 0.12);
  const footerH = Math.round(height * 0.08);
  const usableH = height - headerH - footerH - margin * 2;
  const slotH = Math.floor((usableH - spacing * (count - 1)) / count);
  const slotW = width - margin * 2;

  renderImagesSequentially(width, height, margin, headerH, slotW, slotH, spacing, count, bg, frame, accent);
}

function updateButtons() {
  const hasOne = capturedImages.length > 0;
  retakeBtn.disabled = !hasOne;
  downloadBtn.disabled = !hasOne;
  printBtn.disabled = !hasOne;
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function captureWithCountdown() {
  if (busy) return;
  if (capturedImages.length >= targetCount) {
    setStatus("You already captured the selected number of photos. Retake or reset to continue.");
    return;
  }

  busy = true;
  captureBtn.disabled = true;

  const countdown = Number(countdownEl.value);

  if (countdown > 0) {
    for (let i = countdown; i >= 1; i--) {
      countdownOverlay.textContent = i;
      countdownOverlay.classList.remove("hidden");
      setStatus(`Capturing in ${i}...`);
      await wait(1000);
    }
    countdownOverlay.textContent = "Say cheese!";
    await wait(250);
    countdownOverlay.classList.add("hidden");
  }

  const photo = captureFrame();
  if (!photo) {
    setStatus("Camera not ready yet.");
    captureBtn.disabled = false;
    busy = false;
    return;
  }

  capturedImages.push(photo);
  renderThumbs();
  drawStrip();
  updateButtons();

  if (capturedImages.length < targetCount) {
    setStatus(`Captured ${capturedImages.length}/${targetCount}. Capture the next one.`);
    captureBtn.disabled = false;
  } else {
    setStatus("All photos captured. You can now download or print the strip.");
    captureBtn.disabled = true;
  }

  busy = false;
}

function retakeLastPhoto() {
  if (!capturedImages.length) return;
  capturedImages.pop();
  renderThumbs();
  drawStrip();
  updateButtons();
  captureBtn.disabled = false;
  setStatus(`Retook last photo. ${capturedImages.length}/${targetCount} captured.`);
}

function downloadPNG() {
  const link = document.createElement("a");
  link.download = "photobooth-strip.png";
  link.href = resultCanvas.toDataURL("image/png");
  link.click();
}

function printCanvas() {
  const dataUrl = resultCanvas.toDataURL("image/png");
  const printWindow = window.open("", "_blank", "width=900,height=1200");
  if (!printWindow) return;

  printWindow.document.write(`
    <html>
      <head>
        <title>Print Photo Strip</title>
        <style>
          body {
            margin: 0;
            display: grid;
            place-items: center;
            min-height: 100vh;
            background: #fff;
          }
          img {
            max-width: 100%;
            height: auto;
          }
        </style>
      </head>
      <body>
        <img src="${dataUrl}" />
        <script>
          window.onload = () => window.print();
        </script>
      </body>
    </html>
  `);
  printWindow.document.close();
}

async function toggleFullscreen() {
  if (!document.fullscreenElement) {
    await document.documentElement.requestFullscreen();
    document.body.classList.add("is-fullscreen");
    fullscreenBtn.textContent = "Exit Fullscreen";
  } else {
    await document.exitFullscreen();
    document.body.classList.remove("is-fullscreen");
    fullscreenBtn.textContent = "Fullscreen";
  }
}

function resetAll() {
  capturedImages = [];
  thumbs.innerHTML = "";
  overlayImage = null;
  overlayInput.value = "";
  resultCtx.clearRect(0, 0, resultCanvas.width, resultCanvas.height);
  updateButtons();
  captureBtn.disabled = false;
  setStatus("Reset complete. Choose settings and capture again.");
  drawStrip();
}

async function loadOverlayFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    overlayImage = await loadImage(reader.result);
    drawStrip();
    setStatus("Overlay applied to live preview and final strip.");
  };
  reader.readAsDataURL(file);
}

overlayInput.addEventListener("change", e => {
  loadOverlayFile(e.target.files?.[0]);
});

overlayDropzone.addEventListener("dragover", e => {
  e.preventDefault();
  overlayDropzone.classList.add("dragover");
});

overlayDropzone.addEventListener("dragleave", () => {
  overlayDropzone.classList.remove("dragover");
});

overlayDropzone.addEventListener("drop", e => {
  e.preventDefault();
  overlayDropzone.classList.remove("dragover");
  const file = e.dataTransfer.files?.[0];
  loadOverlayFile(file);
});

overlayOpacityEl.addEventListener("input", () => {
  overlayOpacity = Number(overlayOpacityEl.value) / 100;
  drawStrip();
});

captureBtn.addEventListener("click", captureWithCountdown);
downloadBtn.addEventListener("click", downloadPNG);
resetBtn.addEventListener("click", resetAll);
retakeBtn.addEventListener("click", retakeLastPhoto);
printBtn.addEventListener("click", printCanvas);
fullscreenBtn.addEventListener("click", toggleFullscreen);

canvasSizeEl.addEventListener("change", drawStrip);
photoCountEl.addEventListener("change", () => {
  targetCount = Number(photoCountEl.value);
  if (capturedImages.length > targetCount) {
    capturedImages = capturedImages.slice(0, targetCount);
    renderThumbs();
  }
  captureBtn.disabled = capturedImages.length >= targetCount;
  drawStrip();
  updateButtons();
});
templateEl.addEventListener("change", drawStrip);
spacingEl.addEventListener("input", drawStrip);
countdownEl.addEventListener("change", drawStrip);
startBtn.addEventListener("click", startCamera);

document.addEventListener("fullscreenchange", () => {
  const isFs = !!document.fullscreenElement;
  document.body.classList.toggle("is-fullscreen", isFs);
  fullscreenBtn.textContent = isFs ? "Exit Fullscreen" : "Fullscreen";
});

// Initial preview setup
(function init() {
  const { width, height } = parseCanvasSize();
  resultCanvas.width = width;
  resultCanvas.height = height;
  updateButtons();
  drawStrip();
})();