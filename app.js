"use strict";
const get = id => document.getElementById(id);
const video = get("video"), status = get("status"), progress = get("progress");
const startButton = get("start"), stopButton = get("stop"), save = get("save");
const canvas = document.createElement("canvas");
const ctx = canvas.getContext("2d", {willReadFrequently:true});
let stream = null, scanId = 0, lastScan = 0;
let transfer = null, checking = false, complete = false, url = null;

function reset() {
  transfer = null;
  checking = complete = false;
  if (url) URL.revokeObjectURL(url);
  url = null;
  save.hidden = true;
  save.removeAttribute("href");
  progress.max = 1;
  progress.value = 0;
  status.textContent = "첫 QR을 기다립니다.";
}

async function finish(t) {
  checking = true;
  status.textContent = "파일 무결성을 확인하는 중입니다.";
  try {
    const bytes = await t.verify();
    if (t !== transfer) return;
    url = URL.createObjectURL(new Blob([bytes], {type:"application/octet-stream"}));
    save.href = url;
    save.download = QF1.safeName(t.meta.name);
    save.hidden = false;
    complete = true;
    status.textContent = t.meta.name + " 수신 완료 · SHA-256 일치";
    stop();
  } catch (_) {
    if (t !== transfer) return;
    reset();
    status.textContent = "무결성 확인에 실패했습니다. 송신기가 첫 QR을 다시 표시할 때까지 기다리세요.";
  } finally {
    if (t === transfer) checking = false;
  }
}

function accept(raw) {
  if (checking || complete) return;
  const p = QF1.parse(raw);
  if (!p) return;
  if (p.type === "M") {
    if (transfer) return;
    transfer = new QF1.Transfer(p);
    progress.max = p.total || 1;
    status.textContent = p.name + " · 0 / " + p.total + " 조각";
  } else if (transfer && transfer.add(p)) {
    progress.value = transfer.parts.size;
    status.textContent = transfer.meta.name + " · " + transfer.parts.size + " / " + transfer.meta.total + " 조각";
  }
  if (transfer && transfer.parts.size === transfer.meta.total) finish(transfer);
}

function scan(now) {
  if (!stream) return;
  scanId = requestAnimationFrame(scan);
  if (now-lastScan < 100 || video.readyState < 2 || !video.videoWidth) return;
  lastScan = now;
  const factor = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
  const w = Math.round(video.videoWidth*factor), h = Math.round(video.videoHeight*factor);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  ctx.drawImage(video, 0, 0, w, h);
  const result = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, {inversionAttempts:"dontInvert"});
  if (result) accept(result.data);
}

function stop() {
  cancelAnimationFrame(scanId);
  if (stream) stream.getTracks().forEach(track => track.stop());
  stream = null;
  video.srcObject = null;
  startButton.disabled = false;
  stopButton.disabled = true;
}

startButton.onclick = async () => {
  if (!navigator.mediaDevices || !globalThis.crypto?.subtle) {
    status.textContent = "카메라를 사용할 수 있는 HTTPS 주소에서 열어 주세요.";
    return;
  }
  if (typeof jsQR !== "function") {
    status.textContent = "QR 판독기가 로드되지 않았습니다. 수신기 폴더 전체를 배포했는지 확인해 주세요.";
    return;
  }
  if (complete) reset();
  startButton.disabled = true;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio:false, video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}}
    });
    video.srcObject = stream;
    await video.play();
    stopButton.disabled = false;
    scanId = requestAnimationFrame(scan);
  } catch (e) {
    stop();
    status.textContent = "카메라를 열 수 없습니다 (" + e.name + "). 브라우저 권한을 확인해 주세요.";
  }
};
stopButton.onclick = stop;
get("reset").onclick = reset;
window.addEventListener("pagehide", stop);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
