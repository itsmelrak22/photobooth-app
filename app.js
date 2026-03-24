// ==================== DOM Elements ====================
const video0 = document.getElementById("video0");
const video1 = document.getElementById("video1");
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
const templateEl = document.getElementById("template"); // Keep for backward compatibility
const spacingEl = document.getElementById("spacing");
const countdownEl = document.getElementById("countdown");

const overlayDropzone = document.getElementById("overlayDropzone");
const overlayInput = document.getElementById("overlayInput");
const overlayOpacityEl = document.getElementById("overlayOpacity");

const sampleBg = document.getElementById("sampleBg");
const mainCameraSelect = document.getElementById("mainCameraSelect");
const addCameraBtn = document.getElementById("addCameraBtn");
const swapCamerasBtn = document.getElementById("swapCamerasBtn");
const mirrorToggleBtn = document.getElementById("mirrorToggleBtn");
const cameraGrid = document.getElementById("cameraGrid");
const applyCustomizationsBtn = document.getElementById("applyCustomizationsBtn");

// New customization elements
const frameColorBtns = document.querySelectorAll("[data-frame]");
const photoShapeBtns = document.querySelectorAll("[data-shape]");
const customText = document.getElementById("customText");
const textFont = document.getElementById("textFont");
const textColor = document.getElementById("textColor");
const addDate = document.getElementById("addDate");
const addTime = document.getElementById("addTime");
const stickerDragElements = document.querySelectorAll(".sticker-drag");

// ==================== State Variables ====================
let streams = [null, null]; // Support up to 2 cameras
let activeCameraId = 0; // Which camera is currently selected for capture
let capturedImages = [];
let targetCount = Number(photoCountEl.value);
let busy = false;

let overlayImage = null;
let overlayOpacity = 1;

// Template customization state
let currentFrameColor = "#ffffff";
let currentPhotoShape = "square";
let customTextValue = "";
let customFont = "Arial";
let customTextColor = "#ffffff";
let includeDate = false;
let includeTime = false;
let stickers = []; // Array to store sticker objects { emoji, x, y, fontSize }

// Mirror state
let mirrorEnabled = true;

// Background images for template preview
const backgroundImages = ["bg-1.jpg", "bg-2.jpg", "bg-3.jpg", "bg-4.jpg"];
let selectedBgIndex = 0;

// ==================== Utility Functions ====================
function setStatus(message) {
    statusEl.textContent = message;
}

function parseCanvasSize() {
    const [width, height] = canvasSizeEl.value.split("x").map(Number);
    return { width, height };
}

function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
    });
}

// ==================== Camera Functions ====================
async function startCamera() {
    try {
        // Start first camera
        streams[0] = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: "user",
                width: { ideal: 1920 },
                height: { ideal: 1080 }
            },
            audio: false
        });

        video0.srcObject = streams[0];
        await video0.play();

        // Try to start second camera (back camera if available)
        try {
            streams[1] = await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: { exact: "environment" } // Back camera
                },
                audio: false
            });
            video1.srcObject = streams[1];
            await video1.play();
        } catch (backCamError) {
            console.log("Back camera not available, using front camera for both");
            // Duplicate front camera for second preview
            streams[1] = await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: "user",
                    width: { ideal: 1920 },
                    height: { ideal: 1080 }
                },
                audio: false
            });
            video1.srcObject = streams[1];
            await video1.play();
        }

        // Apply mirroring if enabled
        updateMirror();

        captureBtn.disabled = false;
        setStatus("Cameras ready. Click a preview to select active camera.");
        drawStrip();

        // Setup camera selection clicks
        document.querySelectorAll('.camera-preview').forEach(preview => {
            preview.addEventListener('click', (e) => {
                // Don't switch if clicking the select button
                if (e.target.classList.contains('select-shot')) return;
                
                const cameraId = preview.dataset.cameraId;
                setActiveCamera(parseInt(cameraId));
            });
        });

        // Setup select shot buttons
        document.querySelectorAll('.select-shot').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const cameraId = btn.closest('.camera-preview').dataset.cameraId;
                setActiveCamera(parseInt(cameraId));
                setStatus(`Camera ${parseInt(cameraId) + 1} selected for next shot`);
            });
        });

    } catch (err) {
        console.error(err);
        setStatus("Camera access failed. Please allow camera permissions.");
    }
}

function setActiveCamera(cameraId) {
    activeCameraId = cameraId;
    
    // Update UI
    document.querySelectorAll('.camera-preview').forEach(preview => {
        preview.classList.remove('active');
        const camId = preview.dataset.cameraId;
        const statusSpan = preview.querySelector('div:first-child span');
        if (statusSpan) {
            statusSpan.textContent = camId == cameraId ? '(active)' : '';
        }
    });
    
    document.querySelector(`[data-camera-id="${cameraId}"]`).classList.add('active');
}

function updateMirror() {
    [video0, video1].forEach((video, index) => {
        if (mirrorEnabled) {
            video.classList.add("scale-x-[-1]");
        } else {
            video.classList.remove("scale-x-[-1]");
        }
    });
}

function captureFrame() {
    const activeVideo = activeCameraId === 0 ? video0 : video1;
    const { videoWidth, videoHeight } = activeVideo;
    
    if (!videoWidth || !videoHeight) return null;

    const canvas = document.createElement("canvas");
    canvas.width = videoWidth;
    canvas.height = videoHeight;
    const ctx = canvas.getContext("2d");

    if (mirrorEnabled) {
        // Mirror capture to match preview
        ctx.save();
        ctx.translate(videoWidth, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(activeVideo, 0, 0, videoWidth, videoHeight);
        ctx.restore();
    } else {
        ctx.drawImage(activeVideo, 0, 0, videoWidth, videoHeight);
    }

    return canvas.toDataURL("image/png");
}

// ==================== Template & Customization Functions ====================
function getTemplateColors(template) {
    // Override with custom frame color if set
    let bg, frame, accent;
    
    switch (template) {
        case "dark":
            bg = "#0f172a";
            frame = "#111827";
            accent = "#f8fafc";
            break;
        case "pastel":
            bg = "#fdf2f8";
            frame = "#f9a8d4";
            accent = "#7c3aed";
            break;
        case "neon":
            bg = "#050816";
            frame = "#22c55e";
            accent = "#06b6d4";
            break;
        default: // classic
            bg = "#ffffff";
            frame = "#e2e8f0";
            accent = "#111827";
    }
    
    // Override frame color if custom is set
    if (currentFrameColor !== "#ffffff") {
        frame = currentFrameColor;
    }
    
    return { bg, frame, accent };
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

function drawPhotoShape(ctx, x, y, w, h) {
    ctx.beginPath();
    
    switch (currentPhotoShape) {
        case "circle":
            const radius = Math.min(w, h) / 2;
            ctx.arc(x + w/2, y + h/2, radius, 0, Math.PI * 2);
            break;
        case "rounded":
            ctx.roundRect(x, y, w, h, 20);
            break;
        case "heart":
            // Simple heart shape approximation
            ctx.moveTo(x + w/2, y + h * 0.2);
            ctx.bezierCurveTo(x + w * 0.8, y - h * 0.1, x + w * 1.1, y + h * 0.3, x + w/2, y + h * 0.8);
            ctx.bezierCurveTo(x - w * 0.1, y + h * 0.3, x + w * 0.2, y - h * 0.1, x + w/2, y + h * 0.2);
            break;
        case "star":
            const points = 5;
            const outerR = Math.min(w, h) / 2;
            const innerR = outerR * 0.4;
            const cx = x + w/2;
            const cy = y + h/2;
            
            for (let i = 0; i < points * 2; i++) {
                const radius = i % 2 === 0 ? outerR : innerR;
                const angle = (i * Math.PI) / points - Math.PI / 2;
                const px = cx + radius * Math.cos(angle);
                const py = cy + radius * Math.sin(angle);
                
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            break;
        case "polaroid":
            // Keep rectangular but add white border effect
            ctx.fillStyle = "#fff";
            ctx.fillRect(x - 5, y - 5, w + 10, h + 30);
            ctx.fillStyle = "#000";
            ctx.fillRect(x, y, w, h);
            break;
        default: // square
            ctx.rect(x, y, w, h);
    }
    
    ctx.closePath();
    ctx.clip();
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
    drawPhotoShape(ctx, x, y, w, h);
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
    ctx.restore();
}

function drawStickers(ctx, width, height) {
    stickers.forEach(sticker => {
        ctx.font = `${sticker.fontSize}px Arial`;
        ctx.fillText(sticker.emoji, sticker.x, sticker.y);
    });
}

function addSticker(emoji, x, y) {
    stickers.push({
        emoji: emoji,
        x: x,
        y: y,
        fontSize: 48
    });
    drawStrip();
}

// ==================== Main Rendering ====================
async function drawStrip() {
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

    // Load background image
    const bgImg = new Image();
    bgImg.src = `./assets/background/${backgroundImages[selectedBgIndex]}`;
    
    await new Promise((resolve) => {
        bgImg.onload = resolve;
        bgImg.onerror = resolve; // Continue even if image fails
    });

    await renderImagesSequentially(width, height, margin, headerH, slotW, slotH, spacing, count, bg, frame, accent, bgImg);
}

async function renderImagesSequentially(width, height, margin, headerH, slotW, slotH, spacing, count, bg, frame, accent, bgImg) {
    const ctx = resultCtx;
    ctx.clearRect(0, 0, width, height);
    
    // Draw background
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    
    // Draw background image if loaded
    if (bgImg.complete && bgImg.naturalWidth > 0) {
        ctx.globalAlpha = 0.3; // Make background image subtle
        ctx.drawImage(bgImg, 0, 0, width, height);
        ctx.globalAlpha = 1;
    }

    // Header with custom text or default
    ctx.fillStyle = accent;
    ctx.font = `bold ${Math.round(width * 0.04)}px ${customFont}`;
    ctx.textAlign = "center";
    ctx.fillText(customTextValue || "PHOTOBOOTH", width / 2, margin + 40);

    // Add date/time if enabled
    if (includeDate || includeTime) {
        const now = new Date();
        let dateTimeStr = '';
        if (includeDate) dateTimeStr += now.toLocaleDateString();
        if (includeTime) dateTimeStr += (includeDate ? ' ' : '') + now.toLocaleTimeString();
        
        ctx.font = `${Math.round(width * 0.02)}px ${customFont}`;
        ctx.fillStyle = accent;
        ctx.fillText(dateTimeStr, width / 2, margin + 80);
    }

    // Draw photo slots
    for (let i = 0; i < count; i++) {
        const y = headerH + margin + i * (slotH + spacing);
        const x = margin;

        // Draw frame
        ctx.fillStyle = frame;
        ctx.save();
        if (currentPhotoShape === "polaroid") {
            // Polaroid frame
            ctx.fillStyle = "#fff";
            roundRect(ctx, x - 8, y - 8, slotW + 16, slotH + 40, 12);
            ctx.fill();
            ctx.fillStyle = frame;
            roundRect(ctx, x, y, slotW, slotH, 8);
            ctx.fill();
        } else {
            roundRect(ctx, x, y, slotW, slotH, 28);
            ctx.fill();
        }
        ctx.restore();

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

    // Draw stickers
    drawStickers(ctx, width, height);

    // Overlay PNG
    if (overlayImage) {
        ctx.save();
        ctx.globalAlpha = overlayOpacity;
        ctx.drawImage(overlayImage, 0, 0, width, height);
        ctx.restore();
    }

    // Footer
    ctx.fillStyle = accent;
    ctx.font = `${Math.round(width * 0.02)}px ${customFont}`;
    ctx.textAlign = "center";
    ctx.fillText("Made with Photobooth Pro", width / 2, height - margin);

    downloadBtn.disabled = capturedImages.length === 0;
    printBtn.disabled = capturedImages.length === 0;
}

// ==================== Capture Flow ====================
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
        setStatus("All photos captured. You can now customize, download, or print.");
        captureBtn.disabled = true;
    }

    busy = false;
}

// ==================== UI Update Functions ====================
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

function updateButtons() {
    const hasOne = capturedImages.length > 0;
    retakeBtn.disabled = !hasOne;
    downloadBtn.disabled = !hasOne;
    printBtn.disabled = !hasOne;
}

// ==================== Action Handlers ====================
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
                    body { margin: 0; display: grid; place-items: center; min-height: 100vh; background: #fff; }
                    img { max-width: 100%; height: auto; }
                </style>
            </head>
            <body>
                <img src="${dataUrl}" />
                <script>window.onload = () => window.print();</script>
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
    stickers = [];
    resultCtx.clearRect(0, 0, resultCanvas.width, resultCanvas.height);
    updateButtons();
    captureBtn.disabled = false;
    setStatus("Reset complete. Choose settings and capture again.");
    drawStrip();
}

// ==================== Overlay Functions ====================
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

// ==================== Template Background ====================
function displaySampleBg() {
    sampleBg.innerHTML = "";
    backgroundImages.forEach((src, index) => {
        const div = document.createElement("div");
        div.className = "sampleBg";
        div.style.backgroundImage = `url(./assets/background/${src})`;
        div.addEventListener("click", () => {
            selectedBgIndex = index;
            drawStrip();
            
            // Update selected state
            document.querySelectorAll('.sampleBg').forEach(el => {
                el.style.borderColor = 'rgb(247, 245, 245)';
            });
            div.style.borderColor = '#22c55e';
        });
        sampleBg.appendChild(div);
    });
}

// ==================== Event Listeners ====================
// Camera controls
startBtn.addEventListener("click", startCamera);
captureBtn.addEventListener("click", captureWithCountdown);
downloadBtn.addEventListener("click", downloadPNG);
resetBtn.addEventListener("click", resetAll);
retakeBtn.addEventListener("click", retakeLastPhoto);
printBtn.addEventListener("click", printCanvas);
fullscreenBtn.addEventListener("click", toggleFullscreen);

// Camera-specific controls
swapCamerasBtn.addEventListener("click", () => {
    // Swap video elements
    const tempStream = streams[0];
    streams[0] = streams[1];
    streams[1] = tempStream;
    
    video0.srcObject = streams[0];
    video1.srcObject = streams[1];
    
    setStatus("Cameras swapped");
});

mirrorToggleBtn.addEventListener("click", () => {
    mirrorEnabled = !mirrorEnabled;
    mirrorToggleBtn.textContent = mirrorEnabled ? "Mirror: ON" : "Mirror: OFF";
    updateMirror();
});

addCameraBtn.addEventListener("click", () => {
    setStatus("Multi-camera mode active. Use swap to change positions.");
});

// Settings listeners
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

// Customization listeners
frameColorBtns.forEach(btn => {
    btn.addEventListener("click", () => {
        const color = btn.dataset.frame;
        const colorMap = {
            'white': '#ffffff',
            'black': '#000000',
            'pastel': '#f9a8d4',
            'neon': '#22c55e',
            'vintage': '#b45309'
        };
        currentFrameColor = colorMap[color] || '#ffffff';
        drawStrip();
        
        // Update selected state
        frameColorBtns.forEach(b => b.classList.remove('ring-2', 'ring-indigo-500'));
        btn.classList.add('ring-2', 'ring-indigo-500');
    });
});

photoShapeBtns.forEach(btn => {
    btn.addEventListener("click", () => {
        currentPhotoShape = btn.dataset.shape;
        drawStrip();
        
        // Update selected state
        photoShapeBtns.forEach(b => b.classList.remove('bg-indigo-600', 'text-white'));
        btn.classList.add('bg-indigo-600', 'text-white');
    });
});

customText.addEventListener("input", (e) => {
    customTextValue = e.target.value;
    drawStrip();
});

textFont.addEventListener("change", (e) => {
    customFont = e.target.value;
    drawStrip();
});

textColor.addEventListener("input", (e) => {
    customTextColor = e.target.value;
    drawStrip();
});

addDate.addEventListener("change", (e) => {
    includeDate = e.target.checked;
    drawStrip();
});

addTime.addEventListener("change", (e) => {
    includeTime = e.target.checked;
    drawStrip();
});

applyCustomizationsBtn.addEventListener("click", drawStrip);

// Sticker drag and drop
stickerDragElements.forEach(sticker => {
    sticker.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', sticker.dataset.emoji);
    });
});

resultCanvas.addEventListener('dragover', (e) => {
    e.preventDefault();
});

resultCanvas.addEventListener('drop', (e) => {
    e.preventDefault();
    const rect = resultCanvas.getBoundingClientRect();
    const scaleX = resultCanvas.width / rect.width;
    const scaleY = resultCanvas.height / rect.height;
    
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    const emoji = e.dataTransfer.getData('text/plain');
    
    if (emoji) {
        addSticker(emoji, x, y);
    }
});

// Overlay listeners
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

// Fullscreen change listener
document.addEventListener("fullscreenchange", () => {
    const isFs = !!document.fullscreenElement;
    document.body.classList.toggle("is-fullscreen", isFs);
    fullscreenBtn.textContent = isFs ? "Exit Fullscreen" : "Fullscreen";
});

// ==================== Initialization ====================
(function init() {
    const { width, height } = parseCanvasSize();
    resultCanvas.width = width;
    resultCanvas.height = height;
    updateButtons();
    drawStrip();
    displaySampleBg();
    
    // Set initial active camera
    setActiveCamera(0);
    
    // Set initial mirror state
    mirrorToggleBtn.textContent = mirrorEnabled ? "Mirror: ON" : "Mirror: OFF";
    
    // Set initial shape button
    document.querySelector('[data-shape="square"]').classList.add('bg-indigo-600', 'text-white');
})();