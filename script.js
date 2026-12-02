(() => {
  "use strict";

  const W = 640, H = 480;
  const SHOTS = 4;
  const COUNTDOWN_SECONDS = 3;

  // ---------- Elements ----------
  const $ = (id) => document.getElementById(id);
  const preview = $("preview");
  const ctx = preview.getContext("2d", { willReadFrequently: true });
  const stripCanvas = $("strip");
  const stripWrap = $("stripWrap");
  const countdownEl = $("countdown");
  const flashEl = $("flash");
  const message = $("message");
  const messageText = $("messageText");
  const startBtn = $("startBtn");
  const snapBtn = $("snapBtn");
  const downloadBtn = $("downloadBtn");
  const retakeBtn = $("retakeBtn");
  const mirrorInput = $("mirror");
  const progress = $("progress");

  const video = document.createElement("video");
  video.playsInline = true;
  video.muted = true;

  // ---------- Filters ----------
  // Pixel filters edit the RGBA array in place.
  const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

  const FILTERS = {
    normal: { label: "Normal" },
    mono: {
      label: "Mono",
      apply(d) {
        for (let i = 0; i < d.length; i += 4) {
          const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          d[i] = d[i + 1] = d[i + 2] = g;
        }
      },
    },
    sepia: {
      label: "Sepia",
      apply(d) {
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          d[i] = clamp(0.393 * r + 0.769 * g + 0.189 * b);
          d[i + 1] = clamp(0.349 * r + 0.686 * g + 0.168 * b);
          d[i + 2] = clamp(0.272 * r + 0.534 * g + 0.131 * b);
        }
      },
    },
    invert: {
      label: "Invert",
      apply(d) {
        for (let i = 0; i < d.length; i += 4) {
          d[i] = 255 - d[i];
          d[i + 1] = 255 - d[i + 1];
          d[i + 2] = 255 - d[i + 2];
        }
      },
    },
    pop: {
      label: "Pop",
      apply(d) {
        for (let i = 0; i < d.length; i += 4) {
          const avg = (d[i] + d[i + 1] + d[i + 2]) / 3;
          for (let c = 0; c < 3; c++) {
            const saturated = avg + (d[i + c] - avg) * 1.8;
            d[i + c] = clamp((saturated - 128) * 1.25 + 128);
          }
        }
      },
    },
    poster: {
      label: "Poster",
      apply(d) {
        const step = 64;
        for (let i = 0; i < d.length; i += 4) {
          d[i] = Math.round(d[i] / step) * step;
          d[i + 1] = Math.round(d[i + 1] / step) * step;
          d[i + 2] = Math.round(d[i + 2] / step) * step;
        }
      },
    },
    thermal: {
      label: "Thermal",
      apply(d) {
        for (let i = 0; i < d.length; i += 4) {
          const t = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
          d[i] = clamp(255 * Math.min(1, t * 2));
          d[i + 1] = clamp(255 * (t < 0.5 ? t * 0.6 : (t - 0.5) * 2));
          d[i + 2] = clamp(255 * Math.max(0, 0.8 - t * 1.6));
        }
      },
    },
    pixel: { label: "Pixel", pixelate: 10 },
  };

  // ---------- Strip frames ----------
  const FRAMES = [
    { name: "White", bg: "#fbfaf7", fg: "#14122b" },
    { name: "Black", bg: "#14122b", fg: "#fbfaf7" },
    { name: "Pink", bg: "#ff5c8a", fg: "#ffffff" },
    { name: "Yellow", bg: "#ffd23f", fg: "#14122b" },
  ];

  // ---------- State ----------
  const state = {
    stream: null,
    filter: "normal",
    frame: 0,
    shots: [],
    busy: false,
  };

  const tiny = document.createElement("canvas");
  const tinyCtx = tiny.getContext("2d");

  // ---------- Camera ----------
  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showMessage("This browser can't access a camera. Try a recent Chrome, Edge, Firefox or Safari.", false);
      return;
    }
    try {
      state.stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: false,
      });
      video.srcObject = state.stream;
      await video.play();
      message.classList.add("hidden");
      snapBtn.disabled = false;
      requestAnimationFrame(render);
    } catch (err) {
      const denied = err && (err.name === "NotAllowedError" || err.name === "SecurityError");
      showMessage(
        denied
          ? "Camera access is blocked. Allow it in your browser's address bar, then try again."
          : "No camera found. Connect one, then try again.",
        true
      );
    }
  }

  function showMessage(text, canRetry) {
    messageText.textContent = text;
    startBtn.hidden = !canRetry;
    startBtn.textContent = "Try again";
    message.classList.remove("hidden");
  }

  // ---------- Rendering ----------
  // Draws the current video frame to `target`, cropped to cover W x H.
  function drawFrame(target) {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return;

    const scale = Math.max(W / vw, H / vh);
    const sw = W / scale, sh = H / scale;
    const sx = (vw - sw) / 2, sy = (vh - sh) / 2;
    const f = FILTERS[state.filter];

    target.save();
    if (mirrorInput.checked) {
      target.translate(W, 0);
      target.scale(-1, 1);
    }

    if (f.pixelate) {
      tiny.width = Math.round(W / f.pixelate);
      tiny.height = Math.round(H / f.pixelate);
      tinyCtx.drawImage(video, sx, sy, sw, sh, 0, 0, tiny.width, tiny.height);
      target.imageSmoothingEnabled = false;
      target.drawImage(tiny, 0, 0, W, H);
      target.imageSmoothingEnabled = true;
    } else {
      target.drawImage(video, sx, sy, sw, sh, 0, 0, W, H);
    }
    target.restore();

    if (f.apply) {
      const img = target.getImageData(0, 0, W, H);
      f.apply(img.data);
      target.putImageData(img, 0, 0);
    }
  }

  function render() {
    if (!state.stream) return;
    if (video.readyState >= 2) drawFrame(ctx);
    requestAnimationFrame(render);
  }

  // ---------- Capture ----------
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function snapshot() {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    c.getContext("2d").drawImage(preview, 0, 0);
    return c;
  }

  function flash() {
    flashEl.classList.remove("go");
    void flashEl.offsetWidth; // restart animation
    flashEl.classList.add("go");
  }

  async function runSession() {
    if (state.busy || !state.stream) return;
    state.busy = true;
    setControls(false);
    state.shots = [];

    for (let i = 1; i <= SHOTS; i++) {
      progress.textContent = `Photo ${i} of ${SHOTS}`;
      for (let s = COUNTDOWN_SECONDS; s >= 1; s--) {
        countdownEl.textContent = s;
        await wait(1000);
      }
      countdownEl.textContent = "";
      flash();
      state.shots.push(snapshot());
      await wait(600);
    }

    progress.textContent = "";
    buildStrip(true);
    state.busy = false;
    setControls(true);
  }

  function setControls(on) {
    snapBtn.disabled = !on;
    downloadBtn.disabled = !on || state.shots.length === 0;
    retakeBtn.disabled = !on || state.shots.length === 0;
  }

  // ---------- Strip ----------
  function buildStrip(animate) {
    if (state.shots.length === 0) return;

    const pad = 28, gap = 14, photoW = 360, photoH = 270, footer = 96;
    const sw = photoW + pad * 2;
    const sh = pad + SHOTS * photoH + (SHOTS - 1) * gap + footer;
    const frame = FRAMES[state.frame];

    stripCanvas.width = sw;
    stripCanvas.height = sh;
    const c = stripCanvas.getContext("2d");

    c.fillStyle = frame.bg;
    c.fillRect(0, 0, sw, sh);

    state.shots.forEach((shot, i) => {
      c.drawImage(shot, pad, pad + i * (photoH + gap), photoW, photoH);
    });

    c.fillStyle = frame.fg;
    c.textAlign = "center";
    c.font = '800 30px "Bricolage Grotesque", system-ui, sans-serif';
    c.fillText("PHOTOBOOTH", sw / 2, sh - 52);
    c.font = '400 16px "Bricolage Grotesque", system-ui, sans-serif';
    c.fillText(new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }), sw / 2, sh - 26);

    stripWrap.classList.remove("empty");
    if (animate) {
      stripWrap.classList.remove("fresh");
      void stripWrap.offsetWidth;
      stripWrap.classList.add("fresh");
    }
    setControls(!state.busy);
  }

  function downloadStrip() {
    stripCanvas.toBlob((blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `photobooth-${Date.now()}.png`;
      a.click();
      URL.revokeObjectURL(a.href);
    }, "image/png");
  }

  function retake() {
    state.shots = [];
    stripWrap.classList.add("empty");
    setControls(true);
  }

  // ---------- UI setup ----------
  function buildRadioGroup(container, items, getLabel, isChecked, onPick, className, styleFn) {
    container.innerHTML = "";
    items.forEach((item, idx) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = className;
      b.setAttribute("role", "radio");
      b.setAttribute("aria-label", getLabel(item));
      if (!styleFn) b.textContent = getLabel(item);
      if (styleFn) styleFn(b, item);
      b.addEventListener("click", () => {
        onPick(item, idx);
        [...container.children].forEach((el, i) => el.setAttribute("aria-checked", String(isChecked(items[i], i))));
      });
      container.appendChild(b);
    });
    [...container.children].forEach((el, i) => el.setAttribute("aria-checked", String(isChecked(items[i], i))));
  }

  buildRadioGroup(
    $("filters"),
    Object.keys(FILTERS),
    (k) => FILTERS[k].label,
    (k) => k === state.filter,
    (k) => { state.filter = k; },
    "chip"
  );

  buildRadioGroup(
    $("frames"),
    FRAMES,
    (f) => f.name,
    (_, i) => i === state.frame,
    (_, i) => { state.frame = i; buildStrip(false); },
    "swatch",
    (el, f) => { el.style.background = f.bg; }
  );

  startBtn.addEventListener("click", startCamera);
  snapBtn.addEventListener("click", runSession);
  downloadBtn.addEventListener("click", downloadStrip);
  retakeBtn.addEventListener("click", retake);

  window.addEventListener("beforeunload", () => {
    if (state.stream) state.stream.getTracks().forEach((t) => t.stop());
  });
})();
