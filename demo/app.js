const $ = (selector) => document.querySelector(selector);

const state = {
  source: { image: null, name: "示例：原始照片" },
  target: { image: null, name: "示例：电影暖色" },
  view: "result",
  intensity: 38,
  exposure: 0,
  saturation: 6,
  protectSkin: true,
  protectHighlights: true,
  protectShadows: true,
  colorOnly: false,
  smartAssist: true,
  pairCompatible: false,
  splitPosition: 50,
  renderQueued: false,
  transform: { gain: [1.06, 0.94, 0.82], offset: [7, 4, 2], lumaDelta: 0.04, temperature: 18, curves: null },
};

const canvases = { source: $("#sourceCanvas"), target: $("#targetCanvas"), result: $("#resultCanvas") };
const contexts = Object.fromEntries(Object.entries(canvases).map(([key, canvas]) => [key, canvas.getContext("2d", { willReadFrequently: true })]));

function makeSample(width = 1000, height = 660, variant = "source") {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(width, height);
  const data = image.data;
  const warm = variant === "target";
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const t = y / height;
      const horizon = Math.max(0, 1 - Math.abs(y / height - 0.53) * 3.2);
      const grain = Math.sin(x * 0.071 + y * 0.023) * 2.1;
      let r = 24 + 33 * (1 - t) + 25 * horizon + grain;
      let g = 31 + 34 * (1 - t) + 27 * horizon + grain;
      let b = 36 + 40 * (1 - t) + 30 * horizon + grain;
      if (warm) { r += 25; g += 8; b -= 8; }
      const dx = (x - width * 0.58) / (width * 0.23), dy = (y - height * 0.49) / (height * 0.37);
      const person = dx * dx + dy * dy < 1;
      if (person) { r = warm ? 188 + grain : 143 + grain; g = warm ? 112 + grain : 87 + grain; b = warm ? 75 + grain : 67 + grain; }
      const sun = ((x - width * 0.21) / (width * 0.11)) ** 2 + ((y - height * 0.2) / (height * 0.11)) ** 2 < 1;
      if (sun) { r = warm ? 246 : 220; g = warm ? 180 : 166; b = warm ? 104 : 127; }
      const ground = y > height * 0.68;
      if (ground) { r *= warm ? 1.12 : .86; g *= warm ? .82 : .94; b *= warm ? .64 : .9; }
      const index = (y * width + x) * 4;
      data[index] = Math.max(0, Math.min(255, r)); data[index + 1] = Math.max(0, Math.min(255, g)); data[index + 2] = Math.max(0, Math.min(255, b)); data[index + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function drawSourceCanvas(canvasKey, image) {
  const canvas = canvases[canvasKey]; const ctx = contexts[canvasKey];
  const rect = canvas.parentElement.getBoundingClientRect();
  const ratio = image.width / image.height; const targetRatio = rect.width / rect.height;
  canvas.width = Math.max(1, Math.round(rect.width * devicePixelRatio)); canvas.height = Math.max(1, Math.round(rect.height * devicePixelRatio));
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); ctx.clearRect(0, 0, rect.width, rect.height);
  let drawWidth = rect.width, drawHeight = rect.width / ratio;
  if (drawHeight < rect.height) { drawHeight = rect.height; drawWidth = rect.height * ratio; }
  ctx.drawImage(image, (rect.width - drawWidth) / 2, (rect.height - drawHeight) / 2, drawWidth, drawHeight);
  canvas.classList.remove("is-empty");
}

function drawContained(ctx, image, width, height) {
  const ratio = image.width / image.height;
  let drawWidth = width;
  let drawHeight = width / ratio;
  if (drawHeight > height) { drawHeight = height; drawWidth = height * ratio; }
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
}

function sourceImageFromCanvas(canvas) {
  const image = new Image(); image.src = canvas.toDataURL("image/png"); return image;
}

function updateMeta(side, image) {
  const name = side === "source" ? $("#sourceName") : $("#targetName");
  const info = side === "source" ? $("#sourceInfo") : $("#targetInfo");
  name.textContent = state[side].name; info.textContent = `${image.width} × ${image.height}`;
}

function imageToData(image, width = 96, height = 64) {
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d"); ctx.drawImage(image, 0, 0, width, height); return ctx.getImageData(0, 0, width, height).data;
}

function analyzePair() {
  const sourceData = imageToData(state.source.image); const targetData = imageToData(state.target.image);
  const sourceMean = [0, 0, 0]; const targetMean = [0, 0, 0]; let sourceLuma = 0; let targetLuma = 0; const sourceLumas = []; const targetLumas = [];
  for (let i = 0; i < sourceData.length; i += 4) {
    sourceMean[0] += sourceData[i]; sourceMean[1] += sourceData[i + 1]; sourceMean[2] += sourceData[i + 2];
    targetMean[0] += targetData[i]; targetMean[1] += targetData[i + 1]; targetMean[2] += targetData[i + 2];
    const sourcePixelLuma = sourceData[i] * .2126 + sourceData[i + 1] * .7152 + sourceData[i + 2] * .0722;
    const targetPixelLuma = targetData[i] * .2126 + targetData[i + 1] * .7152 + targetData[i + 2] * .0722;
    sourceLuma += sourcePixelLuma; targetLuma += targetPixelLuma; sourceLumas.push(sourcePixelLuma); targetLumas.push(targetPixelLuma);
  }
  const count = sourceData.length / 4; sourceMean.forEach((_, i) => { sourceMean[i] /= count; targetMean[i] /= count; }); sourceLuma /= count; targetLuma /= count;
  const gain = sourceMean.map((value, i) => Math.max(.6, Math.min(1.55, targetMean[i] / Math.max(1, value))));
  const offset = targetMean.map((value, i) => Math.max(-32, Math.min(32, (value - sourceMean[i]) * .28)));
  const temperature = Math.round(((targetMean[0] - targetMean[2]) - (sourceMean[0] - sourceMean[2])) / 3);
  const curves = [0, 1, 2].map((channel) => {
    const sums = Array.from({ length: 16 }, () => ({ total: 0, count: 0 }));
    for (let i = 0; i < sourceData.length; i += 4) {
      const sourceValue = sourceData[i + channel]; const targetValue = targetData[i + channel];
      const bin = Math.min(15, Math.floor(sourceValue / 256 * 16)); sums[bin].total += targetValue; sums[bin].count += 1;
    }
    const values = sums.map((item, index) => item.count ? item.total / item.count : index / 15 * 255);
    for (let index = 1; index < values.length; index += 1) if (!sums[index].count) values[index] = values[index - 1];
    return [0, ...values, 255];
  });
  const sourceVariance = sourceLumas.reduce((sum, value) => sum + (value - sourceLuma) ** 2, 0);
  const targetVariance = targetLumas.reduce((sum, value) => sum + (value - targetLuma) ** 2, 0);
  const covariance = sourceLumas.reduce((sum, value, index) => sum + (value - sourceLuma) * (targetLumas[index] - targetLuma), 0);
  const correlation = covariance / Math.sqrt(Math.max(1, sourceVariance * targetVariance));
  const aspectSimilarity = Math.min(state.source.image.width / state.source.image.height, state.target.image.width / state.target.image.height) / Math.max(state.source.image.width / state.source.image.height, state.target.image.width / state.target.image.height);
  // Style transfer is the default. Pixel curves remain available for analysis only.
  state.pairCompatible = false;
  const targetChroma = targetMean.map((value) => Math.max(.82, Math.min(1.18, value / Math.max(1, targetLuma))));
  state.transform = { gain, offset, lumaDelta: (targetLuma - sourceLuma) / 255, temperature, curves, correlation, targetChroma };
  updateAssistUI();
  updateInsights(); renderResult();
}

function curveSample(curve, value) {
  const position = Math.max(0, Math.min(1, value / 255)) * (curve.length - 1);
  const lower = Math.floor(position); const upper = Math.min(curve.length - 1, lower + 1); const fraction = position - lower;
  return curve[lower] + (curve[upper] - curve[lower]) * fraction;
}

function applyPixel(r, g, b) {
  const { gain, offset } = state.transform; const intensity = state.intensity / 100;
  const colorOnly = state.colorOnly;
  const exposure = colorOnly ? 0 : state.exposure / 100;
  const brightness = Math.pow(2, exposure);
  const luma = r * .2126 + g * .7152 + b * .0722;
  const safeTarget = state.transform.targetChroma || [1, 1, 1];
  const sourceLuma = Math.max(1, luma);
  const sourceChroma = [r / sourceLuma, g / sourceLuma, b / sourceLuma];
  const styleStrength = .34;
  const safeMapped = [
    sourceLuma * (sourceChroma[0] * (1 - styleStrength) + safeTarget[0] * styleStrength),
    sourceLuma * (sourceChroma[1] * (1 - styleStrength) + safeTarget[1] * styleStrength),
    sourceLuma * (sourceChroma[2] * (1 - styleStrength) + safeTarget[2] * styleStrength),
  ];
  const mapped = safeMapped;
  let rr = r + (mapped[0] - r) * intensity;
  let gg = g + (mapped[1] - g) * intensity;
  let bb = b + (mapped[2] - b) * intensity;
  const mappedLuma = rr * .2126 + gg * .7152 + bb * .0722;
  const chromaWeight = state.protectHighlights && mappedLuma > 220 ? .08 : state.protectShadows && mappedLuma < 30 ? .12 : 1;
  rr = r + (rr - r) * chromaWeight; gg = g + (gg - g) * chromaWeight; bb = b + (bb - b) * chromaWeight;
  rr *= brightness; gg *= brightness; bb *= brightness;
  const saturation = 1 + state.saturation / 100;
  const nextLuma = rr * .2126 + gg * .7152 + bb * .0722;
  rr = nextLuma + (rr - nextLuma) * saturation; gg = nextLuma + (gg - nextLuma) * saturation; bb = nextLuma + (bb - nextLuma) * saturation;
  rr = r + Math.max(-42, Math.min(42, rr - r));
  gg = g + Math.max(-42, Math.min(42, gg - g));
  bb = b + Math.max(-42, Math.min(42, bb - b));
  if (state.protectSkin && rr > gg * 1.28 && gg > bb * 1.12) { rr = rr * .84 + r * .16; gg = gg * .9 + g * .1; bb = bb * .92 + b * .08; }
  return [Math.max(0, Math.min(255, rr)), Math.max(0, Math.min(255, gg)), Math.max(0, Math.min(255, bb))];
}

function updateAssistUI() {
  const card = $("#aiAssistCard"); const title = $("#aiModeTitle"); const text = $("#aiModeText");
  const safe = true;
  card.classList.toggle("is-pair", !safe);
  title.textContent = "AI辅助：安全风格提取";
  text.textContent = "目标图仅提供色温、色相和饱和度参考，保留原图明暗、结构与高光细节。已禁用逐像素映射。";
  $("#statusText").textContent = "已启用安全风格模式";
}

function renderResult() {
  const processWidth = Math.min(900, Math.max(480, Math.round((canvases.result.parentElement.getBoundingClientRect().width || 640) * devicePixelRatio))); const processHeight = Math.max(1, Math.round(processWidth / (state.source.image.width / state.source.image.height)));
  const sourceCanvas = document.createElement("canvas"); sourceCanvas.width = processWidth; sourceCanvas.height = processHeight; const sourceCtx = sourceCanvas.getContext("2d"); drawContained(sourceCtx, state.source.image, processWidth, processHeight);
  const sourceData = sourceCtx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height); const processedCanvas = document.createElement("canvas"); processedCanvas.width = processWidth; processedCanvas.height = processHeight; const processedCtx = processedCanvas.getContext("2d");
  const sourceDataArray = sourceData.data;
  const processedData = processedCtx.createImageData(processWidth, processHeight);
  for (let y = 0; y < processHeight; y += 1) for (let x = 0; x < processWidth; x += 1) { const si = (y * processWidth + x) * 4; const [r, g, b] = applyPixel(sourceDataArray[si], sourceDataArray[si + 1], sourceDataArray[si + 2]); processedData.data[si] = r; processedData.data[si + 1] = g; processedData.data[si + 2] = b; processedData.data[si + 3] = 255; }
  processedCtx.putImageData(processedData, 0, 0);
  const resultCanvas = canvases.result; const rect = resultCanvas.parentElement.getBoundingClientRect(); resultCanvas.width = Math.max(1, Math.round(rect.width * devicePixelRatio)); resultCanvas.height = Math.max(1, Math.round(rect.height * devicePixelRatio)); resultCanvas.parentElement.style.setProperty("--media-ratio", `${state.source.image.width / state.source.image.height}`); $("#resultSize").textContent = `预览 ${Math.round(rect.width)} × ${Math.round(rect.height)}`; const resultCtx = contexts.result; resultCtx.setTransform(1, 0, 0, 1, 0, 0); drawContained(resultCtx, processedCanvas, resultCanvas.width, resultCanvas.height); updateResultView(); pulseUpdated();
}

function updateResultView() {
  const resultCanvas = canvases.result; const sourceCanvas = canvases.source; const stage = $("#resultStage"); const line = $("#splitLine");
  stage.dataset.view = state.view; line.hidden = state.view !== "split";
  if (state.view === "original") { resultCanvas.style.opacity = "0"; } else { resultCanvas.style.opacity = "1"; }
  if (!stage.querySelector("#resultMirror")) { const mirror = document.createElement("canvas"); mirror.id = "resultMirror"; mirror.setAttribute("aria-hidden", "true"); mirror.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none;opacity:0"; stage.appendChild(mirror); }
  const mirror = $("#resultMirror"); const mirrorCtx = mirror.getContext("2d"); mirror.width = resultCanvas.width; mirror.height = resultCanvas.height; drawContained(mirrorCtx, state.source.image, mirror.width, mirror.height); mirror.style.opacity = state.view === "original" || state.view === "split" ? "1" : "0"; mirror.style.clipPath = `inset(0 ${100 - state.splitPosition}% 0 0)`; line.style.display = state.view === "split" ? "block" : "none"; line.style.left = `${state.splitPosition}%`; line.setAttribute("aria-valuenow", String(Math.round(state.splitPosition)));
}

function scheduleRender() {
  if (state.renderQueued) return;
  state.renderQueued = true;
  requestAnimationFrame(() => { state.renderQueued = false; renderResult(); });
}

function setSplitPosition(clientX) {
  const stage = $("#resultStage"); const rect = stage.getBoundingClientRect();
  state.splitPosition = Math.max(2, Math.min(98, (clientX - rect.left) / rect.width * 100));
  updateResultView();
}

function setupSplitDrag() {
  const line = $("#splitLine"); const stage = $("#resultStage");
  line.addEventListener("pointerdown", (event) => { if (state.view !== "split") return; line.setPointerCapture(event.pointerId); line.classList.add("is-dragging"); setSplitPosition(event.clientX); });
  line.addEventListener("pointermove", (event) => { if (line.hasPointerCapture(event.pointerId)) setSplitPosition(event.clientX); });
  line.addEventListener("pointerup", (event) => { if (line.hasPointerCapture(event.pointerId)) line.releasePointerCapture(event.pointerId); line.classList.remove("is-dragging"); });
  line.addEventListener("keydown", (event) => { if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return; event.preventDefault(); state.splitPosition = Math.max(2, Math.min(98, state.splitPosition + (event.key === "ArrowRight" ? 2 : -2))); updateResultView(); });
  stage.addEventListener("pointerdown", (event) => { if (state.view === "split" && event.target !== line && !line.contains(event.target)) setSplitPosition(event.clientX); });
}

function pulseUpdated() { const badge = $("#processingBadge"); badge.classList.remove("visible"); requestAnimationFrame(() => badge.classList.add("visible")); clearTimeout(pulseUpdated.timer); pulseUpdated.timer = setTimeout(() => badge.classList.remove("visible"), 1100); }

function updateInsights() {
  const { lumaDelta, temperature } = state.transform; const luma = lumaDelta > .015 ? "中间调提亮" : lumaDelta < -.015 ? "中间调压暗" : "亮度基本一致"; $("#lumaMetric").textContent = luma; $("#tempMetric").textContent = `${temperature >= 0 ? "暖" : "冷"} ${Math.abs(Math.round(temperature))}`; $("#satMetric").textContent = state.saturation >= 0 ? `增加 ${state.saturation}%` : `降低 ${Math.abs(state.saturation)}%`; $("#lumaBar").style.width = `${Math.max(22, Math.min(90, 50 + lumaDelta * 100))}%`; $("#tempBar").style.width = `${Math.max(22, Math.min(90, 50 + temperature))}%`; $("#satBar").style.width = `${Math.max(22, Math.min(90, 48 + state.saturation))}%`; $("#insightFoot").textContent = state.protectHighlights ? "建议：保持高光保护，避免暖色溢出。" : "提示：当前未保护高光，建议检查亮部细节。"; const bars = $("#histogramBars"); bars.innerHTML = ""; for (let i = 0; i < 30; i += 1) { const bar = document.createElement("i"); bar.className = "bar"; bar.style.height = `${24 + Math.abs(Math.sin(i * .78 + state.intensity / 30)) * 58}%`; bars.appendChild(bar); } }

function loadImage(side, file) { if (!file || !file.type.startsWith("image/")) return; const image = new Image(); image.onload = () => { state[side].image = image; state[side].name = file.name; drawSourceCanvas(side, image); updateMeta(side, image); if (side === "source") renderResult(); analyzePair(); setStatus(state.smartAssist && !state.pairCompatible ? "已启用安全模式" : `${side === "source" ? "原图" : "目标图"} 已更新`); }; image.src = URL.createObjectURL(file); }

function setStatus(message) { $("#statusText").textContent = message; }

function exportCube() { const size = 33; const lines = ["TITLE \"AI追色 Demo LUT\"", `LUT_3D_SIZE ${size}`, "DOMAIN_MIN 0.0 0.0 0.0", "DOMAIN_MAX 1.0 1.0 1.0", ""]; for (let b = 0; b < size; b += 1) for (let g = 0; g < size; g += 1) for (let r = 0; r < size; r += 1) { const [rr, gg, bb] = applyPixel(r / (size - 1) * 255, g / (size - 1) * 255, b / (size - 1) * 255); lines.push(`${(rr / 255).toFixed(6)} ${(gg / 255).toFixed(6)} ${(bb / 255).toFixed(6)}`); } const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }); const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = "ai追色_demo_33.cube"; link.click(); URL.revokeObjectURL(link.href); toast("已生成 33³ .cube LUT，可在 Photoshop 中加载"); }

function exportImage() {
  const width = state.source.image.naturalWidth || state.source.image.width; const height = state.source.image.naturalHeight || state.source.image.height;
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height; const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const source = document.createElement("canvas"); source.width = width; source.height = height; const sourceCtx = source.getContext("2d", { willReadFrequently: true }); sourceCtx.drawImage(state.source.image, 0, 0, width, height);
  const pixels = sourceCtx.getImageData(0, 0, width, height); for (let index = 0; index < pixels.data.length; index += 4) { const [r, g, b] = applyPixel(pixels.data[index], pixels.data[index + 1], pixels.data[index + 2]); pixels.data[index] = r; pixels.data[index + 1] = g; pixels.data[index + 2] = b; }
  ctx.putImageData(pixels, 0, 0); canvas.toBlob((blob) => { const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `ai追色_${state.source.name.replace(/\.[^.]+$/, "") || "结果"}.png`; link.click(); URL.revokeObjectURL(link.href); toast("已导出追色结果 PNG"); }, "image/png");
}

function toast(message) { const element = $("#toast"); element.textContent = message; element.classList.add("visible"); clearTimeout(toast.timer); toast.timer = setTimeout(() => element.classList.remove("visible"), 2600); }

function reset() { state.source.image = makeSample(1000, 660, "source"); state.target.image = makeSample(1000, 660, "target"); state.source.name = "示例：原始照片"; state.target.name = "示例：电影暖色"; state.intensity = 38; state.exposure = 0; state.saturation = 4; state.protectSkin = true; state.protectHighlights = true; state.protectShadows = true; state.colorOnly = false; state.smartAssist = true; $("#intensity").value = 38; $("#exposure").value = 0; $("#saturation").value = 4; $("#protectSkin").checked = true; $("#protectHighlights").checked = true; $("#protectShadows").checked = true; $("#colorOnly").checked = false; $("#smartAssist").checked = true; drawSourceCanvas("source", state.source.image); drawSourceCanvas("target", state.target.image); updateMeta("source", state.source.image); updateMeta("target", state.target.image); analyzePair(); setStatus("已启用安全风格模式"); }

function setupUpload(side) { const input = $(`#${side}Input`); $(`[data-upload="${side}"]`).addEventListener("click", () => input.click()); input.addEventListener("change", () => loadImage(side, input.files[0])); const zone = $(`[data-drop-zone="${side}"]`); ["dragenter", "dragover"].forEach((eventName) => zone.addEventListener(eventName, (event) => { event.preventDefault(); zone.classList.add("is-dragging"); })); ["dragleave", "drop"].forEach((eventName) => zone.addEventListener(eventName, (event) => { event.preventDefault(); zone.classList.remove("is-dragging"); })); zone.addEventListener("drop", (event) => loadImage(side, event.dataTransfer.files[0])); }

function wireControls() { $("#intensity").addEventListener("input", (event) => { state.intensity = Number(event.target.value); $("#intensityValue").textContent = `${state.intensity}%`; scheduleRender(); }); $("#exposure").addEventListener("input", (event) => { state.exposure = Number(event.target.value); $("#exposureValue").textContent = state.exposure > 0 ? `+${state.exposure}` : state.exposure; scheduleRender(); }); $("#saturation").addEventListener("input", (event) => { state.saturation = Number(event.target.value); $("#saturationValue").textContent = state.saturation > 0 ? `+${state.saturation}` : state.saturation; updateInsights(); scheduleRender(); }); ["protectSkin", "protectHighlights", "protectShadows", "colorOnly", "smartAssist"].forEach((id) => $(`#${id}`).addEventListener("change", (event) => { state[id] = event.target.checked; updateAssistUI(); updateInsights(); scheduleRender(); })); document.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click", () => { state.view = button.dataset.view; document.querySelectorAll("[data-view]").forEach((item) => item.classList.toggle("active", item === button)); updateResultView(); })); $("#exportButton").addEventListener("click", exportCube); $("#exportImageButton").addEventListener("click", exportImage); $("#resetButton").addEventListener("click", reset); }

setupUpload("source"); setupUpload("target"); wireControls(); setupSplitDrag(); window.addEventListener("resize", () => { if (state.source.image) { drawSourceCanvas("source", state.source.image); drawSourceCanvas("target", state.target.image); scheduleRender(); } }); reset();
