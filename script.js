(() => {
  const steps = 16;
  const scoreVerticalOffset = 110;
  const staffStep = 6;
  const scoreStartX = 144.375;
  const scoreStepWidth = 48.75;
  const maxSampleBytes = 25 * 1024 * 1024;
  const sampleVolumeStorageKey = "pulse-sample-volume-v1";
  const repositorySamples = new Map([
    ["sound_effect/1214b.WAV", "1214b.WAV"],
    ["sound_effect/1215b.WAV", "1215b.WAV"],
    ["sound_effect/strong beat.wav", "strong beat.wav"],
    ["sound_effect/woman hiss.mp3", "woman hiss.mp3"]
  ]);
  const tracks = [
    { id: "kick", name: "KICK", type: "LOW END", color: "#c9f45b", icon: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 4v5m0 6v5M4 12h5m6 0h5"' },
    { id: "snare", name: "SNARE", type: "BACKBEAT", color: "#ff8065", icon: '<path d="M5 8h14l-1 8H6L5 8Z"/><path d="m7 18-1 2m5-2-.5 2m5-2 .5 2m3-2 1 2M8 5l1 2m3-3v3m3-2-1 2"' },
    { id: "hat", name: "CLOSED HAT", type: "HIGH END", color: "#70c8ff", icon: '<path d="M5 9h14l-2 3H7L5 9Zm0 6h14l-2-3H7l-2 3Z"/><path d="M12 4v2m-5-3 1 2m9-2-1 2"' },
    { id: "openhat", name: "OPEN HAT", type: "AIR", color: "#c79aff", icon: '<path d="M5 8h14l-1 3H6L5 8Zm0 5h14l-2 4H7l-2-4Z"/><path d="M12 3v2M5 4l2 2m12-2-2 2"' }
  ];
  const sampleTrack = {
    id: "sample",
    name: "CUSTOM SOUND",
    type: "UPLOAD A SOUND ABOVE",
    color: "#ffd477",
    icon: '<path d="M12 3 21 12 12 21 3 12 12 3Z"/><path d="M12 8v8m-4-4h8"/>'
  };
  const sequencerTracks = [...tracks, sampleTrack];
  const defaults = {
    kick:    [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
    snare:   [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hat:     [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    openhat: [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1],
    sample: Array(steps).fill(0)
  };
  const storageKey = "pulse-drum-pattern-v1";
  let pattern = loadPattern();
  let audioContext;
  let masterGain;
  let sampleGain;
  let noiseBuffer;
  let sampleBuffer;
  let sampleName = "";
  let sampleSource = "";
  let isPlaying = false;
  let currentStep = 0;
  let nextStepTime = 0;
  let schedulerTimer;
  let playbackGeneration = 0;
  let autoRandomize = false;
  let loopsCompleted = 0;
  const lookahead = 0.1;
  const scheduleInterval = 25;

  const sequencer = document.querySelector("#sequencer");
  const stepNumbers = document.querySelector("#step-numbers");
  const playButton = document.querySelector("#play-button");
  const playLabel = document.querySelector("#play-label");
  const tempoInput = document.querySelector("#tempo");
  const tempoValue = document.querySelector("#tempo-value");
  const volumeInput = document.querySelector("#volume");
  const sampleVolumeInput = document.querySelector("#sample-volume");
  const sampleVolumeValue = document.querySelector("#sample-volume-value");
  const statusText = document.querySelector("#status-text");
  const statusPulse = document.querySelector("#status-pulse");
  const samplePreviewButton = document.querySelector("#sample-preview");
  const soundPicker = document.querySelector("#sound-picker");
  const sampleUploadInput = document.querySelector("#sample-upload");
  const score = document.querySelector("#score");
  const autoRandomButton = document.querySelector("#auto-random-button");
  const scoreTracks = [
    { id: "kick", y: 88 + scoreVerticalOffset, className: "score-kick", shape: "note" },
    { id: "snare", y: 58 + scoreVerticalOffset, className: "score-snare", shape: "note" },
    { id: "hat", y: 28 + scoreVerticalOffset, className: "score-hat", shape: "x" },
    { id: "openhat", y: 22 + scoreVerticalOffset - 2 * 7 * staffStep, className: "score-openhat", shape: "open-x" },
    { id: "sample", y: 126, className: "score-sample", shape: "diamond" }
  ];

  function loadPattern() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved && tracks.every(({ id }) => Array.isArray(saved[id]) && saved[id].length === steps && saved[id].every((value) => Number.isInteger(value) && value >= 0 && value <= 1))) {
        const validSamplePattern = Array.isArray(saved.sample) && saved.sample.length === steps && saved.sample.every((value) => Number.isInteger(value) && value >= 0 && value <= 1);
        return { ...saved, sample: validSamplePattern ? saved.sample : Array(steps).fill(0) };
      }
    } catch (error) {
      console.warn("Could not load the saved drum pattern.", error);
    }
    return structuredClone(defaults);
  }

  function savePattern() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(pattern));
    } catch (error) {
      console.warn("Could not save the drum pattern.", error);
    }
  }

  function loadSampleVolume() {
    sampleVolumeInput.value = "70";
    try {
      const saved = localStorage.getItem(sampleVolumeStorageKey);
      if (saved !== null && Number.isFinite(Number(saved)) && Number(saved) >= 0 && Number(saved) <= 100) {
        sampleVolumeInput.value = saved;
      }
    } catch (error) {
      console.warn("Could not load the custom sound volume.", error);
    }
    sampleVolumeValue.value = sampleVolumeInput.value;
    sampleVolumeValue.textContent = sampleVolumeInput.value;
  }

  function svgElement(name, attributes = {}) {
    const element = document.createElementNS("http://www.w3.org/2000/svg", name);
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
    return element;
  }

  function renderScore() {
    const staffTop = 34 + scoreVerticalOffset;
    const staffBottom = 82 + scoreVerticalOffset;
    score.replaceChildren();

    [34, 46, 58, 70, 82].forEach((y) => {
      y += scoreVerticalOffset;
      score.append(svgElement("line", { x1: 120, x2: 900, y1: y, y2: y, class: "score-staff" }));
    });
    score.append(svgElement("path", { d: `M45 ${44 + scoreVerticalOffset}v28m12-28v28`, class: "score-percussion-clef" }));
    const timeTop = svgElement("text", { x: 89, y: 52 + scoreVerticalOffset, class: "score-time" });
    const timeBottom = svgElement("text", { x: 89, y: 72 + scoreVerticalOffset, class: "score-time" });
    timeTop.textContent = "4";
    timeBottom.textContent = "4";
    score.append(timeTop, timeBottom);
    score.append(svgElement("line", { x1: 120, x2: 120, y1: staffTop, y2: staffBottom, class: "score-bar" }));
    for (let beat = 1; beat < 4; beat += 1) {
      const x = 120 + beat * scoreStepWidth * 4;
      score.append(svgElement("line", { x1: x, x2: x, y1: staffTop, y2: staffBottom, class: "score-beat" }));
    }
    score.append(svgElement("line", { x1: 900, x2: 900, y1: staffTop, y2: staffBottom, class: "score-bar" }));
    score.append(svgElement("line", { id: "score-playhead", x1: scoreStartX, x2: scoreStartX, y1: 8, y2: 220, class: "score-playhead", visibility: "hidden" }));

    for (let step = 0; step < steps; step += 1) {
      const activeTracks = scoreTracks.filter(({ id }) => pattern[id][step]);
      if (!activeTracks.length) continue;
      const x = scoreStartX + step * scoreStepWidth;
      if (pattern.openhat[step]) {
        for (let y = staffTop - 2 * staffStep; y >= scoreTracks[3].y; y -= 2 * staffStep) {
          score.append(svgElement("line", { x1: x - 9, x2: x + 9, y1: y, y2: y, class: "score-ledger" }));
        }
      }
      const stemTop = Math.min(...activeTracks.map(({ y }) => y)) - 34;
      score.append(svgElement("line", { x1: x + 7, x2: x + 7, y1: stemTop, y2: Math.max(...activeTracks.map(({ y }) => y)), class: "score-stem" }));
      score.append(svgElement("path", { d: `M${x + 7} ${stemTop} q 13 3 8 10 M${x + 7} ${stemTop + 8} q 13 3 8 10`, class: "score-flag" }));
      activeTracks.forEach(({ y, className, shape }) => {
        if (shape === "note") {
          score.append(svgElement("ellipse", { cx: x, cy: y, rx: 5.5, ry: 4, class: `score-note ${className}`, transform: `rotate(-20 ${x} ${y})` }));
        } else if (shape === "diamond") {
          score.append(svgElement("polygon", { points: `${x},${y - 5} ${x + 5},${y} ${x},${y + 5} ${x - 5},${y}`, class: `score-note ${className}` }));
        } else {
          if (shape === "open-x") score.append(svgElement("circle", { cx: x, cy: y, r: 7, class: `score-note ${className}` }));
          score.append(svgElement("path", { d: `M${x - 4} ${y - 4}l8 8m0-8-8 8`, class: `score-note ${className}` }));
        }
      });
    }
    score.setAttribute("aria-label", `Drum score in 4/4 time with ${scoreTracks.reduce((count, { id }) => count + pattern[id].filter(Boolean).length, 0)} notes. Each note is a sixteenth note.`);
  }

  function setView(view) {
    const stepsView = view === "steps";
    document.querySelector("#steps-tab").setAttribute("aria-selected", String(stepsView));
    document.querySelector("#steps-tab").tabIndex = stepsView ? 0 : -1;
    document.querySelector("#score-tab").setAttribute("aria-selected", String(!stepsView));
    document.querySelector("#score-tab").tabIndex = stepsView ? -1 : 0;
    document.querySelector("#steps-panel").hidden = !stepsView;
    document.querySelector("#score-panel").hidden = stepsView;
    document.querySelector("#view-hint").textContent = stepsView ? "Click a step to change the beat" : "Read the rhythm from left to right";
  }

  function moveScorePlayhead(step, visible = true) {
    const playhead = document.querySelector("#score-playhead");
    if (!playhead) return;
    const x = scoreStartX + step * scoreStepWidth;
    playhead.setAttribute("x1", String(x));
    playhead.setAttribute("x2", String(x));
    playhead.setAttribute("visibility", visible ? "visible" : "hidden");
  }

  function buildGrid() {
    stepNumbers.replaceChildren();
    for (let index = 0; index < steps; index += 1) {
      const number = document.createElement("span");
      number.className = `step-number${index % 4 === 0 ? " beat" : ""}`;
      number.textContent = String(index + 1).padStart(2, "0");
      stepNumbers.append(number);
    }
    sequencer.replaceChildren();
    sequencerTracks.forEach((track) => {
      const row = document.createElement("div");
      row.className = "track";
      row.dataset.track = track.id;
      row.style.setProperty("--track-color", track.color);
      const info = document.createElement("div");
      info.className = "track-info";
      info.innerHTML = `<span class="track-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${track.icon}</svg></span><span class="track-name"><strong>${track.name}</strong><span class="track-meta">${track.type}</span></span>`;
      if (track.id === "sample") info.querySelector(".track-meta").textContent = sampleName || track.type;
      const rowSteps = document.createElement("div");
      rowSteps.className = "step-row";
      pattern[track.id].forEach((enabled, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `step${enabled ? " active" : ""}${index % 4 === 0 ? " beat-start" : ""}`;
        button.setAttribute("aria-label", `${track.name.toLowerCase()} step ${index + 1}`);
        button.setAttribute("aria-pressed", String(Boolean(enabled)));
        button.disabled = track.id === "sample" && !sampleBuffer;
        button.dataset.step = String(index);
        button.addEventListener("click", () => {
          pattern[track.id][index] = pattern[track.id][index] ? 0 : 1;
          button.classList.toggle("active", Boolean(pattern[track.id][index]));
          button.setAttribute("aria-pressed", String(Boolean(pattern[track.id][index])));
          savePattern();
          renderScore();
          if (pattern[track.id][index]) ensureAudio().then(() => trigger(track.id, audioContext.currentTime));
        });
        rowSteps.append(button);
      });
      row.append(info, rowSteps);
      sequencer.append(row);
    });
    renderScore();
  }

  function getAudioContext() {
    if (!audioContext) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        statusText.textContent = "AUDIO NOT SUPPORTED IN THIS BROWSER";
        throw new Error("Web Audio API is not supported in this browser.");
      }
      audioContext = new AudioContextClass();
      masterGain = audioContext.createGain();
      masterGain.gain.value = Number(volumeInput.value) / 100;
      masterGain.connect(audioContext.destination);
      sampleGain = audioContext.createGain();
      sampleGain.gain.value = Number(sampleVolumeInput.value) / 100;
      sampleGain.connect(masterGain);
    }
    return audioContext;
  }

  function ensureAudio() {
    return getAudioContext().resume();
  }

  function openSampleDatabase() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error("This browser does not support local sample storage."));
        return;
      }
      const request = window.indexedDB.open("pulse-drum-machine", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("samples");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not open sample storage."));
      request.onblocked = () => reject(new Error("Sample storage is blocked by another browser tab."));
    });
  }

  async function storeSampleFile(file, name, source) {
    const database = await openSampleDatabase();
    try {
      await new Promise((resolve, reject) => {
        const transaction = database.transaction("samples", "readwrite");
        transaction.objectStore("samples").put({ blob: file, name, source }, "custom");
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error || new Error("Could not save the uploaded sound."));
        transaction.onabort = () => reject(transaction.error || new Error("Saving the uploaded sound was cancelled."));
      });
    } finally {
      database.close();
    }
  }

  async function getStoredSample() {
    const database = await openSampleDatabase();
    try {
      return await new Promise((resolve, reject) => {
        const transaction = database.transaction("samples", "readonly");
        const request = transaction.objectStore("samples").get("custom");
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error || new Error("Could not read the saved sound."));
        transaction.onabort = () => reject(transaction.error || new Error("Reading the saved sound was cancelled."));
      });
    } finally {
      database.close();
    }
  }

  async function restoreSample() {
    try {
      const saved = await getStoredSample();
      if (!saved) return;
      const context = getAudioContext();
      sampleBuffer = await context.decodeAudioData(await saved.blob.arrayBuffer());
      sampleName = saved.name;
      sampleSource = saved.source || "upload";
      soundPicker.value = repositorySamples.has(sampleSource) ? sampleSource : "upload";
      samplePreviewButton.hidden = false;
      samplePreviewButton.disabled = false;
      buildGrid();
    } catch (error) {
      console.error("Could not restore the saved sound.", error);
      statusText.textContent = "COULD NOT RESTORE SOUND · PLEASE UPLOAD IT AGAIN";
    }
  }

  async function loadSample(file, name = file.name, source = "upload") {
    if (file.size > maxSampleBytes) {
      statusText.textContent = "SOUND FILE TOO LARGE · MAXIMUM SIZE IS 25 MB";
      return;
    }
    try {
      const context = getAudioContext();
      const decoded = await context.decodeAudioData(await file.arrayBuffer());
      sampleBuffer = decoded;
      sampleName = name;
      sampleSource = source;
      soundPicker.value = source;
      samplePreviewButton.hidden = false;
      samplePreviewButton.disabled = false;
      buildGrid();
    } catch (error) {
      console.error("Could not decode the uploaded sound.", error);
      statusText.textContent = "COULD NOT LOAD SOUND · TRY WAV, MP3 OR OGG";
      return;
    }
    try {
      await storeSampleFile(file, name, source);
      statusText.textContent = `SOUND READY · ${name}`;
    } catch (error) {
      console.error("Could not save the selected sound for next time.", error);
      statusText.textContent = "SOUND READY · COULD NOT SAVE FOR NEXT TIME";
    }
  }

  async function selectRepositorySample(source) {
    const name = repositorySamples.get(source);
    if (!name) return;
    try {
      statusText.textContent = `LOADING · ${name}`;
      const response = await fetch(source);
      if (!response.ok) throw new Error(`Could not load ${name}: ${response.status}`);
      const blob = await response.blob();
      await loadSample(blob, name, source);
    } catch (error) {
      console.error("Could not load the repository sound.", error);
      statusText.textContent = `COULD NOT LOAD · ${name}`;
      soundPicker.value = sampleSource;
    }
  }

  function getNoiseBuffer() {
    if (!noiseBuffer) {
      const buffer = audioContext.createBuffer(1, audioContext.sampleRate, audioContext.sampleRate);
      const data = buffer.getChannelData(0);
      for (let index = 0; index < data.length; index += 1) data[index] = Math.random() * 2 - 1;
      noiseBuffer = buffer;
    }
    return noiseBuffer;
  }

  function triggerKick(time) {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(145, time);
    oscillator.frequency.exponentialRampToValueAtTime(42, time + 0.14);
    gain.gain.setValueAtTime(0.9, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.34);
    oscillator.connect(gain).connect(masterGain);
    oscillator.start(time);
    oscillator.stop(time + 0.35);
  }

  function triggerSnare(time) {
    const noise = audioContext.createBufferSource();
    const filter = audioContext.createBiquadFilter();
    const noiseGain = audioContext.createGain();
    noise.buffer = getNoiseBuffer();
    filter.type = "highpass";
    filter.frequency.value = 1200;
    noiseGain.gain.setValueAtTime(0.48, time);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
    noise.connect(filter).connect(noiseGain).connect(masterGain);
    noise.start(time);
    noise.stop(time + 0.2);
    const tone = audioContext.createOscillator();
    const toneGain = audioContext.createGain();
    tone.frequency.setValueAtTime(180, time);
    toneGain.gain.setValueAtTime(0.35, time);
    toneGain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
    tone.connect(toneGain).connect(masterGain);
    tone.start(time);
    tone.stop(time + 0.11);
  }

  function triggerHat(time, open = false) {
    const noise = audioContext.createBufferSource();
    const filter = audioContext.createBiquadFilter();
    const gain = audioContext.createGain();
    noise.buffer = getNoiseBuffer();
    filter.type = "highpass";
    filter.frequency.value = open ? 6000 : 7500;
    gain.gain.setValueAtTime(open ? 0.22 : 0.16, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + (open ? 0.28 : 0.055));
    noise.connect(filter).connect(gain).connect(masterGain);
    noise.start(time);
    noise.stop(time + (open ? 0.3 : 0.06));
  }

  function trigger(trackId, time) {
    if (trackId === "kick") triggerKick(time);
    if (trackId === "snare") triggerSnare(time);
    if (trackId === "hat") triggerHat(time);
    if (trackId === "openhat") triggerHat(time, true);
    if (trackId === "sample" && sampleBuffer) {
      const source = audioContext.createBufferSource();
      source.buffer = sampleBuffer;
      source.connect(sampleGain);
      source.start(time);
    }
  }

  async function previewSample() {
    try {
      await ensureAudio();
      if (!sampleBuffer) return;
      trigger("sample", audioContext.currentTime + 0.02);
      statusText.textContent = `PREVIEWING · ${sampleName}`;
    } catch (error) {
      console.error("Could not preview the uploaded sound.", error);
      statusText.textContent = "COULD NOT PLAY SOUND · CHECK BROWSER AUDIO";
    }
  }

  function showStep(step, time) {
    const generation = playbackGeneration;
    const delay = Math.max(0, (time - audioContext.currentTime) * 1000);
    window.setTimeout(() => {
      if (!isPlaying || generation !== playbackGeneration) return;
      document.querySelectorAll(".step.playing").forEach((button) => button.classList.remove("playing"));
      document.querySelectorAll(".track.is-current").forEach((row) => row.classList.remove("is-current"));
      document.querySelectorAll(`.step[data-step="${step}"]`).forEach((button) => {
        button.classList.add("playing");
        button.closest(".track").classList.add("is-current");
      });
      moveScorePlayhead(step);
    }, delay);
  }

  function scheduleStep(step, time) {
    if (step === 0 && autoRandomize && loopsCompleted >= 4) {
      randomizePattern();
      loopsCompleted = 0;
      statusText.textContent = "NEW PATTERN · AUTO ON · 0/4 LOOPS";
    }
    sequencerTracks.forEach(({ id }) => {
      if (pattern[id][step]) trigger(id, time);
    });
    if (step === steps - 1) {
      loopsCompleted += 1;
      if (autoRandomize) statusText.textContent = `AUTO ON · ${loopsCompleted}/4 LOOPS`;
    }
    showStep(step, time);
  }

  function randomizePattern() {
    pattern.kick = Array.from({ length: steps }, (_, index) => index % 4 === 0 && Math.random() > 0.18 ? 1 : Math.random() > 0.88 ? 1 : 0);
    pattern.snare = Array.from({ length: steps }, (_, index) => index % 8 === 4 && Math.random() > 0.15 ? 1 : Math.random() > 0.94 ? 1 : 0);
    pattern.hat = Array.from({ length: steps }, () => Math.random() > 0.42 ? 1 : 0);
    pattern.openhat = Array.from({ length: steps }, (_, index) => index % 4 === 3 && Math.random() > 0.6 ? 1 : 0);
    savePattern();
    buildGrid();
  }

  function nextStep() {
    nextStepTime += (60 / Number(tempoInput.value)) / 4;
    currentStep = (currentStep + 1) % steps;
  }

  function scheduler() {
    while (nextStepTime < audioContext.currentTime + lookahead) {
      scheduleStep(currentStep, nextStepTime);
      nextStep();
    }
  }

  async function start() {
    try {
      await ensureAudio();
      if (isPlaying) return;
      isPlaying = true;
      currentStep = 0;
      loopsCompleted = 0;
      nextStepTime = audioContext.currentTime + 0.05;
      scheduler();
      schedulerTimer = window.setInterval(scheduler, scheduleInterval);
      playButton.setAttribute("aria-pressed", "true");
      playButton.setAttribute("aria-label", "Pause beat");
      playLabel.textContent = "PAUSE";
      statusText.textContent = autoRandomize ? "AUTO ON · 0/4 LOOPS" : "NOW PLAYING · LOOP 01";
      statusPulse.classList.add("playing");
    } catch (error) {
      console.error("Could not start the drum machine.", error);
    }
  }

  function stop() {
    playbackGeneration += 1;
    if (schedulerTimer) window.clearInterval(schedulerTimer);
    schedulerTimer = undefined;
    isPlaying = false;
    currentStep = 0;
    loopsCompleted = 0;
    playButton.setAttribute("aria-pressed", "false");
    playButton.setAttribute("aria-label", "Play beat");
    playLabel.textContent = "PLAY";
    statusText.textContent = "READY WHEN YOU ARE";
    statusPulse.classList.remove("playing");
    document.querySelectorAll(".step.playing").forEach((button) => button.classList.remove("playing"));
    document.querySelectorAll(".track.is-current").forEach((row) => row.classList.remove("is-current"));
    moveScorePlayhead(0, false);
  }

  ["steps-tab", "score-tab"].forEach((id) => {
    const tab = document.querySelector(`#${id}`);
    tab.addEventListener("click", () => setView(id === "steps-tab" ? "steps" : "score"));
    tab.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? "steps" : event.key === "End" ? "score" : id === "steps-tab" ? "score" : "steps";
      setView(next);
      document.querySelector(`#${next}-tab`).focus();
    });
  });
  playButton.addEventListener("click", () => isPlaying ? stop() : start());
  document.querySelector("#stop-button").addEventListener("click", stop);
  tempoInput.addEventListener("input", () => { tempoValue.value = tempoInput.value; tempoValue.textContent = tempoInput.value; });
  volumeInput.addEventListener("input", () => {
    if (masterGain && audioContext) masterGain.gain.setTargetAtTime(Number(volumeInput.value) / 100, audioContext.currentTime, 0.015);
  });
  sampleVolumeInput.addEventListener("input", () => {
    sampleVolumeValue.value = sampleVolumeInput.value;
    sampleVolumeValue.textContent = sampleVolumeInput.value;
    if (sampleGain && audioContext) sampleGain.gain.setTargetAtTime(Number(sampleVolumeInput.value) / 100, audioContext.currentTime, 0.015);
    try {
      localStorage.setItem(sampleVolumeStorageKey, sampleVolumeInput.value);
    } catch (error) {
      console.warn("Could not save the custom sound volume.", error);
    }
  });
  sampleUploadInput.addEventListener("change", async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      await loadSample(file);
    } finally {
      input.value = "";
    }
  });
  soundPicker.addEventListener("change", () => {
    if (soundPicker.value === "upload") {
      sampleUploadInput.click();
      return;
    }
    if (repositorySamples.has(soundPicker.value)) selectRepositorySample(soundPicker.value);
  });
  sampleUploadInput.addEventListener("cancel", () => {
    soundPicker.value = sampleSource;
  });
  samplePreviewButton.addEventListener("click", previewSample);
  document.querySelector("#clear-button").addEventListener("click", () => {
    sequencerTracks.forEach(({ id }) => { pattern[id] = Array(steps).fill(0); });
    savePattern();
    buildGrid();
  });
  document.querySelector("#random-button").addEventListener("click", () => {
    randomizePattern();
  });
  autoRandomButton.addEventListener("click", () => {
    autoRandomize = !autoRandomize;
    loopsCompleted = 0;
    autoRandomButton.setAttribute("aria-pressed", String(autoRandomize));
    autoRandomButton.textContent = autoRandomize ? "AUTO · ON" : "AUTO · 4 LOOPS";
    statusText.textContent = autoRandomize ? "AUTO ON · NEW PATTERN EVERY 4 LOOPS" : "AUTO RANDOM OFF";
  });
  document.addEventListener("keydown", (event) => {
    if (event.code !== "Space" || event.repeat || event.target.matches("input, button, a")) return;
    event.preventDefault();
    isPlaying ? stop() : start();
  });

  loadSampleVolume();
  buildGrid();
  restoreSample();
})();
