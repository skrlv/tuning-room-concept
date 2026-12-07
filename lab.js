(() => {
  "use strict";

  const lab = document.getElementById("listen");
  if (!lab) return;

  // The idle traces are energy measured in logarithmic bands across the original
  // recording and its two filtered masters. The live trace uses the same bands.
  const presets = {
    balance: {
      gains: [0, 0, 0],
      trimDb: 0,
      levels: [
        -50, -48, -48, -42, -37, -35, -34, -34, -35, -36, -36, -36, -37, -38,
        -40, -40, -40, -40, -41, -40, -40, -40, -39, -42, -42, -43, -45, -44,
        -45, -44, -43, -45, -42, -43, -43, -47, -47, -47, -46, -47, -46, -46,
        -47, -48, -48, -47, -48, -48, -50, -51, -51, -51, -52, -52, -53, -52,
        -52, -53, -54, -54, -54, -54, -54, -53, -53, -53, -53, -53, -54, -54,
        -54, -55,
      ],
    },
    voice: {
      gains: [-8, 5.5, -3],
      trimDb: 1.27,
      levels: [
        -57, -54, -54, -48, -43, -41, -41, -40, -41, -42, -42, -42, -44, -44,
        -45, -45, -44, -44, -44, -43, -42, -41, -40, -43, -42, -43, -45, -43,
        -43, -42, -41, -42, -39, -40, -40, -44, -43, -43, -42, -41, -40, -40,
        -41, -42, -42, -42, -42, -43, -46, -47, -48, -49, -50, -51, -52, -52,
        -52, -53, -54, -55, -55, -55, -55, -55, -55, -55, -55, -55, -55, -55,
        -56, -57,
      ],
    },
    bass: {
      gains: [6, -3.5, -5],
      trimDb: -3.39,
      levels: [
        -48, -45, -45, -39, -34, -32, -32, -31, -32, -33, -33, -34, -35, -36,
        -38, -38, -39, -39, -40, -41, -41, -41, -41, -45, -45, -46, -48, -48,
        -48, -48, -47, -49, -46, -47, -47, -52, -52, -53, -52, -53, -53, -53,
        -54, -55, -55, -54, -54, -55, -56, -57, -57, -57, -58, -58, -59, -60,
        -60, -60, -61, -62, -62, -62, -62, -62, -62, -62, -62, -62, -62, -62,
        -63, -63,
      ],
    },
  };

  const find = (selector) => lab.querySelector(selector);
  const playButton = find(".lab-play");
  const playLabel = playButton.querySelector("span");
  const elapsed = find(".lab-elapsed");
  const length = find(".lab-length");
  const progress = find(".lab-progress");
  const clipDuration = progress.max;
  const volume = find(".lab-volume input");
  const status = find(".lab-message");
  const line = find(".lab-line");
  const bars = find(".lab-bars");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const assetRoot = new URL("./assets/", document.currentScript.src);
  const audio = new Audio();
  audio.preload = "none";

  let current = "balance";
  let processor;
  let fileMode = false;
  let mediaVersion = 0;
  let nextPosition = null;
  let frame = 0;
  let lastFrame = 0;
  let levels = presets.balance.levels.slice();
  let isMorphing = false;

  function draw(values) {
    const width = 720 / values.length;
    const coordinates = values.map((db, i) => {
      const x = (i + 0.5) * width;
      const y = Math.max(2, Math.min(158, ((-12 - db) * 160) / 48));
      return [x, +y.toFixed(2)];
    });
    line.setAttribute(
      "d",
      "M" + coordinates.map((point) => point.join(" ")).join(" L"),
    );
    bars.setAttribute(
      "d",
      coordinates
        .map(([x, y]) => "M" + x + " 160V" + Math.min(y + 3, 160))
        .join(" "),
    );
  }

  function getLiveLevels() {
    const { analyser, data, bands } = processor;
    analyser.getFloatFrequencyData(data);
    return bands.map(([low, high]) => {
      let energy = 0;
      for (let k = low; k < high; k++) energy += 10 ** (data[k] / 10);
      return Math.max(-68, 10 * Math.log10(Math.max(1e-8, energy)));
    });
  }

  function animate(now) {
    frame = 0;
    const playing =
      !!processor && !audio.paused && !audio.ended && audio.readyState >= 2;
    if (reducedMotion.matches) {
      isMorphing = false;
      levels = presets[current].levels.slice();
      draw(levels);
      return;
    }
    if (now - lastFrame > 48) {
      const target = playing ? getLiveLevels() : presets[current].levels;
      const factor = playing ? 0.48 : 0.46;
      levels = levels.map((value, i) => value + (target[i] - value) * factor);
      isMorphing =
        !playing &&
        levels.some((value, i) => Math.abs(target[i] - value) > 0.12);
      if (!playing && !isMorphing) levels = target.slice();
      draw(levels);
      lastFrame = now;
    }
    if (playing || isMorphing) frame = requestAnimationFrame(animate);
  }

  function refreshChart() {
    isMorphing = true;
    if (!frame) frame = requestAnimationFrame(animate);
  }

  function startProcessor() {
    if (processor || fileMode) return;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) {
      fileMode = true;
      return;
    }
    let context;
    try {
      context = new Context();
      const filters = [
        ["lowshelf", 170],
        ["peaking", 1350],
        ["highshelf", 3500],
      ].map(([type, hz], i) => {
        const filter = context.createBiquadFilter();
        filter.type = type;
        filter.frequency.value = hz;
        filter.Q.value = 0.85;
        filter.gain.value = presets[current].gains[i];
        return filter;
      });
      const trim = context.createGain();
      trim.gain.value = 10 ** (presets[current].trimDb / 20);
      const analyser = context.createAnalyser();
      analyser.fftSize = 8192;
      analyser.smoothingTimeConstant = 0.72;
      const gain = context.createGain();
      gain.gain.value = Number(volume.value) / 100;
      audio.volume = 1;
      const source = context.createMediaElementSource(audio);
      source.connect(filters[0]);
      filters[0]
        .connect(filters[1])
        .connect(filters[2])
        .connect(trim)
        .connect(analyser)
        .connect(gain)
        .connect(context.destination);
      const bands = levels.map((_, i) => {
        const bin =
          (32 * 2 ** ((i * 9) / (levels.length - 1)) * analyser.fftSize) /
          context.sampleRate;
        const low = Math.max(1, Math.round(bin / 1.16));
        return [
          low,
          Math.min(
            analyser.frequencyBinCount,
            Math.max(low + 1, Math.round(bin * 1.16)),
          ),
        ];
      });
      processor = {
        context,
        filters,
        trim,
        analyser,
        gain,
        bands,
        data: new Float32Array(analyser.frequencyBinCount),
      };
    } catch {
      if (context) context.close().catch(() => {});
      fileMode = true;
    }
  }

  function useFile(preset, position = 0) {
    mediaVersion++;
    nextPosition = position;
    audio.src = new URL("room-" + preset + ".mp3?v=night-owl", assetRoot).href;
    if (fileMode) audio.volume = Number(volume.value) / 100;
    audio.load();
  }

  function play() {
    startProcessor();
    if (!audio.getAttribute("src") || audio.error)
      useFile(fileMode ? current : "balance");
    const version = mediaVersion;
    status.textContent = "";
    const resume = processor ? processor.context.resume() : Promise.resolve();
    Promise.all([resume, audio.play()]).catch((error) => {
      if (version !== mediaVersion || error.name === "AbortError") return;
      audio.pause();
      status.textContent =
        "Не удалось включить звук. Проверьте соединение и нажмите «Слушать» ещё раз.";
    });
  }

  function select(preset) {
    if (!Object.hasOwn(presets, preset) || preset === current) return;
    current = preset;
    find('input[value="' + preset + '"]').checked = true;
    if (processor) {
      const time = processor.context.currentTime;
      processor.trim.gain.setTargetAtTime(
        10 ** (presets[preset].trimDb / 20),
        time,
        0.024,
      );
      processor.filters.forEach((filter, i) => {
        filter.gain.setTargetAtTime(presets[preset].gains[i], time, 0.024);
      });
    } else if (fileMode && audio.getAttribute("src")) {
      const wasPlaying = !audio.paused && !audio.ended;
      const position = nextPosition ?? audio.currentTime;
      useFile(preset, position);
      if (wasPlaying) play();
    }
    refreshChart();
  }

  function clock(seconds) {
    const whole = Math.floor(seconds);
    return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
  }

  function tick() {
    const duration = Number.isFinite(audio.duration)
      ? audio.duration
      : clipDuration;
    progress.max = duration;
    progress.value = audio.currentTime;
    elapsed.textContent = clock(audio.currentTime);
    length.textContent = clock(duration);
  }

  function playbackState() {
    const playing = !audio.paused && !audio.ended;
    playButton.toggleAttribute("data-playing", playing);
    playButton.setAttribute(
      "aria-label",
      playing ? "Поставить на паузу" : "Воспроизвести фрагмент",
    );
    playLabel.textContent = playing ? "Пауза" : "Слушать";
    refreshChart();
  }

  playButton.addEventListener("click", () =>
    audio.paused || audio.ended ? play() : audio.pause(),
  );
  find(".lab-restart").addEventListener("click", () => {
    nextPosition = null;
    if (audio.readyState) audio.currentTime = 0;
    play();
  });
  volume.addEventListener("input", () => {
    const amount = Number(volume.value) / 100;
    volume.setAttribute("aria-valuetext", volume.value + "%");
    if (processor)
      processor.gain.gain.setTargetAtTime(
        amount,
        processor.context.currentTime,
        0.015,
      );
    else audio.volume = amount;
  });
  lab
    .querySelectorAll('input[name="lab-preset"]')
    .forEach((input) =>
      input.addEventListener("change", () => select(input.value)),
    );
  document.addEventListener("click", (event) => {
    const entry = event.target.closest('a[href="#listen"][data-listen-preset]');
    if (entry) select(entry.dataset.listenPreset);
  });
  audio.addEventListener("loadedmetadata", () => {
    if (nextPosition !== null) {
      const start = nextPosition;
      nextPosition = null;
      if (start > 0) audio.currentTime = Math.min(start, audio.duration);
    }
    tick();
  });
  audio.addEventListener("timeupdate", tick);
  for (const name of ["playing", "pause", "ended"])
    audio.addEventListener(name, playbackState);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) audio.pause();
  });
  window.addEventListener("pagehide", () => audio.pause());
  if (reducedMotion.addEventListener)
    reducedMotion.addEventListener("change", refreshChart);
  draw(levels);
})();
