// Jorge vs. the Lag Boss — a small cartoon fighting game.
// Plain canvas + JavaScript, no libraries. Best of 3 rounds.
(() => {
  const canvas = document.getElementById("fight");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const W = 960, H = 480, FLOOR = 412;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const overlay = document.querySelector(".game-overlay");
  const overlayTitle = overlay.querySelector(".go-title");
  const overlayText = overlay.querySelector(".go-text");
  const startBtn = overlay.querySelector(".go-start");
  const soundBtn = document.querySelector(".game-sound");
  const wrap = document.querySelector(".game-wrap");

  // ---------- Canvas sizing (sharp on high-DPI screens) ----------
  const fit = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  fit();
  window.addEventListener("resize", fit);

  // ---------- Assets ----------
  const head = new Image();
  head.src = "assets/jorge-head.png";

  // ---------- Colours (match the site) ----------
  const C = { ink: "#241319", pink: "#E7D9DC", gum: "#FF9EC2", sun: "#FFD84D", sky: "#9AD8FF", white: "#FFFFFF", skin: "#E3B48E", suit: "#1D1A1F", boss: "#B79CFF", bossDark: "#7E5FE0" };

  // ---------- Sound (tiny synth, no files) ----------
  let audio = null, soundOn = true;
  const beep = (type) => {
    if (!soundOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime;
      const o = audio.createOscillator(), g = audio.createGain();
      o.connect(g); g.connect(audio.destination);
      const set = { hit: [180, 60, "square", .18, .12], kick: [120, 40, "square", .22, .16], block: [700, 500, "triangle", .1, .06], swing: [500, 900, "sine", .04, .08], ko: [300, 40, "sawtooth", .2, .7], go: [440, 880, "triangle", .12, .25] }[type];
      o.type = set[2];
      o.frequency.setValueAtTime(set[0], t);
      o.frequency.exponentialRampToValueAtTime(set[1], t + set[4]);
      g.gain.setValueAtTime(set[3], t);
      g.gain.exponentialRampToValueAtTime(.001, t + set[4]);
      o.start(t); o.stop(t + set[4] + .02);
    } catch (e) { /* audio not available */ }
  };
  soundBtn.addEventListener("click", () => {
    soundOn = !soundOn;
    soundBtn.setAttribute("aria-pressed", String(!soundOn));
    soundBtn.textContent = soundOn ? "Sound: on" : "Sound: off";
  });

  // ---------- Input ----------
  const keys = {};
  const KEYMAP = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "jump", KeyW: "jump", Space: "jump", KeyJ: "punch", KeyK: "kick", KeyL: "block", ArrowDown: "block", KeyS: "block" };
  const pressed = {}; // one-shot presses for attacks
  window.addEventListener("keydown", (e) => {
    const k = KEYMAP[e.code];
    if (!k || !playing()) return;
    e.preventDefault();
    if (!keys[k]) pressed[k] = true;
    keys[k] = true;
  });
  window.addEventListener("keyup", (e) => { const k = KEYMAP[e.code]; if (k) keys[k] = false; });
  document.querySelectorAll("[data-pad]").forEach((b) => {
    const k = b.dataset.pad;
    const down = (e) => { e.preventDefault(); if (!keys[k]) pressed[k] = true; keys[k] = true; b.classList.add("down"); };
    const up = () => { keys[k] = false; b.classList.remove("down"); };
    b.addEventListener("pointerdown", down);
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => b.addEventListener(ev, up));
  });

  // ---------- Fighters ----------
  const MOVES = {
    punch: { wind: .06, active: .16, total: .28, reach: 98, top: 128, bottom: 92, dmg: 7, push: 160 },
    kick:  { wind: .12, active: .24, total: .42, reach: 122, top: 84, bottom: 36, dmg: 11, push: 260 },
  };
  const makeFighter = (name, x, facing, cpu) => ({ name, x, y: FLOOR, vx: 0, vy: 0, facing, cpu, hp: 100, state: "idle", t: 0, hitDone: false, blink: 0, think: 0, plan: null, planT: 0, lagCd: 3 });
  let p1, p2, round, wins, timer, phase, phaseT, pops, shake, raf = null, last = 0, visible = true, started = false;

  const resetRound = () => {
    p1 = makeFighter("Jorge", 260, 1, false);
    p2 = makeFighter("Lag Boss", 700, -1, true);
    timer = 60; pops = []; shake = 0;
    phase = "intro"; phaseT = 0;
  };
  const newMatch = () => { round = 1; wins = [0, 0]; resetRound(); };

  const grounded = (f) => f.y >= FLOOR - .5;
  const busy = (f) => ["punch", "kick", "hit", "ko"].includes(f.state);
  const setState = (f, s) => { f.state = s; f.t = 0; f.hitDone = false; };

  const attack = (f, type) => {
    if (busy(f)) return;
    setState(f, type);
    f.vx = grounded(f) ? 0 : f.vx;
    beep("swing");
  };

  const act = (f, input, dt) => {
    if (f.state === "ko") return;
    if (f.state === "hit") { if (f.t > .26) setState(f, "idle"); return; }
    if (f.state === "punch" || f.state === "kick") {
      if (f.t > MOVES[f.state].total) setState(f, grounded(f) ? "idle" : "jump");
      return;
    }
    if (input.punch) return attack(f, "punch");
    if (input.kick) return attack(f, "kick");
    if (input.block && grounded(f)) { if (f.state !== "block") setState(f, "block"); f.vx = 0; return; }
    if (f.state === "block") setState(f, "idle");
    const speed = 270 * (f.cpu ? f.speedMul || 1 : 1);
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (grounded(f)) {
      f.vx = dir * speed;
      if (input.jump) { f.vy = -830; setState(f, "jump"); return; }
      const want = dir ? "walk" : "idle";
      if (f.state !== want) setState(f, want);
    } else {
      f.vx += dir * speed * 3 * dt;
      f.vx = Math.max(-speed, Math.min(speed, f.vx));
    }
  };

  // CPU brain: reacts with a short delay, mixes attacks, blocks, and "lags" (teleports a step)
  const cpuInput = (f, foe, dt) => {
    const input = {};
    const dist = Math.abs(foe.x - f.x);
    const toward = foe.x > f.x ? "right" : "left";
    const away = toward === "right" ? "left" : "right";
    f.lagCd -= dt;
    f.planT -= dt;
    f.think -= dt;
    if (f.think <= 0) {
      f.think = .16 + Math.random() * (.3 - round * .05);
      const foeAttacking = foe.state === "punch" || foe.state === "kick";
      if (dist > 135) {
        if (f.lagCd <= 0 && Math.random() < .35) {
          f.lagCd = 3 + Math.random() * 2;
          f.blink = .35;
          f.x += Math.sign(foe.x - f.x) * Math.min(dist - 90, 160);
          f.plan = null;
        } else { f.plan = toward; f.planT = .3; }
      } else if (foeAttacking && Math.random() < .35 + round * .08) {
        f.plan = "block"; f.planT = .35;
      } else {
        const r = Math.random();
        if (r < .42) f.plan = "punch";
        else if (r < .74) f.plan = "kick";
        else if (r < .84 && grounded(f)) f.plan = "jump";
        else { f.plan = away; f.planT = .25; }
      }
    }
    if (f.plan === "punch" || f.plan === "kick" || f.plan === "jump") { input[f.plan] = true; f.plan = null; }
    else if (f.plan && f.planT > 0) input[f.plan] = true;
    return input;
  };

  const physics = (f, dt) => {
    if (f.state !== "hit" && f.state !== "ko" && grounded(f) && !busy(f) && f.state !== "walk") f.vx *= .8;
    if (f.state === "hit" || f.state === "ko") f.vx *= Math.pow(.02, dt);
    f.vy += 2300 * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.y >= FLOOR) { f.y = FLOOR; f.vy = 0; if (f.state === "jump") setState(f, "idle"); }
    f.x = Math.max(50, Math.min(W - 50, f.x));
    f.t += dt;
    if (f.blink > 0) f.blink -= dt;
  };

  const face = (a, b) => {
    if (busy(a) || a.state === "block") return;
    a.facing = b.x > a.x ? 1 : -1;
  };

  const separate = () => {
    const min = 70, dx = p2.x - p1.x;
    if (Math.abs(dx) < min && Math.abs(p1.y - p2.y) < 120) {
      const push = (min - Math.abs(dx)) / 2 * Math.sign(dx || 1);
      p1.x -= push; p2.x += push;
    }
  };

  const POW = ["POW!", "BAM!", "WHAM!", "BOP!", "ZAP!"];
  const checkHit = (a, b) => {
    const m = MOVES[a.state];
    if (!m || a.hitDone || a.t < m.wind || a.t > m.active) return;
    const reachX = a.x + a.facing * m.reach;
    const inX = a.facing > 0 ? b.x - 30 < reachX && b.x + 30 > a.x : b.x + 30 > reachX && b.x - 30 < a.x;
    const atkTop = a.y - m.top, atkBot = a.y - m.bottom;
    const bodyTop = b.y - 190, bodyBot = b.y;
    if (!inX || atkBot < bodyTop || atkTop > bodyBot || b.state === "ko") return;
    a.hitDone = true;
    const blocked = b.state === "block" && b.facing === -a.facing;
    const dmg = blocked ? Math.ceil(m.dmg * .2) : m.dmg;
    b.hp = Math.max(0, b.hp - dmg);
    b.vx = a.facing * (blocked ? m.push * .5 : m.push);
    const px = (a.x + b.x) / 2, py = a.y - (m.top + m.bottom) / 2;
    if (blocked) {
      beep("block");
      pops.push({ text: "BLOCK", x: px, y: py, t: 0, color: C.sky });
    } else {
      beep(a.state === "kick" ? "kick" : "hit");
      setState(b, "hit");
      if (!grounded(b)) b.vy = -300;
      pops.push({ text: POW[Math.floor(Math.random() * POW.length)], x: px, y: py, t: 0, color: a.state === "kick" ? C.sun : C.gum });
      if (!reduceMotion) shake = a.state === "kick" ? 9 : 5;
    }
    if (b.hp <= 0) { setState(b, "ko"); b.vy = -420; b.vx = a.facing * 340; beep("ko"); }
  };

  // ---------- Game flow ----------
  const playing = () => started && phase !== "over";
  const endRound = (winner) => {
    phase = "roundEnd"; phaseT = 0;
    if (winner === 1) wins[0]++; else if (winner === 2) wins[1]++;
    endWinner = winner;
  };
  let endWinner = 0;

  const update = (dt) => {
    phaseT += dt;
    if (phase === "intro") {
      if (phaseT > 1.7) { phase = "fight"; phaseT = 0; }
    } else if (phase === "fight") {
      timer -= dt;
      const in1 = { left: keys.left, right: keys.right, jump: pressed.jump, punch: pressed.punch, kick: pressed.kick, block: keys.block };
      act(p1, in1, dt);
      act(p2, cpuInput(p2, p1, dt), dt);
      if (p1.hp <= 0 || p2.hp <= 0) endRound(p1.hp > 0 ? 1 : 2);
      else if (timer <= 0) { timer = 0; endRound(p1.hp > p2.hp ? 1 : p2.hp > p1.hp ? 2 : 0); }
    } else if (phase === "roundEnd") {
      if (phaseT > 2.6) {
        if (wins[0] === 2 || wins[1] === 2 || round === 3) return finish();
        round++; resetRound();
      }
    }
    for (const k in pressed) pressed[k] = false;
    [p1, p2].forEach((f) => physics(f, dt));
    face(p1, p2); face(p2, p1);
    separate();
    checkHit(p1, p2); checkHit(p2, p1);
    pops.forEach((p) => (p.t += dt));
    pops = pops.filter((p) => p.t < .7);
    shake *= Math.pow(.001, dt);
  };

  const finish = () => {
    phase = "over";
    const jorgeWon = wins[0] > wins[1];
    overlayTitle.textContent = jorgeWon ? "Jorge wins!" : wins[0] === wins[1] ? "It's a draw!" : "Lag Boss wins";
    overlayText.textContent = jorgeWon ? "The lag never stood a chance. Keep going!" : "Keep going — try a mix of punches, kicks and blocks.";
    startBtn.textContent = "Play again";
    overlay.hidden = false;
    startBtn.focus({ preventScroll: true });
  };

  // ---------- Drawing ----------
  const line = (x1, y1, x2, y2, w, color) => {
    ctx.lineCap = "round";
    ctx.strokeStyle = C.ink; ctx.lineWidth = w + 7;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  };
  const blob = (x, y, r, color) => {
    ctx.fillStyle = color; ctx.strokeStyle = C.ink; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  };
  const rrect = (x, y, w, h, r, fill) => {
    ctx.fillStyle = fill; ctx.strokeStyle = C.ink; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.stroke();
  };

  // Limb pose for each state: [front hand dx,dy], [back hand], [front foot], [back foot] (relative to hips, facing right)
  const pose = (f) => {
    const s = f.state, t = f.t;
    const bob = Math.sin(performance.now() / 180) * 3;
    const walk = Math.sin(t * 14) * 18;
    let P = { fh: [34, -88 + bob], bh: [16, -96 + bob], ff: [22, 0], bf: [-20, 0], lean: 0, bodyDy: bob };
    if (s === "walk") { P.ff = [14 + walk, 0]; P.bf = [-14 - walk, 0]; }
    if (s === "jump") { P.ff = [26, -34]; P.bf = [-18, -22]; P.fh = [30, -120]; P.bh = [-10, -112]; }
    if (s === "block") { P.fh = [30, -122]; P.bh = [26, -108]; P.lean = -4; }
    if (s === "punch") {
      const m = MOVES.punch, k = t < m.wind ? t / m.wind * .3 : t < m.active ? 1 : Math.max(0, 1 - (t - m.active) / (m.total - m.active));
      P.fh = [34 + 62 * k, -110]; P.lean = 8 * k;
    }
    if (s === "kick") {
      const m = MOVES.kick, k = t < m.wind ? t / m.wind * .4 : t < m.active ? 1 : Math.max(0, 1 - (t - m.active) / (m.total - m.active));
      P.ff = [22 + 92 * k, -62 * k]; P.lean = -10 * k; P.fh = [10, -100]; P.bh = [-20, -92];
    }
    if (s === "hit") { P.lean = -14; P.fh = [-6, -70]; P.bh = [-24, -80]; }
    return P;
  };

  const drawJorge = (f) => {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(f.facing, 1);
    if (f.state === "ko") { ctx.rotate(-Math.min(f.t * 5, 1) * Math.PI / 2); ctx.translate(-10, 0); }
    const P = pose(f);
    const hip = -78;
    // legs
    line(-8, hip, P.bf[0], P.bf[1] - 4, 15, C.suit);
    line(8, hip, P.ff[0], P.ff[1] - 4, 15, C.suit);
    blob(P.bf[0] + 6, P.bf[1] - 4, 9, C.ink); blob(P.ff[0] + 6, P.ff[1] - 4, 9, C.ink);
    ctx.save(); ctx.rotate(P.lean * Math.PI / 180);
    // back arm
    line(-4, hip - 62 + P.bodyDy, P.bh[0], P.bh[1], 13, C.suit); blob(P.bh[0], P.bh[1], 10, C.skin);
    // torso: suit, shirt, tie
    rrect(-30, hip - 74 + P.bodyDy, 60, 84, 18, C.suit);
    ctx.fillStyle = C.white; ctx.beginPath(); ctx.moveTo(-12, hip - 72 + P.bodyDy); ctx.lineTo(12, hip - 72 + P.bodyDy); ctx.lineTo(0, hip - 36 + P.bodyDy); ctx.fill();
    ctx.fillStyle = "#0E0C10"; ctx.beginPath(); ctx.moveTo(-4, hip - 68 + P.bodyDy); ctx.lineTo(4, hip - 68 + P.bodyDy); ctx.lineTo(6, hip - 30 + P.bodyDy); ctx.lineTo(0, hip - 22 + P.bodyDy); ctx.lineTo(-6, hip - 30 + P.bodyDy); ctx.fill();
    // front arm
    line(8, hip - 60 + P.bodyDy, P.fh[0], P.fh[1], 13, C.suit); blob(P.fh[0], P.fh[1], 11, C.skin);
    // head (Jorge's real face)
    const hy = hip - 74 + P.bodyDy;
    if (head.complete && head.naturalWidth) {
      const hw = 92, hh = hw * head.naturalHeight / head.naturalWidth;
      ctx.save();
      if (f.facing < 0) { ctx.scale(-1, 1); } // keep the face un-mirrored
      ctx.drawImage(head, -hw / 2 + (f.facing < 0 ? -4 : 4), hy - hh + 12, hw, hh);
      ctx.restore();
    } else blob(4, hy - 40, 40, C.skin);
    ctx.restore();
    ctx.restore();
  };

  const drawBoss = (f) => {
    if (f.blink > 0 && Math.floor(f.blink * 30) % 2) return; // lag flicker
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(f.facing, 1);
    if (f.state === "ko") { ctx.rotate(-Math.min(f.t * 5, 1) * Math.PI / 2); ctx.translate(-10, 0); }
    const P = pose(f);
    const hip = -74;
    line(-10, hip, P.bf[0], P.bf[1] - 4, 16, C.bossDark);
    line(10, hip, P.ff[0], P.ff[1] - 4, 16, C.bossDark);
    blob(P.bf[0] + 6, P.bf[1] - 6, 11, C.ink); blob(P.ff[0] + 6, P.ff[1] - 6, 11, C.ink);
    ctx.save(); ctx.rotate(P.lean * Math.PI / 180);
    line(-6, hip - 58 + P.bodyDy, P.bh[0], P.bh[1], 14, C.bossDark); blob(P.bh[0], P.bh[1], 13, C.gum);
    rrect(-36, hip - 78 + P.bodyDy, 72, 88, 24, C.boss);
    // belly "wifi" badge
    ctx.strokeStyle = C.ink; ctx.lineWidth = 4;
    for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(0, hip - 18 + P.bodyDy, i * 8, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke(); }
    blob(0, hip - 18 + P.bodyDy, 3, C.ink);
    line(8, hip - 58 + P.bodyDy, P.fh[0], P.fh[1], 14, C.bossDark); blob(P.fh[0], P.fh[1], 14, C.gum);
    // monitor head with a loading spinner and angry eyes
    const hy = hip - 78 + P.bodyDy;
    rrect(-44, hy - 84, 88, 74, 16, C.white);
    rrect(-34, hy - 74, 68, 54, 10, "#2B1A3E");
    ctx.save(); ctx.translate(0, hy - 47);
    const a = performance.now() / 160;
    ctx.strokeStyle = C.sun; ctx.lineWidth = 5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(0, 0, 14, a, a + Math.PI * 1.4); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = C.gum; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-26, hy - 66); ctx.lineTo(-12, hy - 60); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(26, hy - 66); ctx.lineTo(12, hy - 60); ctx.stroke();
    // antenna
    line(10, hy - 84, 22, hy - 110, 4, C.ink); blob(22, hy - 112, 7, C.sun);
    ctx.restore();
    ctx.restore();
  };

  const drawStage = () => {
    ctx.fillStyle = C.sky; ctx.fillRect(0, 0, W, H);
    // sunburst
    ctx.save(); ctx.translate(W / 2, FLOOR + 40); ctx.fillStyle = "rgba(255,255,255,.28)";
    for (let i = 0; i < 18; i++) { ctx.rotate(Math.PI / 9); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-60, -900); ctx.lineTo(60, -900); ctx.fill(); }
    ctx.restore();
    // clouds
    [[170, 170, .9], [800, 150, .75], [500, 210, .55]].forEach(([x, y, s]) => {
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      ctx.fillStyle = C.white; ctx.strokeStyle = C.ink; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(-30, 6, 24, Math.PI * .5, Math.PI * 1.5); ctx.arc(0, -10, 30, Math.PI, 0); ctx.arc(34, 6, 22, Math.PI * 1.5, Math.PI * .5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    });
    // floor
    ctx.fillStyle = C.sun; ctx.fillRect(0, FLOOR, W, H - FLOOR);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, FLOOR); ctx.lineTo(W, FLOOR); ctx.stroke();
    ctx.lineWidth = 3;
    for (let x = -40; x < W; x += 80) { ctx.beginPath(); ctx.moveTo(x, FLOOR + 10); ctx.lineTo(x + 30, H); ctx.stroke(); }
    // shadows
    [p1, p2].forEach((f) => {
      const s = Math.max(.4, 1 - (FLOOR - f.y) / 300);
      ctx.fillStyle = "rgba(36,19,25,.22)"; ctx.beginPath(); ctx.ellipse(f.x, FLOOR + 6, 44 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fill();
    });
  };

  const drawBar = (x, y, w, hp, name, right, roundWins) => {
    rrect(x, y, w, 30, 15, C.white);
    const fw = (w - 8) * hp / 100;
    ctx.fillStyle = hp > 30 ? C.gum : "#FF5A5A";
    ctx.beginPath(); ctx.roundRect(right ? x + 4 + (w - 8 - fw) : x + 4, y + 4, Math.max(fw, 0), 22, 11); ctx.fill();
    ctx.fillStyle = C.ink; ctx.font = "26px 'Bagel Fat One', system-ui"; ctx.textAlign = right ? "right" : "left";
    ctx.fillText(name, right ? x + w : x, y + 62);
    for (let i = 0; i < 2; i++) {
      const cx = right ? x + 14 + i * 26 : x + w - 14 - i * 26; // round-win dots sit on the inner end, under the bar
      blob(cx, y + 48, 9, i < roundWins ? C.sun : C.white);
    }
  };

  const drawHUD = () => {
    drawBar(24, 20, 360, p1.hp, "Jorge", false, wins[0]);
    drawBar(W - 384, 20, 360, p2.hp, "Lag Boss", true, wins[1]);
    blob(W / 2, 38, 32, C.white);
    ctx.fillStyle = C.ink; ctx.font = "30px 'Bagel Fat One', system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(Math.ceil(timer)), W / 2, 40);
    ctx.textBaseline = "alphabetic";
  };

  const burst = (x, y, r, color, spikes = 12) => {
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = i * Math.PI / spikes, rr = i % 2 ? r * .62 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 4; ctx.stroke();
  };

  const drawPops = () => {
    pops.forEach((p) => {
      const k = Math.min(1, p.t / .12), s = .6 + .4 * k;
      ctx.save(); ctx.translate(p.x, p.y - p.t * 40); ctx.scale(s, s); ctx.rotate(-.12);
      burst(0, 0, 50, p.color);
      ctx.fillStyle = C.ink; ctx.font = "26px 'Bagel Fat One', system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(p.text, 0, 2);
      ctx.restore();
    });
    ctx.textBaseline = "alphabetic";
  };

  const banner = (text, sub) => {
    ctx.save(); ctx.translate(W / 2, H / 2 - 20); ctx.rotate(-.04);
    burst(0, 0, 150, C.sun, 16);
    ctx.fillStyle = C.ink; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "54px 'Bagel Fat One', system-ui"; ctx.fillText(text, 0, sub ? -10 : 2);
    if (sub) { ctx.font = "24px 'Bagel Fat One', system-ui"; ctx.fillText(sub, 0, 36); }
    ctx.restore();
    ctx.textBaseline = "alphabetic";
  };

  const draw = () => {
    ctx.save();
    if (shake > .3) ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
    drawStage();
    drawJorge(p1);
    drawBoss(p2);
    drawPops();
    ctx.restore();
    drawHUD();
    if (phase === "intro") phaseT < .9 ? banner(`Round ${round}`) : banner("Fight!");
    if (phase === "roundEnd") {
      const ko = p1.hp <= 0 || p2.hp <= 0;
      banner(ko ? "K.O.!" : "Time!", endWinner === 1 ? "Jorge takes the round" : endWinner === 2 ? "Lag Boss takes the round" : "Draw");
    }
  };

  // ---------- Loop ----------
  const loop = (now) => {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    if (phase !== "over") update(dt);
    draw();
    raf = visible && !document.hidden && phase !== "over" ? requestAnimationFrame(loop) : null;
  };
  const run = () => { if (!raf && started && visible && !document.hidden && phase !== "over") { last = performance.now(); raf = requestAnimationFrame(loop); } };

  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible) run(); else Object.keys(keys).forEach((k) => (keys[k] = false));
  }, { threshold: .2 }).observe(wrap);
  document.addEventListener("visibilitychange", run);

  startBtn.addEventListener("click", () => {
    newMatch();
    started = true;
    overlay.hidden = true;
    beep("go");
    canvas.focus({ preventScroll: true });
    run();
  });

  // Draw a still first frame behind the start screen
  newMatch();
  const firstFrame = () => { phase = "fight"; draw(); phase = "intro"; };
  head.onload = firstFrame;
  if (document.fonts) document.fonts.ready.then(firstFrame);
  firstFrame();
})();
