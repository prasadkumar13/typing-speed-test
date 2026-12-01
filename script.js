import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

// ============================================================================
// 1. AXON-STYLE GPU PARTICLE CLOUD + FLUID SPLAT SIMULATION
// ============================================================================
function initAxonBackground() {
  const canvas = document.getElementById("axon-canvas");
  if (!canvas) return null;

  const isMobile = window.innerWidth < 760 || window.matchMedia("(pointer: coarse)").matches;
  const PARTICLE_COUNT = isMobile ? 16384 : 131072;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
    alpha: false,
  });
  renderer.setClearColor(0x000000, 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    55,
    window.innerWidth / window.innerHeight,
    0.1,
    100
  );
  camera.position.set(0, 0, 5.4);

  // Offscreen ping-pong fluid field (R: velX, G: velY, B: white energy, A: lavender energy)
  const SIM_RES = 128;
  const rtOptions = {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
    depthBuffer: false,
    stencilBuffer: false,
  };
  let fluidA = new THREE.WebGLRenderTarget(SIM_RES, SIM_RES, rtOptions);
  let fluidB = new THREE.WebGLRenderTarget(SIM_RES, SIM_RES, rtOptions);

  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);

  const splatMat = new THREE.ShaderMaterial({
    uniforms: {
      uTarget: { value: null },
      uPoint: { value: new THREE.Vector2(0.5, 0.5) },
      uForce: { value: new THREE.Vector2(0, 0) },
      uRadius: { value: 0.045 },
      uColorMix: { value: 0.0 }, // 0 = white, 1 = lavender
      uEnergy: { value: 0.5 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform sampler2D uTarget;
      uniform vec2 uPoint;
      uniform vec2 uForce;
      uniform float uRadius;
      uniform float uColorMix;
      uniform float uEnergy;

      void main() {
        vec4 base = texture2D(uTarget, vUv);
        vec2 diff = vUv - uPoint;
        float dist2 = dot(diff, diff);
        float splat = exp(-dist2 / max(uRadius * uRadius, 0.0001));

        vec2 vel = base.xy + uForce * splat;
        float whiteE = min(1.5, base.z + splat * uEnergy * (1.0 - uColorMix));
        float lavE   = min(1.5, base.w + splat * uEnergy * uColorMix);

        gl_FragColor = vec4(clamp(vel, -4.0, 4.0), whiteE, lavE);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  const advectMat = new THREE.ShaderMaterial({
    uniforms: {
      uSource: { value: null },
      uTexel: { value: new THREE.Vector2(1 / SIM_RES, 1 / SIM_RES) },
      uDt: { value: 0.016 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform sampler2D uSource;
      uniform vec2 uTexel;
      uniform float uDt;

      void main() {
        vec4 cur = texture2D(uSource, vUv);
        vec2 backUv = clamp(vUv - cur.xy * uDt * 0.22, 0.0, 1.0);
        vec4 adv = texture2D(uSource, backUv);

        // Mild neighbor diffusion for silky fluid trails
        vec4 n = texture2D(uSource, clamp(backUv + vec2(0.0, uTexel.y), 0.0, 1.0));
        vec4 s = texture2D(uSource, clamp(backUv - vec2(0.0, uTexel.y), 0.0, 1.0));
        vec4 e = texture2D(uSource, clamp(backUv + vec2(uTexel.x, 0.0), 0.0, 1.0));
        vec4 w = texture2D(uSource, clamp(backUv - vec2(uTexel.x, 0.0), 0.0, 1.0));
        vec4 diffused = mix(adv, (n + s + e + w) * 0.25, 0.14);

        diffused.xy *= 0.965;
        diffused.zw *= 0.955;
        gl_FragColor = diffused;
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  const simScene = new THREE.Scene();
  const simQuad = new THREE.Mesh(quadGeo, advectMat);
  simScene.add(simQuad);

  function applySplat(uvX, uvY, fx, fy, radius, colorMix, energy) {
    splatMat.uniforms.uTarget.value = fluidA.texture;
    splatMat.uniforms.uPoint.value.set(uvX, uvY);
    splatMat.uniforms.uForce.value.set(fx, fy);
    splatMat.uniforms.uRadius.value = radius;
    splatMat.uniforms.uColorMix.value = colorMix;
    splatMat.uniforms.uEnergy.value = energy;

    simQuad.material = splatMat;
    renderer.setRenderTarget(fluidB);
    renderer.render(simScene, orthoCam);
    renderer.setRenderTarget(null);

    const tmp = fluidA;
    fluidA = fluidB;
    fluidB = tmp;
  }

  // Build hollow-center orbital particle cloud
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const seeds = new Float32Array(PARTICLE_COUNT * 3);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    const angle = Math.random() * Math.PI * 2;
    // Hollow center: inner radius ~1.45, outer ~3.9
    const radius = 1.45 + Math.pow(Math.random(), 0.72) * 2.45;
    const heightSpread = (Math.random() - 0.5) * 1.45 * (0.4 + 0.6 * (radius / 3.9));

    positions[i3] = Math.cos(angle) * radius * 1.18;
    positions[i3 + 1] = Math.sin(angle) * radius * 0.78 + heightSpread * 0.35;
    positions[i3 + 2] = heightSpread + (Math.random() - 0.5) * 0.9;

    seeds[i3] = Math.random();
    seeds[i3 + 1] = Math.random();
    seeds[i3 + 2] = Math.random() > 0.62 ? 1.0 : 0.0; // ~38% lavender, 62% crisp white
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  particleGeo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 3));

  const particleMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFluid: { value: fluidA.texture },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform sampler2D uFluid;
      uniform float uPixelRatio;

      varying float vAlpha;
      varying float vLavender;
      varying float vEnergy;

      void main() {
        vec3 pos = position;

        // Gentle orbital drift around the hollow center
        float angle = uTime * (0.04 + aSeed.x * 0.035);
        float c = cos(angle);
        float s = sin(angle);
        pos.xy = mat2(c, -s, s, c) * pos.xy;
        pos.z += sin(uTime * 0.7 + aSeed.y * 6.2831) * 0.14;

        // Project to screen UV to sample the fluid simulation
        vec4 clip = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        vec2 screenUv = clamp((clip.xy / max(clip.w, 0.001)) * 0.5 + 0.5, 0.0, 1.0);
        vec4 fluid = texture2D(uFluid, screenUv);

        // Stir particles with fluid velocity + curl offset
        pos.xy += fluid.xy * (0.38 + aSeed.x * 0.35);
        pos.z += (fluid.z + fluid.w) * 0.25 * (aSeed.y - 0.5);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float centerDist = length(pos.xy * vec2(0.85, 1.25));
        float hollowFade = smoothstep(0.95, 1.75, centerDist);

        float energy = clamp(fluid.z + fluid.w, 0.0, 1.5);
        vAlpha = hollowFade * (0.28 + aSeed.y * 0.36 + energy * 0.35);
        vLavender = clamp(aSeed.z + fluid.w * 0.85 - fluid.z * 0.25, 0.0, 1.0);
        vEnergy = energy;

        float baseSize = (isinf(mvPosition.z) ? 1.0 : (5.5 / max(-mvPosition.z, 0.8))) * uPixelRatio;
        gl_PointSize = clamp(baseSize * (0.65 + aSeed.x * 0.65 + energy * 0.45), 1.0, 6.5);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying float vAlpha;
      varying float vLavender;
      varying float vEnergy;

      void main() {
        vec2 d = gl_PointCoord - vec2(0.5);
        float r = length(d);
        if (r > 0.5) discard;

        float glow = smoothstep(0.5, 0.05, r);
        vec3 whiteCol = vec3(0.95, 0.96, 1.0);
        vec3 lavCol = vec3(0.667, 0.533, 1.0); // #aa88ff
        vec3 col = mix(whiteCol, lavCol, vLavender);
        col += vec3(0.15, 0.1, 0.25) * vEnergy;

        gl_FragColor = vec4(col, glow * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(particleGeo, particleMat);
  scene.add(points);

  // Track cursor on window (never on canvas)
  let lastPointer = null;
  function handlePointerMove(clientX, clientY) {
    const uvX = clientX / window.innerWidth;
    const uvY = 1.0 - clientY / window.innerHeight;
    if (lastPointer) {
      const dx = (uvX - lastPointer.x) * 28.0;
      const dy = (uvY - lastPointer.y) * 28.0;
      if (Math.abs(dx) + Math.abs(dy) > 0.001) {
        applySplat(uvX, uvY, dx, dy, 0.05, 0.45, 0.55);
      }
    }
    lastPointer = { x: uvX, y: uvY };
  }

  window.addEventListener(
    "mousemove",
    (e) => handlePointerMove(e.clientX, e.clientY),
    { passive: true }
  );
  window.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches[0]) {
        handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    },
    { passive: true }
  );

  window.addEventListener("resize", () => {
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    particleMat.uniforms.uPixelRatio.value = pr;
  });

  let rafId = null;
  let lastTime = performance.now();
  let simTime = 0;

  function animate(now) {
    if (document.hidden) {
      rafId = null;
      return;
    }
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    simTime += dt;

    advectMat.uniforms.uSource.value = fluidA.texture;
    advectMat.uniforms.uDt.value = dt;
    simQuad.material = advectMat;
    renderer.setRenderTarget(fluidB);
    renderer.render(simScene, orthoCam);
    renderer.setRenderTarget(null);

    const tmp = fluidA;
    fluidA = fluidB;
    fluidB = tmp;

    particleMat.uniforms.uTime.value = simTime;
    particleMat.uniforms.uFluid.value = fluidA.texture;
    renderer.render(scene, camera);

    rafId = requestAnimationFrame(animate);
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && rafId === null) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(animate);
    }
  });

  rafId = requestAnimationFrame(animate);

  return {
    particleCount: PARTICLE_COUNT,
    splatAtPanel(isCorrect, speedFactor = 1) {
      const panel = document.getElementById("typing-panel");
      let uvX = 0.5;
      let uvY = 0.5;
      if (panel) {
        const rect = panel.getBoundingClientRect();
        uvX = (rect.left + rect.width * 0.5) / window.innerWidth;
        uvY = 1.0 - (rect.top + rect.height * 0.5) / window.innerHeight;
      }
      const angle = Math.random() * Math.PI * 2;
      const mag = (0.9 + speedFactor * 1.6);
      applySplat(
        uvX,
        uvY,
        Math.cos(angle) * mag,
        Math.sin(angle) * mag,
        0.075,
        isCorrect ? 0.08 : 0.95,
        isCorrect ? 0.65 : 0.95
      );
    },
    celebrateBurst() {
      const panel = document.getElementById("typing-panel");
      let uvX = 0.5;
      let uvY = 0.5;
      if (panel) {
        const rect = panel.getBoundingClientRect();
        uvX = (rect.left + rect.width * 0.5) / window.innerWidth;
        uvY = 1.0 - (rect.top + rect.height * 0.5) / window.innerHeight;
      }
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        applySplat(
          uvX + Math.cos(angle) * 0.04,
          uvY + Math.sin(angle) * 0.04,
          Math.cos(angle) * 3.2,
          Math.sin(angle) * 3.2,
          0.11,
          i % 2 === 0 ? 0.9 : 0.1,
          1.3
        );
      }
    },
  };
}

// ============================================================================
// 2. TYPING SPEED TEST LOGIC
// ============================================================================
const SENTENCES = [
  "The quick brown fox jumps over the lazy dog near the quiet river.",
  "Clean code always looks like it was written by someone who cares.",
  "Practice every day and your fingers will find the keys naturally.",
  "Small consistent improvements lead to remarkable results over time.",
  "Debugging is twice as hard as writing the code in the first place.",
  "A good developer tests edge cases before shipping anything to users.",
  "Focus on accuracy first and speed will follow with steady rhythm.",
  "Simplicity is the soul of efficiency in both design and software."
];

const sentenceBox = document.getElementById("sentence-box");
const typingInput = document.getElementById("typing-input");
const resultsBox = document.getElementById("results");
const wpmValue = document.getElementById("wpm-value");
const accuracyValue = document.getElementById("accuracy-value");
const timeValue = document.getElementById("time-value");
const restartBtn = document.getElementById("restart-btn");

const axonSim = initAxonBackground();

let currentSentence = "";
let startTime = null;
let lastKeyTime = null;
let prevTypedLength = 0;
let isFinished = false;

function pickRandomSentence() {
  let next = SENTENCES[Math.floor(Math.random() * SENTENCES.length)];
  if (SENTENCES.length > 1 && next === currentSentence) {
    next = SENTENCES[(SENTENCES.indexOf(next) + 1) % SENTENCES.length];
  }
  return next;
}

function renderSentence(sentence) {
  sentenceBox.innerHTML = "";
  for (const char of sentence) {
    const span = document.createElement("span");
    span.textContent = char;
    sentenceBox.appendChild(span);
  }
}

function resetTest() {
  currentSentence = pickRandomSentence();
  startTime = null;
  lastKeyTime = null;
  prevTypedLength = 0;
  isFinished = false;
  renderSentence(currentSentence);
  typingInput.value = "";
  typingInput.disabled = false;
  resultsBox.classList.add("hidden");
  wpmValue.textContent = "0";
  accuracyValue.textContent = "0%";
  timeValue.textContent = "0.0s";
  typingInput.focus();
}

typingInput.addEventListener("input", () => {
  if (isFinished) return;

  const now = performance.now();
  const typed = typingInput.value;

  if (startTime === null && typed.length > 0) {
    startTime = now;
  }

  const spans = sentenceBox.querySelectorAll("span");
  let correctCount = 0;

  spans.forEach((span, index) => {
    const typedChar = typed[index];
    if (typedChar === undefined) {
      span.classList.remove("correct", "wrong");
    } else if (typedChar === currentSentence[index]) {
      span.classList.add("correct");
      span.classList.remove("wrong");
      correctCount++;
    } else {
      span.classList.add("wrong");
      span.classList.remove("correct");
    }
  });

  // Fire keyboard-driven fluid splat when a new character is typed
  if (typed.length > prevTypedLength && axonSim) {
    const idx = typed.length - 1;
    const isCorrect = typed[idx] === currentSentence[idx];
    const dtMs = lastKeyTime ? Math.max(now - lastKeyTime, 30) : 200;
    const speedFactor = Math.min(2.2, 220 / dtMs);
    axonSim.splatAtPanel(isCorrect, speedFactor);
  }
  prevTypedLength = typed.length;
  lastKeyTime = now;

  if (typed.length >= currentSentence.length) {
    isFinished = true;
    typingInput.disabled = true;

    const elapsedSeconds = Math.max((now - startTime) / 1000, 0.01);
    const wordCount = currentSentence.trim().split(/\s+/).length;
    const wpm = Math.round((wordCount / elapsedSeconds) * 60);
    const accuracy = Math.round((correctCount / currentSentence.length) * 100);

    wpmValue.textContent = String(wpm);
    accuracyValue.textContent = `${accuracy}%`;
    timeValue.textContent = `${elapsedSeconds.toFixed(1)}s`;
    resultsBox.classList.remove("hidden");

    if (axonSim) {
      axonSim.celebrateBurst();
    }
  }
});

restartBtn.addEventListener("click", resetTest);

resetTest();
