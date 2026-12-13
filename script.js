(() => {
  const steps = 16;
  const tracks = [
    { id: "kick", name: "KICK", type: "LOW END", color: "#c9f45b", icon: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 4v5m0 6v5M4 12h5m6 0h5"' },
    { id: "snare", name: "SNARE", type: "BACKBEAT", color: "#ff8065", icon: '<path d="M5 8h14l-1 8H6L5 8Z"/><path d="m7 18-1 2m5-2-.5 2m5-2 .5 2m3-2 1 2M8 5l1 2m3-3v3m3-2-1 2"' },
    { id: "hat", name: "CLOSED HAT", type: "HIGH END", color: "#70c8ff", icon: '<path d="M5 9h14l-2 3H7L5 9Zm0 6h14l-2-3H7l-2 3Z"/><path d="M12 4v2m-5-3 1 2m9-2-1 2"' },
    { id: "openhat", name: "OPEN HAT", type: "AIR", color: "#c79aff", icon: '<path d="M5 8h14l-1 3H6L5 8Zm0 5h14l-2 4H7l-2-4Z"/><path d="M12 3v2M5 4l2 2m12-2-2 2"' }
  ];
  const defaults = {
    kick:    [0, 0, 4, 0, 0, 0, 4, 0, 0, 0, 4, 0, 0, 0, 4, 0],
    snare:   [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hat:     [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    openhat: [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1]
  };
  const storageKey = "pulse-drum-pattern-v1";
  let pattern = loadPattern();
  let audioContext;
  let masterGain;
  let noiseBuffer;
  let isPlaying = false;
  let currentStep = 0;
  let nextStepTime = 0;
  let schedulerTimer;
  const lookahead = 0.1;
  const scheduleInterval = 25;

  const sequencer = document.querySelector("#sequencer");
  const stepNumbers = document.querySelector("#step-numbers");
  const playButton = document.querySelector("#play-button");
  const playLabel = document.querySelector("#play-label");
  const tempoInput = document.querySelector("#tempo");
  const tempoValue = document.querySelector("#tempo-value");
  const volumeInput = document.querySelector("#volume");
  const statusText = document.querySelector("#status-text");
  const statusPulse = document.querySelector("#status-pulse");

  function loadPattern() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved && tracks.every(({ id }) => Array.isArray(saved[id]) && saved[id].length === steps && saved[id].every((value) => Number.isInteger(value) && value >= 0 && value <= 1))) return saved;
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

  function buildGrid() {
    stepNumbers.replaceChildren();
    for (let index = 0; index < steps; index += 1) {
      const number = document.createElement("span");
      number.className = `step-number${index % 4 === 0 ? " beat" : ""}`;
      number.textContent = String(index + 1).padStart(2, "0");
      stepNumbers.append(number);
    }
    sequencer.replaceChildren();
    tracks.forEach((track) => {
      const row = document.createElement("div");
      row.className = "track";
      row.dataset.track = track.id;
      row.style.setProperty("--track-color", track.color);
      const info = document.createElement("div");
      info.className = "track-info";
      info.innerHTML = `<span class="track-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${track.icon}</svg></span><span class="track-name"><strong>${track.name}</strong><span class="track-meta">${track.type}</span></span>`;
      const rowSteps = document.createElement("div");
      rowSteps.className = "step-row";
      pattern[track.id].forEach((enabled, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `step${enabled ? " active" : ""}${index % 4 === 0 ? " beat-start" : ""}`;
        button.setAttribute("aria-label", `${track.name.toLowerCase()} step ${index + 1}`);
        button.setAttribute("aria-pressed", String(Boolean(enabled)));
        button.dataset.step = String(index);
        button.addEventListener("click", () => {
          pattern[track.id][index] = pattern[track.id][index] ? 0 : 1;
          button.classList.toggle("active", Boolean(pattern[track.id][index]));
          button.setAttribute("aria-pressed", String(Boolean(pattern[track.id][index])));
          savePattern();
          if (pattern[track.id][index]) ensureAudio().then(() => trigger(track.id, audioContext.currentTime));
        });
        rowSteps.append(button);
      });
      row.append(info, rowSteps);
      sequencer.append(row);
    });
  }

  function ensureAudio() {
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
    }
    return audioContext.resume();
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
  }

  function showStep(step, time) {
    document.querySelectorAll(".step.playing").forEach((button) => button.classList.remove("playing"));
    document.querySelectorAll(".track.is-current").forEach((row) => row.classList.remove("is-current"));
    document.querySelectorAll(`.step[data-step="${step}"]`).forEach((button) => {
      button.classList.add("playing");
      button.closest(".track").classList.add("is-current");
    });
    const delay = Math.max(0, (time - audioContext.currentTime) * 1000);
    window.setTimeout(() => {
      document.querySelectorAll(".step.playing").forEach((button) => button.classList.remove("playing"));
      document.querySelectorAll(".track.is-current").forEach((row) => row.classList.remove("is-current"));
      document.querySelectorAll(`.step[data-step="${step}"]`).forEach((button) => {
        button.classList.add("playing");
        button.closest(".track").classList.add("is-current");
      });
    }, delay);
  }

  function scheduleStep(step, time) {
    tracks.forEach(({ id }) => {
      if (pattern[id][step]) trigger(id, time);
    });
    showStep(step, time);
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
      nextStepTime = audioContext.currentTime + 0.05;
      scheduler();
      schedulerTimer = window.setInterval(scheduler, scheduleInterval);
      playButton.setAttribute("aria-pressed", "true");
      playButton.setAttribute("aria-label", "Pause beat");
      playLabel.textContent = "PAUSE";
      statusText.textContent = "NOW PLAYING · LOOP 01";
      statusPulse.classList.add("playing");
    } catch (error) {
      console.error("Could not start the drum machine.", error);
    }
  }

  function stop() {
    if (schedulerTimer) window.clearInterval(schedulerTimer);
    schedulerTimer = undefined;
    isPlaying = false;
    currentStep = 0;
    playButton.setAttribute("aria-pressed", "false");
    playButton.setAttribute("aria-label", "Play beat");
    playLabel.textContent = "PLAY";
    statusText.textContent = "READY WHEN YOU ARE";
    statusPulse.classList.remove("playing");
    document.querySelectorAll(".step.playing").forEach((button) => button.classList.remove("playing"));
    document.querySelectorAll(".track.is-current").forEach((row) => row.classList.remove("is-current"));
  }

  playButton.addEventListener("click", () => isPlaying ? stop() : start());
  document.querySelector("#stop-button").addEventListener("click", stop);
  tempoInput.addEventListener("input", () => { tempoValue.value = tempoInput.value; tempoValue.textContent = tempoInput.value; });
  volumeInput.addEventListener("input", () => {
    if (masterGain && audioContext) masterGain.gain.setTargetAtTime(Number(volumeInput.value) / 100, audioContext.currentTime, 0.015);
  });
  document.querySelector("#clear-button").addEventListener("click", () => {
    tracks.forEach(({ id }) => { pattern[id] = Array(steps).fill(0); });
    savePattern();
    buildGrid();
  });
  document.querySelector("#random-button").addEventListener("click", () => {
    pattern.kick = Array.from({ length: steps }, (_, index) => index % 4 === 0 && Math.random() > 0.18 ? 1 : Math.random() > 0.88 ? 1 : 0);
    pattern.snare = Array.from({ length: steps }, (_, index) => index % 8 === 4 && Math.random() > 0.15 ? 1 : Math.random() > 0.94 ? 1 : 0);
    pattern.hat = Array.from({ length: steps }, () => Math.random() > 0.42 ? 1 : 0);
    pattern.openhat = Array.from({ length: steps }, (_, index) => index % 4 === 3 && Math.random() > 0.6 ? 1 : 0);
    savePattern();
    buildGrid();
  });
  document.addEventListener("keydown", (event) => {
    if (event.code !== "Space" || event.repeat || event.target.matches("input, button, a")) return;
    event.preventDefault();
    isPlaying ? stop() : start();
  });

  buildGrid();
})();
