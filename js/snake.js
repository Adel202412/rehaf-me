// js/snake.js
// Retro Snake game for REHAF (supports EN and AR via html[lang])

(function () {
  const root = document.getElementById("rehafSnakeApp");
  if (!root) return;

  const isAr = document.documentElement.lang === "ar";
  const COPY = isAr
    ? {
        title: "ثعبان REHAF الكلاسيكي",
        subtitle: "كلّما أكلت أكثر، يكبر الثعبان ويظهر اسم REHAF على امتداده.",
        scoreLabel: "النقاط",
        bestLabel: "الأفضل",
        lengthLabel: "الطول",
        startBtn: "ابدأ اللعب",
        resumeBtn: "متابعة",
        pauseBtn: "إيقاف مؤقت",
        playAgainBtn: "العب مجدداً",
        soundOn: "الصوت: تشغيل",
        soundOff: "الصوت: كتم",
        pausedTitle: "متوقف مؤقتاً",
        pausedHint: "اضغط متابعة أو Space للاستكمال.",
        gameOverTitle: "انتهت اللعبة",
        newRecord: "رقم قياسي جديد!",
        controlsHint: "استخدم الأسهم أو WASD أو أزرار الاتجاه أدناه.",
        up: "أعلى",
        down: "أسفل",
        left: "يسار",
        right: "يمين",
      }
    : {
        title: "REHAF Retro Snake",
        subtitle: "Eat targets to grow longer and spell REHAF across the board.",
        scoreLabel: "Score",
        bestLabel: "Best",
        lengthLabel: "Length",
        startBtn: "Start Game",
        resumeBtn: "Resume",
        pauseBtn: "Pause",
        playAgainBtn: "Play Again",
        soundOn: "Sound: On",
        soundOff: "Sound: Off",
        pausedTitle: "Paused",
        pausedHint: "Press Resume or Space to continue.",
        gameOverTitle: "Game Over",
        newRecord: "New High Score!",
        controlsHint: "Use Arrow keys, WASD, swipe, or the D-pad below.",
        up: "Up",
        down: "Down",
        left: "Left",
        right: "Right",
      };

  const canvas = document.getElementById("snakeCanvas");
  const ctx = canvas.getContext("2d");
  const overlay = document.getElementById("snakeOverlay");
  const overlayTitle = document.getElementById("snakeOverlayTitle");
  const overlayText = document.getElementById("snakeOverlayText");
  const primaryBtn = document.getElementById("snakePrimaryBtn");
  const pauseBtn = document.getElementById("snakePauseBtn");
  const soundBtn = document.getElementById("snakeSoundBtn");
  const scoreEl = document.getElementById("snakeScore");
  const bestEl = document.getElementById("snakeBest");
  const lengthEl = document.getElementById("snakeLength");

  const GRID_COLS = 20;
  const GRID_ROWS = 14;
  const CELL = 24;
  canvas.width = GRID_COLS * CELL;
  canvas.height = GRID_ROWS * CELL;

  const BRAND_LETTERS = ["R", "E", "H", "A", "F", "·", "M", "E"];
  const STORAGE_KEY = "rehaf_snake_best_v1";

  let state = "TITLE_MENU"; // 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER'
  let snake = [];
  let dir = { x: 1, y: 0 };
  let dirQueue = [];
  let food = { x: 14, y: 7, letter: "A" };
  let score = 0;
  let best = loadBest();
  let soundEnabled = true;
  let audioCtx = null;
  let tickTimer = null;
  let touchStart = null;

  function loadBest() {
    try {
      const saved = Number(localStorage.getItem(STORAGE_KEY));
      return Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch {
      return 0;
    }
  }

  function saveBest(value) {
    try {
      localStorage.setItem(STORAGE_KEY, String(value));
    } catch {
      // ignore storage errors
    }
  }

  function playTone(freq, duration, type, gainValue) {
    if (!soundEnabled) return;
    try {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCtor) return;
      if (!audioCtx) audioCtx = new AudioContextCtor();
      if (audioCtx.state === "suspended") audioCtx.resume();

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type || "square";
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(gainValue || 0.04, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        audioCtx.currentTime + duration
      );
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      // ignore audio context restrictions
    }
  }

  function resetGameData() {
    snake = [
      { x: 6, y: 7 },
      { x: 5, y: 7 },
      { x: 4, y: 7 },
    ];
    dir = { x: 1, y: 0 };
    dirQueue = [];
    score = 0;
    spawnFood();
    updateHud();
  }

  function spawnFood() {
    const occupied = new Set(snake.map((s) => `${s.x},${s.y}`));
    const free = [];
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        if (!occupied.has(`${x},${y}`)) free.push({ x, y });
      }
    }
    if (free.length === 0) {
      food = null;
      return;
    }
    const pick = free[Math.floor(Math.random() * free.length)];
    const nextLetter = BRAND_LETTERS[snake.length % BRAND_LETTERS.length];
    food = { x: pick.x, y: pick.y, letter: nextLetter };
  }

  function updateHud() {
    scoreEl.textContent = String(score);
    bestEl.textContent = String(best);
    lengthEl.textContent = String(snake.length);
  }

  function getSpeedMs() {
    return Math.max(72, 138 - Math.floor(score / 2) * 3);
  }

  function clearTick() {
    if (tickTimer !== null) {
      clearTimeout(tickTimer);
      tickTimer = null;
    }
  }

  function scheduleTick() {
    clearTick();
    if (state !== "PLAYING") return;
    tickTimer = setTimeout(() => {
      step();
      scheduleTick();
    }, getSpeedMs());
  }

  function setState(nextState) {
    state = nextState;
    clearTick();

    if (state === "TITLE_MENU") {
      overlay.hidden = false;
      overlayTitle.textContent = COPY.title;
      overlayText.textContent = COPY.subtitle;
      primaryBtn.textContent = COPY.startBtn;
      pauseBtn.disabled = true;
      pauseBtn.textContent = COPY.pauseBtn;
      draw();
      return;
    }

    if (state === "PLAYING") {
      overlay.hidden = true;
      pauseBtn.disabled = false;
      pauseBtn.textContent = COPY.pauseBtn;
      draw();
      scheduleTick();
      return;
    }

    if (state === "PAUSED") {
      overlay.hidden = false;
      overlayTitle.textContent = COPY.pausedTitle;
      overlayText.textContent = COPY.pausedHint;
      primaryBtn.textContent = COPY.resumeBtn;
      pauseBtn.disabled = false;
      pauseBtn.textContent = COPY.resumeBtn;
      draw();
      return;
    }

    if (state === "GAME_OVER") {
      overlay.hidden = false;
      const recordNote = score > 0 && score >= best ? ` · ${COPY.newRecord}` : "";
      overlayTitle.textContent = COPY.gameOverTitle;
      overlayText.textContent = `${COPY.scoreLabel}: ${score} · ${COPY.lengthLabel}: ${snake.length}${recordNote}`;
      primaryBtn.textContent = COPY.playAgainBtn;
      pauseBtn.disabled = true;
      pauseBtn.textContent = COPY.pauseBtn;
      draw();
    }
  }

  function step() {
    if (state !== "PLAYING") return;

    if (dirQueue.length > 0) {
      dir = dirQueue.shift();
    }

    const head = snake[0];
    const next = { x: head.x + dir.x, y: head.y + dir.y };

    // Wall collision
    if (
      next.x < 0 ||
      next.x >= GRID_COLS ||
      next.y < 0 ||
      next.y >= GRID_ROWS
    ) {
      playTone(170, 0.22, "sawtooth", 0.05);
      setState("GAME_OVER");
      return;
    }

    const willEat = food && next.x === food.x && next.y === food.y;
    const bodyToCheck = willEat ? snake : snake.slice(0, -1);

    if (bodyToCheck.some((seg) => seg.x === next.x && seg.y === next.y)) {
      playTone(170, 0.22, "sawtooth", 0.05);
      setState("GAME_OVER");
      return;
    }

    snake.unshift(next);

    if (willEat) {
      score += 1;
      if (score > best) {
        best = score;
        saveBest(best);
      }
      if (snake.length % 5 === 0) {
        playTone(660, 0.11, "square", 0.04);
      } else {
        playTone(520, 0.07, "square", 0.035);
      }
      spawnFood();
      if (!food) {
        updateHud();
        setState("GAME_OVER");
        return;
      }
      updateHud();
    } else {
      snake.pop();
    }

    draw();
  }

  function draw() {
    // Retro board background
    ctx.fillStyle = "#06100e";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle pixel grid
    ctx.strokeStyle = "rgba(0, 171, 154, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 1; x < GRID_COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * CELL + 0.5, 0);
      ctx.lineTo(x * CELL + 0.5, canvas.height);
      ctx.stroke();
    }
    for (let y = 1; y < GRID_ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * CELL + 0.5);
      ctx.lineTo(canvas.width, y * CELL + 0.5);
      ctx.stroke();
    }

    // Food target with next REHAF letter
    if (food) {
      const fx = food.x * CELL;
      const fy = food.y * CELL;
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(fx + 3, fy + 3, CELL - 6, CELL - 6);
      ctx.fillStyle = "#06100e";
      ctx.font = "800 13px 'Source Sans 3', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(food.letter, fx + CELL / 2, fy + CELL / 2 + 0.5);
    }

    // Snake segments spelling R E H A F · M E repeatedly
    for (let i = snake.length - 1; i >= 0; i--) {
      const seg = snake[i];
      const sx = seg.x * CELL;
      const sy = seg.y * CELL;
      const isHead = i === 0;
      const letter = BRAND_LETTERS[i % BRAND_LETTERS.length];

      ctx.fillStyle = isHead
        ? "#eaf6f3"
        : i % 2 === 0
          ? "#00ab9a"
          : "#00786c";
      ctx.fillRect(sx + 1.5, sy + 1.5, CELL - 3, CELL - 3);

      ctx.fillStyle = isHead ? "#06100e" : "#eaf6f3";
      ctx.font = "800 13px 'Source Sans 3', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(letter, sx + CELL / 2, sy + CELL / 2 + 0.5);
    }
  }

  function queueDirection(nextDir) {
    const last = dirQueue.length > 0 ? dirQueue[dirQueue.length - 1] : dir;
    if (nextDir.x === -last.x && nextDir.y === -last.y) return;
    if (nextDir.x === last.x && nextDir.y === last.y) return;
    if (dirQueue.length < 2) {
      dirQueue.push(nextDir);
    }
  }

  function handleActionButton() {
    if (state === "TITLE_MENU" || state === "GAME_OVER") {
      resetGameData();
      setState("PLAYING");
      canvas.focus({ preventScroll: true });
      return;
    }
    if (state === "PAUSED") {
      setState("PLAYING");
      canvas.focus({ preventScroll: true });
    }
  }

  function togglePause() {
    if (state === "PLAYING") {
      setState("PAUSED");
    } else if (state === "PAUSED") {
      setState("PLAYING");
    }
  }

  primaryBtn.addEventListener("click", handleActionButton);
  pauseBtn.addEventListener("click", togglePause);

  soundBtn.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    soundBtn.textContent = soundEnabled ? COPY.soundOn : COPY.soundOff;
    soundBtn.setAttribute("aria-pressed", String(soundEnabled));
  });

  // D-pad buttons
  root.querySelectorAll("[data-dir]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state === "TITLE_MENU" || state === "GAME_OVER") {
        resetGameData();
        setState("PLAYING");
      } else if (state === "PAUSED") {
        setState("PLAYING");
      }
      const d = btn.getAttribute("data-dir");
      if (d === "up") queueDirection({ x: 0, y: -1 });
      if (d === "down") queueDirection({ x: 0, y: 1 });
      if (d === "left") queueDirection({ x: -1, y: 0 });
      if (d === "right") queueDirection({ x: 1, y: 0 });
    });
  });

  // Keyboard controls
  document.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    const isArrow = [
      "arrowup",
      "arrowdown",
      "arrowleft",
      "arrowright",
    ].includes(key);
    const isWasd = ["w", "a", "s", "d"].includes(key);

    if (
      (isArrow || key === " ") &&
      (state === "PLAYING" || document.activeElement === canvas)
    ) {
      e.preventDefault();
    }

    if (key === " " || key === "p") {
      if (state === "PLAYING" || state === "PAUSED") {
        togglePause();
      } else if (document.activeElement === canvas) {
        handleActionButton();
      }
      return;
    }

    if (state !== "PLAYING") return;

    if (key === "arrowup" || key === "w") queueDirection({ x: 0, y: -1 });
    else if (key === "arrowdown" || key === "s") queueDirection({ x: 0, y: 1 });
    else if (key === "arrowleft" || key === "a") queueDirection({ x: -1, y: 0 });
    else if (key === "arrowright" || key === "d") queueDirection({ x: 1, y: 0 });
    else if (isWasd) return;
  });

  // Swipe support on canvas
  canvas.addEventListener(
    "touchstart",
    (e) => {
      if (!e.touches || e.touches.length === 0) return;
      touchStart = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    },
    { passive: true }
  );

  canvas.addEventListener(
    "touchend",
    (e) => {
      if (!touchStart || !e.changedTouches || e.changedTouches.length === 0)
        return;
      const dx = e.changedTouches[0].clientX - touchStart.x;
      const dy = e.changedTouches[0].clientY - touchStart.y;
      touchStart = null;
      if (Math.abs(dx) < 18 && Math.abs(dy) < 18) return;

      if (state !== "PLAYING") return;
      if (Math.abs(dx) > Math.abs(dy)) {
        queueDirection(dx > 0 ? { x: 1, y: 0 } : { x: -1, y: 0 });
      } else {
        queueDirection(dy > 0 ? { x: 0, y: 1 } : { x: 0, y: -1 });
      }
    },
    { passive: true }
  );

  // Initialize
  resetGameData();
  setState("TITLE_MENU");
})();
