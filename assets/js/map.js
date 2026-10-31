// The Engineer's Map: an homage to a certain marauding parchment.
//
// The castle is Suparno's career. Named footprints wander its corridors, owls
// carry messages out of the Owlery, and other visitors' footprints show up
// live (see PRESENCE_URL below).
(function () {
  "use strict";

  // ---------- Live presence ----------
  // Tabs in the same browser always see each other (BroadcastChannel, no
  // backend). For visitors on different machines set PRESENCE_URL to either:
  //  - a WebSocket relay (wss://...) that rebroadcasts each JSON message, or
  //  - the Google Apps Script web app in /gas/Code.gs (https://script.google.com/...),
  //    which is polled every few seconds, so peers appear a few seconds late.
  var PRESENCE_URL = "https://script.google.com/macros/s/AKfycbxNuD9w-t3kSFzW9Wq40HRoM7_rvnPlQ3endW52OP7CDFkgheGkGXhpH69F1WqtszEZ/exec";

  var NS = "http://www.w3.org/2000/svg";
  var W = 1600, H = 1100;
  var STEP = 13;
  var FP_LIFE = 5000;
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- The castle ----------

  var ROOMS = {
    GH: { shape: "rect", x: 600, y: 380, w: 400, h: 240, title: "The Great Hall", sub: "Health Futures Inc. · 2022 — now", href: "/#experience",
      desc: "Where the Lead Software Engineer holds court: event-driven hospital order ingestion, Service Bus replay workflows, and a 75% drop in incidents. Formerly home to a Sr. Application Engineer who turned .NET into Python and React." },
    AP: { shape: "rect", x: 620, y: 110, w: 360, h: 160, title: "The Apothecary", sub: "Applied Research Works · 2020 — 22", href: "/#experience",
      desc: "CCD potions brewed and validated (50% fewer bad ingredients), datasets distilled for CDS Hooks, and the great HL7 → FHIR transmutation." },
    CR: { shape: "rect", x: 95, y: 400, w: 350, h: 180, title: "The Old Common Room", sub: "TCS · 2018 — 20", href: "/#experience",
      desc: "Where it all began: Vue.js and Java apps, anomaly detection, DevOps maturity scoring and a watchtower for data quality." },
    AT: { shape: "circle", cx: 235, cy: 200, r: 108, title: "Astronomy Tower", sub: "ISRO · 2017", href: "/#education",
      desc: "Reading the earth from the sky: NDVI analysis of raw satellite imagery, and a WebSocket pipeline from web to mobile." },
    OW: { shape: "circle", cx: 1340, cy: 205, r: 108, title: "The Owlery", sub: "Service Bus", href: "/#skills",
      desc: "Messages leave here for every room in the castle. Dead letters are caught, replayed and re-published, no developer required." },
    AR: { shape: "rect", x: 1180, y: 400, w: 280, h: 180, title: "The Armoury", sub: "Skills & tools", href: "/#skills",
      desc: "Python, TypeScript, Java, React, Azure, Docker, Kubernetes, Terraform, PostgreSQL, Redis… sharpened and ready." },
    RS: { shape: "rect", x: 140, y: 710, w: 340, h: 180, title: "The Restricted Section", sub: "Side projects", href: "/#projects",
      desc: "Task Manager, Notemaker, Finder.io, sub-finder and a web crawler. Borrow at your own risk." },
    EH: { shape: "rect", x: 680, y: 770, w: 240, h: 130, title: "Entrance Hall", sub: "The main site", href: "/",
      desc: "Step back out into the ordinary world." },
    RR: { shape: "rect", x: 1120, y: 710, w: 320, h: 180, title: "Room of Requirement", sub: "Contact", href: "/contact/",
      desc: "It appears only to those who truly need it. Leave a message here and it will find its way to Suparno." }
  };

  var PASSAGE = { title: "A loose brick", sub: "Secret passage", href: "/relax/kaleidoscope/",
    desc: "Push it and the wall swings open onto something strange and very colourful." };

  var JUNCTIONS = {
    J1: [800, 330], J2: [540, 490], J3: [1090, 490], J4: [800, 700], J5: [540, 330],
    J6: [1090, 330], J7: [540, 800], J8: [1090, 800], J9: [540, 700], J10: [1090, 700]
  };

  var EDGES = [
    ["AP", "J1"], ["J1", "GH"], ["J1", "J5"], ["J1", "J6"], ["J5", "AT"], ["J5", "J2"], ["J2", "CR"],
    ["J2", "GH"], ["J2", "J9"], ["J9", "J4"], ["J4", "GH"], ["J4", "EH"], ["J9", "J7"], ["J7", "RS"],
    ["J6", "OW"], ["J6", "J3"], ["J3", "GH"], ["J3", "AR"], ["J3", "J10"], ["J10", "J4"], ["J10", "J8"], ["J8", "RR"]
  ];

  function center(k) {
    var r = ROOMS[k];
    if (!r) return JUNCTIONS[k];
    return r.shape === "rect" ? [r.x + r.w / 2, r.y + r.h / 2] : [r.cx, r.cy];
  }

  // Where the line from a room's centre towards `p` crosses the room's wall.
  function wallPoint(k, p) {
    var r = ROOMS[k], c = center(k);
    var dx = p[0] - c[0], dy = p[1] - c[1], len = Math.hypot(dx, dy);
    var t;
    if (r.shape === "circle") t = r.r / len;
    else t = Math.min(dx ? (r.w / 2) / Math.abs(dx) : Infinity, dy ? (r.h / 2) / Math.abs(dy) : Infinity);
    return [c[0] + dx * t, c[1] + dy * t];
  }

  var ADJ = {};
  EDGES.forEach(function (e) {
    var a = center(e[0]), b = center(e[1]), d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    (ADJ[e[0]] = ADJ[e[0]] || []).push([e[1], d]);
    (ADJ[e[1]] = ADJ[e[1]] || []).push([e[0], d]);
  });

  function route(from, to) {
    var dist = {}, prev = {}, todo = Object.keys(ADJ);
    todo.forEach(function (k) { dist[k] = Infinity; });
    dist[from] = 0;
    while (todo.length) {
      todo.sort(function (a, b) { return dist[a] - dist[b]; });
      var u = todo.shift();
      if (u === to || dist[u] === Infinity) break;
      ADJ[u].forEach(function (n) {
        var alt = dist[u] + n[1];
        if (alt < dist[n[0]]) { dist[n[0]] = alt; prev[n[0]] = u; }
      });
    }
    var path = [to];
    while (path[0] !== from && prev[path[0]]) path.unshift(prev[path[0]]);
    return path;
  }

  function rand(a, b) { return a + Math.random() * (b - a); }
  function pickOne(list) { return list[Math.floor(Math.random() * list.length)]; }

  // A resting spot somewhere inside a room, so walkers don't stand on the labels.
  function spotIn(k) {
    var r = ROOMS[k], c = center(k);
    if (!r) return c.slice();
    if (r.shape === "circle") {
      var a = rand(0, Math.PI * 2), d = rand(48, r.r - 22);
      return [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d];
    }
    // Stay above or below the title band in the middle of the room.
    var dy = rand(42, r.h / 2 - 24) * (Math.random() < 0.5 ? -1 : 1);
    return [c[0] + rand(-1, 1) * (r.w / 2 - 36), c[1] + dy];
  }

  // ---------- SVG helpers ----------

  var svg = document.getElementById("map");

  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function text(parent, x, y, str, cls) {
    var t = el("text", { x: x, y: y, "class": cls || "" }, parent);
    t.textContent = str;
    return t;
  }

  var defs = el("defs", {}, svg);
  var wobble = el("filter", { id: "wobble", x: "-5%", y: "-5%", width: "110%", height: "110%" }, defs);
  el("feTurbulence", { type: "fractalNoise", baseFrequency: "0.018", numOctaves: "2", seed: "7", result: "n" }, wobble);
  el("feDisplacementMap", { "in": "SourceGraphic", in2: "n", scale: "2.6" }, wobble);

  var foot = el("g", { id: "foot" }, defs);
  el("ellipse", { cx: 0, cy: -2.5, rx: 3.2, ry: 5.2 }, foot);
  el("ellipse", { cx: 0, cy: 5.6, rx: 2.4, ry: 2.6 }, foot);

  var letter = el("g", { id: "letter" }, defs);
  el("rect", { x: -9, y: -6, width: 18, height: 12, rx: 1.5, fill: "#f3e6c8", stroke: "#3a2414", "stroke-width": 1.4 }, letter);
  el("path", { d: "M-9-6 0 1 9-6", fill: "none", stroke: "#3a2414", "stroke-width": 1.2 }, letter);

  // Corridors are drawn as thick ink strokes with their middles masked out, so
  // the parchment texture shows through and corridors cut doorways into walls.
  var mask = el("mask", { id: "hollow", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H }, defs);
  el("rect", { width: W, height: H, fill: "#fff" }, mask);

  var ink = el("g", { filter: "url(#wobble)" }, svg);
  var hollowed = el("g", { mask: "url(#hollow)" }, ink);
  var corridors = el("g", { stroke: "#3a2414", "stroke-width": 28, fill: "none" }, hollowed);
  var walls = el("g", { "class": "walls" }, hollowed);

  EDGES.forEach(function (e) {
    var a = center(e[0]), b = center(e[1]);
    var a1 = ROOMS[e[0]] ? wallPoint(e[0], b) : a;
    var b1 = ROOMS[e[1]] ? wallPoint(e[1], a) : b;
    el("line", { x1: a1[0], y1: a1[1], x2: b1[0], y2: b1[1] }, corridors);
    // Extend the hollow 12 units into each room to cut a doorway in the wall.
    function inward(p, k, other) {
      if (!ROOMS[k]) return p;
      var c = center(k), dx = c[0] - p[0], dy = c[1] - p[1], l = Math.hypot(dx, dy);
      return [p[0] + dx / l * 12, p[1] + dy / l * 12];
    }
    var a2 = inward(a1, e[0]), b2 = inward(b1, e[1]);
    el("line", { x1: a2[0], y1: a2[1], x2: b2[0], y2: b2[1], stroke: "#000", "stroke-width": 21 }, mask);
  });
  Object.keys(JUNCTIONS).forEach(function (k) {
    var p = JUNCTIONS[k];
    el("circle", { cx: p[0], cy: p[1], r: 14, fill: "#3a2414", stroke: "none" }, corridors);
    el("circle", { cx: p[0], cy: p[1], r: 10.5, fill: "#000" }, mask);
  });

  // Rooms: a heavy outer wall and a thin inner wall.
  var roomLayer = el("g", {}, svg);
  var roomEls = {};
  Object.keys(ROOMS).forEach(function (k) {
    var r = ROOMS[k];
    var wallGroup = el("g", { "class": k === "RR" ? "rr" : "" }, walls);
    var g = el("g", { "class": "room" + (k === "RR" ? " rr" : ""), tabindex: k === "RR" ? -1 : 0, role: "link", "aria-label": r.title + ", " + r.sub, "data-k": k }, roomLayer);
    if (r.shape === "rect") {
      el("rect", { x: r.x, y: r.y, width: r.w, height: r.h, "stroke-width": 3.2 }, wallGroup);
      el("rect", { x: r.x + 7, y: r.y + 7, width: r.w - 14, height: r.h - 14, "stroke-width": 1.1 }, wallGroup);
      el("rect", { "class": "hit", x: r.x, y: r.y, width: r.w, height: r.h }, g);
    } else {
      el("circle", { cx: r.cx, cy: r.cy, r: r.r, "stroke-width": 3.2 }, wallGroup);
      el("circle", { cx: r.cx, cy: r.cy, r: r.r - 7, "stroke-width": 1.1 }, wallGroup);
      el("circle", { "class": "hit", cx: r.cx, cy: r.cy, r: r.r }, g);
    }
    var c = center(k);
    text(g, c[0], c[1] - 6, r.title, "room-title" + (r.shape === "circle" ? " small" : ""));
    text(g, c[0], c[1] + 22, r.sub, "room-sub hand");
    roomEls[k] = { g: g, walls: wallGroup };
  });
  var rrHint = text(svg, 1280, 806, "something is hidden here…", "rr-hint hand");

  // The secret passage: a dotted tunnel out of the Restricted Section.
  var passage = el("g", { "class": "room passage", tabindex: 0, role: "link", "aria-label": "Secret passage", "data-k": "PASSAGE" }, svg);
  el("path", { d: "M160 890 C 150 950, 90 980, 60 1060" }, passage);
  el("rect", { "class": "hit", x: 30, y: 890, width: 160, height: 190 }, passage);
  text(passage, 118, 1000, "secret passage", "hand").setAttribute("transform", "rotate(-58 118 1000)");
  text(passage, 52, 1078, "⁂", "hand");

  // Greeting and title, written on once the map opens.
  var writings = [];
  function writing(x, y, str, size, cls) {
    var t = text(svg, x, y, str, cls || "");
    t.setAttribute("text-anchor", "middle");
    t.style.fontSize = size + "px";
    var id = "clip" + writings.length;
    var cp = el("clipPath", { id: id }, defs);
    var rect = el("rect", { x: 0, y: y - size, width: 0, height: size * 1.5 }, cp);
    t.setAttribute("clip-path", "url(#" + id + ")");
    writings.push({ t: t, rect: rect });
  }
  writing(800, 46, "Messrs. Commit, Merge, Rebase & Push", 25, "hand");
  writing(800, 78, "Purveyors of Aids to Magical Engineers, are proud to present", 25, "hand");
  writing(800, 1010, "THE ENGINEER'S MAP", 44);
  writing(800, 1050, "being a true account of one Suparno Karmakar, est. 2017", 24, "hand");

  var printLayer = el("g", {}, svg);
  var owlLayer = el("g", {}, svg);
  var whoLayer = el("g", {}, svg);

  function writeOn(i, delay, dur) {
    var w = writings[i];
    var box = w.t.getBBox();
    w.rect.setAttribute("x", box.x - 4);
    var start = performance.now() + delay;
    (function tick(now) {
      if (!isOpen) return;
      var p = Math.max(0, Math.min(1, (now - start) / dur));
      w.rect.setAttribute("width", (box.width + 8) * p);
      if (p < 1) requestAnimationFrame(tick);
    })(performance.now());
  }

  // ---------- Footprints ----------

  var prints = [];
  function footprint(x, y, heading, side, color) {
    var px = -Math.sin(heading) * side * 4.5, py = Math.cos(heading) * side * 4.5;
    var u = el("use", {
      href: "#foot", "class": "fp", fill: color,
      transform: "translate(" + (x + px).toFixed(1) + " " + (y + py).toFixed(1) + ") rotate(" + (heading * 180 / Math.PI + 90).toFixed(0) + ")"
    }, printLayer);
    prints.push({ el: u, t: performance.now() });
  }

  function label(name, color) {
    var t = text(whoLayer, 0, 0, name, "who");
    t.setAttribute("fill", color);
    return t;
  }

  // ---------- Walkers ----------

  function Walker(o) {
    this.name = o.name;
    this.color = o.color || "#3a2414";
    this.speed = o.speed || 42;
    this.at = o.start;
    this.pos = spotIn(o.start);
    this.path = [];
    this.wait = performance.now() + rand(300, 2500);
    this.acc = 0;
    this.side = 1;
    this.heading = 0;
    this.pick = o.pick;
    this.pause = o.pause || [2000, 5000];
    this.onArrive = o.onArrive;
    this.retarget = o.retarget;
    this.label = label(o.name, this.color);
    this.hidden = false;
  }

  Walker.prototype.rename = function (name, color) {
    this.name = name;
    this.label.textContent = name;
    if (color) { this.color = color; this.label.setAttribute("fill", color); }
  };

  Walker.prototype.goTo = function (dest) {
    var first = this.path.length ? this.path[0] : null;
    var from = first ? first.k : this.at;
    var keys = route(from, dest);
    if (!first) keys.shift();
    this.path = (first ? [first] : []).concat(keys.filter(function (k, i) { return !(first && i === 0); }).map(function (k) {
      return { k: k, p: k === dest ? spotIn(k) : center(k).slice() };
    }));
    this.dest = dest;
  };

  Walker.prototype.update = function (dt, now) {
    if (this.hidden) {
      if (this.respawnAt && now > this.respawnAt) this.respawn();
      return;
    }
    if (!this.path.length) {
      if (now < this.wait) return this.place();
      var next = this.pick(this);
      if (next && next !== this.at) this.goTo(next);
      else { this.wait = now + 800; return this.place(); }
    }
    var move = this.speed * dt;
    while (move > 0 && this.path.length) {
      var t = this.path[0].p;
      var dx = t[0] - this.pos[0], dy = t[1] - this.pos[1], d = Math.hypot(dx, dy);
      var step = Math.min(move, d);
      if (d > 0.001) {
        this.heading = Math.atan2(dy, dx);
        this.pos[0] += dx / d * step;
        this.pos[1] += dy / d * step;
      }
      move -= step;
      this.acc += step;
      if (this.acc >= STEP) {
        this.acc -= STEP;
        this.side = -this.side;
        footprint(this.pos[0], this.pos[1], this.heading, this.side, this.color);
      }
      if (step >= d) {
        this.at = this.path.shift().k;
        if (!this.path.length) {
          this.wait = now + rand(this.pause[0], this.pause[1]);
          if (this.onArrive) this.onArrive(this, now);
        } else if (this.retarget) {
          var want = this.pick(this);
          if (want && want !== this.dest) { this.path = []; this.goTo(want); }
        }
      }
    }
    this.place();
  };

  Walker.prototype.place = function () {
    this.label.setAttribute("x", this.pos[0].toFixed(1));
    this.label.setAttribute("y", (this.pos[1] - 16).toFixed(1));
  };

  var ROOM_KEYS = ["GH", "AP", "CR", "AT", "OW", "AR", "RS", "EH"];
  var rrRevealed = false;

  function anyRoomBut(w, list) {
    var options = (list || ROOM_KEYS).filter(function (k) { return k !== w.at; });
    return pickOne(options);
  }

  var walkers = [];
  var exportW, serviceW;

  function spawnWalkers() {
    walkers = [];
    walkers.push(new Walker({ name: "Suparno Karmakar", start: "GH", speed: 40,
      pick: function (w) { return anyRoomBut(w, ROOM_KEYS.concat(["RR", "GH", "GH"])); } }));
    walkers.push(new Walker({ name: "Enterprise Architect", start: "AP", speed: 34, pause: [3000, 7000],
      pick: function (w) { return anyRoomBut(w, ["GH", "AP", "AR", "OW"]); } }));

    var junior = new Walker({ name: "Junior Dev", start: "CR", speed: 56, pause: [1500, 3500],
      pick: function (w) {
        if (!w.lost && Math.random() < 0.35) {
          w.lost = true;
          w.rename("Junior Dev (lost?)");
          return pickOne(Object.keys(JUNCTIONS).filter(function (k) { return k !== w.at; }));
        }
        if (w.lost) { w.lost = false; w.rename("Junior Dev"); }
        return anyRoomBut(w);
      } });
    junior.pause = [1500, 3500];
    walkers.push(junior);

    exportW = new Walker({ name: "Failed Export", color: "#8b1e1e", start: "GH", speed: 30, pause: [2500, 5000],
      pick: function (w) { return w.state === "replayed" ? "OW" : anyRoomBut(w, ["GH", "AP", "CR", "AR", "EH", "RS"]); },
      onArrive: function (w, now) {
        if (w.state === "replayed" && w.at === "OW") {
          w.hidden = true;
          w.label.classList.add("faded");
          w.respawnAt = now + 9000;
        }
      } });
    exportW.state = "failed";
    exportW.respawn = function () {
      this.hidden = false;
      this.speed = 30;
      this.state = "failed";
      this.at = "GH";
      this.pos = spotIn("GH");
      this.path = [];
      this.wait = performance.now() + 1500;
      this.rename("Failed Export", "#8b1e1e");
      this.label.classList.remove("faded");
    };
    walkers.push(exportW);

    serviceW = new Walker({ name: "Customer Service", start: "EH", speed: 46, pause: [600, 1200], retarget: true,
      pick: function (w) {
        if (exportW.state === "failed" && !exportW.hidden) return exportW.dest || exportW.at;
        return "EH";
      } });
    walkers.push(serviceW);
  }

  function checkCatch() {
    if (exportW.state !== "failed" || exportW.hidden) return;
    if (Math.hypot(exportW.pos[0] - serviceW.pos[0], exportW.pos[1] - serviceW.pos[1]) > 26) return;
    exportW.state = "replayed";
    exportW.rename("Export (replayed ✓)", "#2f5d2a");
    exportW.wait = 0;
    exportW.goTo("OW");
    exportW.speed = 44;
    serviceW.path = [];
    serviceW.wait = performance.now() + 2000;
    note("Customer Service caught a failed export and replayed it. No developer was woken up.");
  }

  // ---------- You (and other visitors) ----------

  var you = null;
  var lastPointer = "mouse";

  function makeYou(pos) {
    you = { pos: pos.slice(), acc: 0, side: 1, heading: -Math.PI / 2, target: null, label: label("You", "#5a2d82"), lastMove: performance.now() };
  }

  function stepYou(nx, ny) {
    var dx = nx - you.pos[0], dy = ny - you.pos[1], d = Math.hypot(dx, dy);
    if (d < 0.5) return;
    you.heading = Math.atan2(dy, dx);
    you.acc += d;
    you.pos = [nx, ny];
    while (you.acc >= STEP) {
      you.acc -= STEP;
      you.side = -you.side;
      footprint(nx, ny, you.heading, you.side, "#5a2d82");
    }
    you.lastMove = performance.now();
    you.label.classList.remove("faded");
    record(nx, ny);
    if (!rrRevealed && Math.hypot(nx - 1280, ny - 800) < 170) revealRoR();
  }

  function svgPoint(e) {
    var pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    var p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return [Math.max(0, Math.min(W, p.x)), Math.max(0, Math.min(H, p.y))];
  }

  svg.addEventListener("pointerdown", function (e) { lastPointer = e.pointerType; });
  svg.addEventListener("pointermove", function (e) {
    if (!isOpen || e.pointerType === "touch") return;
    var p = svgPoint(e);
    if (!you) makeYou(p);
    you.target = null;
    stepYou(p[0], p[1]);
    you.label.setAttribute("x", p[0]);
    you.label.setAttribute("y", p[1] - 18);
  });
  svg.addEventListener("click", function (e) {
    if (!isOpen || lastPointer !== "touch") return;
    var p = svgPoint(e);
    if (!you) makeYou(center("EH"));
    you.target = p;
  });

  function updateYou(dt, now) {
    if (!you) return;
    if (you.target) {
      var dx = you.target[0] - you.pos[0], dy = you.target[1] - you.pos[1], d = Math.hypot(dx, dy);
      var s = Math.min(d, 95 * dt);
      if (d < 1) you.target = null;
      else stepYou(you.pos[0] + dx / d * s, you.pos[1] + dy / d * s);
    }
    you.label.setAttribute("x", you.pos[0].toFixed(1));
    you.label.setAttribute("y", (you.pos[1] - 18).toFixed(1));
    if (now - you.lastMove > 4000) you.label.classList.add("faded");
  }

  function revealRoR() {
    rrRevealed = true;
    roomEls.RR.g.classList.add("revealed");
    roomEls.RR.walls.classList.add("revealed");
    roomEls.RR.g.setAttribute("tabindex", "0");
    rrHint.classList.add("gone");
    ROOM_KEYS.push("RR");
    note("You walked past a blank stretch of wall… and a door appeared.");
  }

  // ---------- Presence transport ----------

  var myId = Math.random().toString(36).slice(2, 10);
  var outbox = [];
  var peers = {};
  var channel = null, socket = null, pollTimer = 0, flushTimer = 0, playDelay = 400;

  function record(x, y) { outbox.push([Math.round(x), Math.round(y), performance.now()]); }

  function packet() {
    var now = performance.now();
    var pts = outbox.splice(0, outbox.length).slice(-80).map(function (p) { return [p[0], p[1], Math.round(now - p[2])]; });
    return { t: "pos", id: myId, pts: pts };
  }

  function receive(msg) {
    if (!msg || msg.id === myId || typeof msg.id !== "string" || !/^[a-z0-9]{1,16}$/.test(msg.id)) return;
    if (msg.t === "bye") { dropPeer(msg.id); return; }
    if (msg.t !== "pos" || !Array.isArray(msg.pts)) return;
    var now = performance.now();
    var peer = peers[msg.id];
    if (!peer) {
      peer = peers[msg.id] = { queue: [], pos: null, acc: 0, side: 1, heading: 0, label: label("Visitor " + msg.id.slice(0, 4), "#1f4e79"), seen: now };
    }
    peer.seen = now;
    msg.pts.slice(0, 200).forEach(function (p) {
      var x = Number(p[0]), y = Number(p[1]), age = Number(p[2]);
      if (!isFinite(x) || !isFinite(y) || !isFinite(age)) return;
      // Polled trails overlap between polls; the 4th field is a server timestamp.
      if (p.length > 3) {
        if (p[3] <= (peer.lastTs || 0)) return;
        peer.lastTs = p[3];
      }
      peer.queue.push([Math.max(0, Math.min(W, x)), Math.max(0, Math.min(H, y)), now - Math.max(0, Math.min(30000, age)) + playDelay]);
    });
  }

  function dropPeer(id) {
    var p = peers[id];
    if (!p) return;
    p.label.remove();
    delete peers[id];
  }

  function updatePeers(now) {
    Object.keys(peers).forEach(function (id) {
      var p = peers[id];
      while (p.queue.length && p.queue[0][2] <= now) {
        var q = p.queue.shift();
        if (!p.pos) p.pos = [q[0], q[1]];
        var dx = q[0] - p.pos[0], dy = q[1] - p.pos[1], d = Math.hypot(dx, dy);
        if (d > 0.5) {
          p.heading = Math.atan2(dy, dx);
          p.acc += d;
          while (p.acc >= STEP) { p.acc -= STEP; p.side = -p.side; footprint(q[0], q[1], p.heading, p.side, "#1f4e79"); }
          p.pos = [q[0], q[1]];
        }
      }
      if (p.pos) {
        p.label.setAttribute("x", p.pos[0].toFixed(1));
        p.label.setAttribute("y", (p.pos[1] - 18).toFixed(1));
      }
      if (now - p.seen > playDelay + 8000) dropPeer(id);
    });
  }

  function connect() {
    if ("BroadcastChannel" in window) {
      channel = new BroadcastChannel("engineers-map");
      channel.onmessage = function (e) { receive(e.data); };
    }
    if (/^wss?:\/\//.test(PRESENCE_URL)) openSocket(0);
    else if (/^https:\/\//.test(PRESENCE_URL)) {
      playDelay = 4000;
      poll();
    }
    flushTimer = setInterval(function () {
      if (!outbox.length) return;
      var pk = packet();
      if (channel) channel.postMessage(pk);
      if (socket && socket.readyState === 1) socket.send(JSON.stringify(pk));
      if (pollTimer) pending = pending.concat(pk.pts.map(function (p) { return [p[0], p[1], performance.now() - p[2]]; }));
    }, 200);
  }

  var pending = [];
  var socketTries = 0;
  function openSocket(delay) {
    setTimeout(function () {
      if (!isOpen) return;
      try { socket = new WebSocket(PRESENCE_URL); } catch (e) { return; }
      socket.onopen = function () { socketTries = 0; };
      socket.onmessage = function (e) { try { receive(JSON.parse(e.data)); } catch (err) {} };
      socket.onclose = function () { socket = null; if (isOpen) openSocket(Math.min(30000, 1000 * Math.pow(2, socketTries++))); };
    }, delay);
  }

  // Apps Script has no sockets, so post our recent trail and get everyone
  // else's back every few seconds, then replay theirs a few seconds behind.
  function poll() {
    pollTimer = setTimeout(function () {
      if (!isOpen) return;
      if (document.hidden) return poll();
      var now = performance.now();
      var pts = pending.splice(0, pending.length).slice(-80).map(function (p) { return [p[0], p[1], Math.round(now - p[2])]; });
      fetch(PRESENCE_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" }, // keeps it a "simple" request: no CORS preflight
        body: JSON.stringify({ t: "presence", id: myId, pts: pts })
      })
        .then(function (r) { return r.json(); })
        .then(function (data) { (data.peers || []).forEach(receive); })
        .catch(function () {})
        .then(poll);
    }, 2500);
  }

  function disconnect() {
    var bye = { t: "bye", id: myId };
    if (channel) { channel.postMessage(bye); channel.close(); channel = null; }
    if (socket) { try { socket.send(JSON.stringify(bye)); socket.close(); } catch (e) {} socket = null; }
    clearTimeout(pollTimer); pollTimer = 0;
    clearInterval(flushTimer);
    outbox = []; pending = [];
    Object.keys(peers).forEach(dropPeer);
  }
  window.addEventListener("pagehide", function () { if (isOpen) disconnect(); });

  // ---------- Owls ----------

  var owls = [];
  var nextOwl = 0;

  function launchOwl(now) {
    var dests = ROOM_KEYS.filter(function (k) { return k !== "OW"; });
    var a = center("OW"), b = spotIn(pickOne(dests));
    var mx = (a[0] + b[0]) / 2, my = Math.min(a[1], b[1]) - rand(80, 200);
    var path = el("path", { d: "M" + a[0] + " " + a[1] + " Q" + mx + " " + my + " " + b[0] + " " + b[1], "class": "owl-trail" }, owlLayer);
    var use = el("use", { href: "#letter" }, owlLayer);
    owls.push({ path: path, use: use, len: path.getTotalLength(), t0: now, dur: rand(2400, 3400) });
  }

  function updateOwls(now) {
    if (now > nextOwl) { launchOwl(now); nextOwl = now + rand(2200, 4200); }
    owls = owls.filter(function (o) {
      var p = (now - o.t0) / o.dur;
      if (p >= 1) {
        o.use.remove();
        o.path.classList.add("done");
        setTimeout(function () { o.path.remove(); }, 1300);
        return false;
      }
      var e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      var pt = o.path.getPointAtLength(e * o.len);
      var ahead = o.path.getPointAtLength(Math.min(o.len, e * o.len + 1));
      var ang = Math.atan2(ahead.y - pt.y, ahead.x - pt.x) * 180 / Math.PI;
      o.use.setAttribute("transform", "translate(" + pt.x.toFixed(1) + " " + pt.y.toFixed(1) + ") rotate(" + (ang * 0.25).toFixed(0) + ")");
      return true;
    });
  }

  // ---------- Main loop ----------

  var raf = 0, last = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    var dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    walkers.forEach(function (w) { w.update(dt, now); });
    checkCatch();
    updateYou(dt, now);
    updatePeers(now);
    updateOwls(now);
    while (prints.length && now - prints[0].t > FP_LIFE) prints.shift().el.remove();
  }

  // ---------- Room cards ----------

  var sheet = document.getElementById("sheet");
  var card = document.getElementById("card");
  var cardKey = null, hideTimer = 0;

  function showCard(k) {
    clearTimeout(hideTimer);
    if (cardKey === k) return;
    var r = k === "PASSAGE" ? PASSAGE : ROOMS[k];
    cardKey = k;
    Object.keys(roomEls).forEach(function (key) { roomEls[key].g.classList.toggle("active", key === k); });
    card.innerHTML = "";
    var h = document.createElement("h3"); h.textContent = r.title;
    var s = document.createElement("div"); s.className = "sub"; s.textContent = r.sub;
    var p = document.createElement("p"); p.textContent = r.desc;
    var a = document.createElement("a"); a.href = r.href; a.textContent = k === "PASSAGE" ? "Push the brick →" : "Enter →";
    card.append(h, s, p, a);

    var top, below;
    if (k === "PASSAGE") { top = 880; below = false; }
    else {
      var bounds = r.shape === "rect" ? [r.y, r.y + r.h] : [r.cy - r.r, r.cy + r.r];
      below = bounds[0] < 300;
      top = below ? bounds[1] : bounds[0];
    }
    var cx = k === "PASSAGE" ? 150 : center(k)[0];
    var leftPct = Math.max(11, Math.min(89, cx / W * 100));
    card.style.left = leftPct + "%";
    card.style.top = (top / H * 100) + "%";
    card.style.transform = below ? "translate(-50%, 10px)" : "translate(-50%, calc(-100% - 10px))";
    card.hidden = false;
    card.classList.remove("write");
    void card.offsetWidth;
    card.classList.add("write");
  }

  function hideCard(delay) {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      card.hidden = true;
      cardKey = null;
      Object.keys(roomEls).forEach(function (key) { roomEls[key].g.classList.remove("active"); });
    }, delay || 0);
  }

  card.addEventListener("pointerenter", function () { clearTimeout(hideTimer); });
  card.addEventListener("pointerleave", function () { hideCard(250); });

  function go(k) { window.location.href = (k === "PASSAGE" ? PASSAGE : ROOMS[k]).href; }

  svg.querySelectorAll(".room").forEach(function (g) {
    var k = g.getAttribute("data-k");
    g.addEventListener("pointerenter", function (e) { if (e.pointerType !== "touch") showCard(k); });
    g.addEventListener("pointerleave", function (e) { if (e.pointerType !== "touch") hideCard(300); });
    g.addEventListener("focus", function () { showCard(k); });
    g.addEventListener("blur", function () { hideCard(300); });
    g.addEventListener("click", function () {
      // On touch the first tap reads the card, the second tap enters.
      if (lastPointer === "touch" && cardKey !== k) return showCard(k);
      go(k);
    });
    g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(k); } });
  });

  // ---------- Notes ----------

  var noteEl = document.getElementById("map-note");
  var noteTimer = 0;
  function note(msg) {
    noteEl.textContent = msg;
    noteEl.hidden = false;
    noteEl.style.opacity = 1;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(function () { noteEl.style.opacity = 0; }, 5000);
  }

  // ---------- Opening and closing ----------

  var gate = document.getElementById("gate");
  var stage = document.getElementById("stage");
  var closeBtn = document.getElementById("close-map");
  var reply = document.getElementById("gate-reply");
  var oath = document.getElementById("oath");
  var isOpen = false;

  var RETORTS = [
    "Mr. Commit presents his compliments, and begs the visitor to try again.",
    "Mr. Merge agrees, and resolves that this visitor has conflicts.",
    "Mr. Rebase suggests the visitor read the docs before touching production.",
    "Mr. Push wishes to add that force-pushing is never the answer."
  ];
  var retort = 0, replyTimer = 0;

  function say(msg) {
    clearTimeout(replyTimer);
    reply.className = "gate-reply";
    reply.textContent = msg;
    void reply.offsetWidth;
    reply.classList.add("write");
    replyTimer = setTimeout(function () { reply.classList.add("fade"); }, 5000);
  }

  function accepted(s) {
    s = s.toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ");
    return /solemnly swear/.test(s) && /(up to no good|tested (this|it) in production)/.test(s);
  }

  document.getElementById("oath-form").addEventListener("submit", function (e) {
    e.preventDefault();
    if (accepted(oath.value)) openMap();
    else { say(RETORTS[retort++ % RETORTS.length]); oath.select(); }
  });
  document.getElementById("muggle").addEventListener("click", openMap);
  closeBtn.addEventListener("click", closeMap);

  function openMap() {
    if (isOpen) return;
    isOpen = true;
    oath.blur();
    gate.classList.add("leaving");
    var t = reduceMotion ? 0 : 500;
    setTimeout(function () {
      gate.hidden = true;
      stage.hidden = false;
      // Centre the map on narrow screens where it scrolls sideways.
      stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
      requestAnimationFrame(function () { requestAnimationFrame(function () { sheet.classList.add("open"); }); });
      closeBtn.hidden = false;

      var inkDone = reduceMotion ? 50 : 2600;
      document.fonts.ready.then(function () {
        writeOn(0, inkDone, 1400);
        writeOn(1, inkDone + 1300, 1800);
        writeOn(2, inkDone + 3000, 1200);
        writeOn(3, inkDone + 4000, 1600);
      });
      setTimeout(function () {
        if (!isOpen) return;
        spawnWalkers();
        connect();
        last = 0;
        nextOwl = performance.now() + 800;
        raf = requestAnimationFrame(frame);
        note(matchMedia("(hover: hover)").matches ? "Move your cursor to leave footprints. Hover over a room to read it." : "Tap the map to walk there. Tap a room to read it.");
      }, inkDone - 600);
    }, t);
  }

  function closeMap() {
    if (!isOpen) return;
    isOpen = false;
    hideCard();
    closeBtn.hidden = true;
    cancelAnimationFrame(raf);
    disconnect();
    sheet.classList.remove("open");
    setTimeout(function () {
      printLayer.innerHTML = ""; owlLayer.innerHTML = ""; whoLayer.innerHTML = "";
      prints = []; owls = []; walkers = []; you = null;
      writings.forEach(function (w) { w.rect.setAttribute("width", 0); });
    }, 900);
    setTimeout(function () {
      stage.hidden = true;
      gate.hidden = false;
      oath.value = "";
      requestAnimationFrame(function () { gate.classList.remove("leaving"); });
      say("Mischief managed.");
    }, reduceMotion ? 50 : 2100);
  }
})();
