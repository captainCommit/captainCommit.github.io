// Fractal-tree kaleidoscope.
//
// A binary tree is drawn into an offscreen canvas, clipped to a thin wedge, and
// the wedge is stamped around the centre of the screen `slices` times.
//
// Rewrite of the old Angular "relax" component, which broke because it:
//  - grabbed the first <canvas> on the page (often the particle background,
//    not its own canvas) and called getContext() before its null check,
//  - spun forever in `while (canvas == null);` when no canvas existed yet,
//  - never stopped its animation loop or resize listener on navigation, so
//    every visit stacked another loop drawing on someone else's canvas,
//  - ignored devicePixelRatio and the navbar height, so it was blurry and
//    overflowed the viewport.
(function () {
  var canvas = document.getElementById("trippy-canvas");
  var ctx = canvas.getContext("2d");
  var wedge = document.createElement("canvas");
  var wctx = wedge.getContext("2d");

  var settings = {
    speed: 0.7,
    slices: 30,
    iterations: 10,
    scale: 0.83,
    colour: true
  };

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var state = {
    angle: 0.41,
    twist: 0,
    hue: 190,
    playing: !reduceMotion,
    W: 0, H: 0, dpr: 1, size: 0,
    raf: 0,
    lastTime: 0
  };

  function resize() {
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth, h = window.innerHeight;
    state.W = canvas.width = wedge.width = Math.round(w * state.dpr);
    state.H = canvas.height = wedge.height = Math.round(h * state.dpr);
    // Tree length is size * scale / (1 - scale); size it to reach the corners.
    var halfDiag = Math.hypot(state.W, state.H) / 2;
    state.size = halfDiag * (1 - settings.scale) / settings.scale * 0.95;
    draw();
  }

  // Segments are bucketed by depth so each depth is one path and one stroke,
  // instead of thousands of separate stroke() calls per frame.
  function buildTree() {
    var levels = [];
    var rootLen = state.size * settings.scale;
    var nodes = [{ x: 0, y: -rootLen, a: -Math.PI / 2, len: state.size }];
    levels.push([[0, 0, 0, -rootLen]]);

    for (var d = 0; d < settings.iterations; d++) {
      var next = [];
      var segs = [];
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        var len = n.len * settings.scale;
        for (var dir = -1; dir <= 1; dir += 2) {
          var a = n.a + state.angle * dir + state.twist;
          var x = n.x + Math.cos(a) * len;
          var y = n.y + Math.sin(a) * len;
          segs.push([n.x, n.y, x, y]);
          next.push({ x: x, y: y, a: a, len: len });
        }
      }
      levels.push(segs);
      nodes = next;
    }
    return levels;
  }

  function draw() {
    var W = state.W, H = state.H, slices = settings.slices;
    if (!W || !H) return;

    // 1. Tree, rooted at the bottom-centre of the offscreen canvas.
    wctx.setTransform(1, 0, 0, 1, 0, 0);
    wctx.globalCompositeOperation = "source-over";
    wctx.clearRect(0, 0, W, H);
    wctx.translate(W / 2, H);
    wctx.lineCap = "round";

    var levels = buildTree();
    for (var d = 0; d < levels.length; d++) {
      var t = d / levels.length;
      wctx.strokeStyle = settings.colour
        ? "hsla(" + ((state.hue + d * 14) % 360) + ", 85%, " + (62 + t * 14) + "%, " + (0.95 - t * 0.35) + ")"
        : "rgba(211, 211, 211, " + (0.95 - t * 0.4) + ")";
      wctx.lineWidth = Math.max(0.6, (2.4 - t * 2) * state.dpr);
      wctx.beginPath();
      var segs = levels[d];
      for (var i = 0; i < segs.length; i++) {
        wctx.moveTo(segs[i][0], segs[i][1]);
        wctx.lineTo(segs[i][2], segs[i][3]);
      }
      wctx.stroke();
    }

    // 2. Keep only a wedge of angle 2π/slices pointing straight up.
    var r = Math.hypot(W, H) / 2;
    wctx.globalCompositeOperation = "destination-in";
    wctx.beginPath();
    wctx.moveTo(0, 0);
    wctx.arc(0, 0, r, -Math.PI / 2 - Math.PI / slices, -Math.PI / 2 + Math.PI / slices);
    wctx.closePath();
    wctx.fill();
    wctx.globalCompositeOperation = "source-over";

    // 3. Stamp the wedge around the centre of the screen.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2, H / 2);
    for (var s = 0; s < slices; s++) {
      ctx.rotate((2 * Math.PI) / slices);
      ctx.drawImage(wedge, -W / 2, -H);
    }
  }

  function frame(now) {
    state.raf = requestAnimationFrame(frame);
    // Time-based so speed is the same on 60 Hz and 144 Hz screens.
    var dt = state.lastTime ? Math.min((now - state.lastTime) / 16.67, 4) : 1;
    state.lastTime = now;
    state.angle += 0.02 * settings.speed * dt;
    state.hue = (state.hue + 0.15 * settings.speed * dt) % 360;
    draw();
  }

  function play() {
    if (state.raf) return;
    state.lastTime = 0;
    state.raf = requestAnimationFrame(frame);
  }

  function pause() {
    cancelAnimationFrame(state.raf);
    state.raf = 0;
  }

  // ---------- Controls ----------

  var playBtn = document.getElementById("play-btn");
  function setPlaying(on) {
    state.playing = on;
    on ? play() : pause();
    playBtn.setAttribute("aria-label", on ? "Pause" : "Play");
    playBtn.querySelector("use").setAttribute("href", "/assets/img/icons.svg#" + (on ? "pause" : "play"));
  }
  playBtn.addEventListener("click", function () { setPlaying(!state.playing); });

  var fsBtn = document.getElementById("fs-btn");
  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  }
  if (document.documentElement.requestFullscreen) fsBtn.addEventListener("click", toggleFullscreen);
  else fsBtn.hidden = true;

  var hud = document.getElementById("hud");
  var hudBtn = document.getElementById("hud-btn");
  hudBtn.addEventListener("click", function () {
    var open = hud.classList.toggle("collapsed") === false;
    hudBtn.setAttribute("aria-expanded", String(open));
    hudBtn.setAttribute("aria-label", open ? "Hide settings" : "Show settings");
  });

  function bindRange(id, key, fmt) {
    var input = document.getElementById(id);
    var out = document.querySelector('output[for="' + id + '"]');
    input.value = settings[key];
    input.addEventListener("input", function () {
      settings[key] = parseFloat(input.value);
      out.textContent = fmt ? fmt(settings[key]) : input.value;
      if (key === "scale") resize(); else draw();
    });
  }
  bindRange("speed", "speed");
  bindRange("slices", "slices");
  bindRange("iterations", "iterations");
  bindRange("scale", "scale", function (v) { return v.toFixed(2); });

  var colour = document.getElementById("colour");
  colour.checked = settings.colour;
  colour.addEventListener("change", function () { settings.colour = colour.checked; draw(); });

  document.addEventListener("keydown", function (e) {
    if (e.target.tagName === "INPUT" && e.target.type !== "range" && e.target.type !== "checkbox") return;
    if (e.code === "Space") { e.preventDefault(); setPlaying(!state.playing); }
    else if (e.key === "f" || e.key === "F") toggleFullscreen();
  });

  // Drag horizontally to twist the branches.
  var dragX = null;
  canvas.addEventListener("pointerdown", function (e) { dragX = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", function (e) {
    if (dragX === null) return;
    state.twist += (e.clientX - dragX) * 0.0008;
    dragX = e.clientX;
    if (!state.playing) draw();
  });
  canvas.addEventListener("pointerup", function () { dragX = null; });
  canvas.addEventListener("pointercancel", function () { dragX = null; });

  // Fade the controls out when the mouse is idle.
  var idleTimer;
  function wake() {
    document.body.classList.remove("idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () {
      if (!hud.matches(":hover") && !hud.contains(document.activeElement)) document.body.classList.add("idle");
    }, 3000);
  }
  ["pointermove", "pointerdown", "keydown", "touchstart"].forEach(function (ev) {
    window.addEventListener(ev, wake, { passive: true });
  });
  wake();

  // Don't burn battery in a background tab.
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) pause();
    else if (state.playing) play();
  });

  var resizeQueued = false;
  window.addEventListener("resize", function () {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(function () { resizeQueued = false; resize(); });
  });

  resize();
  setPlaying(state.playing);
})();
