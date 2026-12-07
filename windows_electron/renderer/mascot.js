"use strict";
/*
 * ماسکات واحد جیبی — Three.js (نسخهٔ ویندوز)
 * یک کاراکتر، دو موتور: این نسخه باید با نسخهٔ اندروید عین هم دیده شود.
 * طراحی مشترک: بدنهٔ کروی براق با گرادیان شفقی (فیروزه‌ای→بنفش)، clearcoat،
 * دو چشم تیرهٔ براق با هایلایت سفید، لبخند ساده، حلقهٔ مداری با ۵ ذرهٔ
 * نورانی، هالهٔ نور پشت بدن و سایهٔ نرم زیر بدن. ۷ حالت از وضعیت واقعی.
 */

const MASCOT_REACTIONS = [
  "سلام! بیدارم و آماده‌ام!",
  "اوه! چه لمسی!",
  "بله؟ می‌شنوتم!",
  "دوباره بگو!",
  "خوشحالم اینجایی!",
  "اوکیه، حسابی‌ام!",
];

/* حالت‌ها: idle / listening / thinking / speaking / success / error / sleep */
function createMascot(canvas, options) {
  const opts = options || {};
  let THREE = opts.THREE;
  if (!THREE && typeof window !== "undefined" && window.THREE) THREE = window.THREE;

  const state = {
    mode: "idle",            // حالت فعلی
    modeUntil: 0,            // برای حالت‌های لحظه‌ای (success/error)
    prevMode: "idle",
    blinkAt: 0,
    pointer: { x: 0, y: 0 }, // نگاه
    clickBounce: 0,
    amplitude: 0,            // سطح صدای شنیده‌شده (listening)
    reduced: !!opts.reduced, // نسخهٔ کم‌مصرف
    visible: true,
  };

  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      alpha: true,
      antialias: true,
    });
  } catch (e) {
    // بدون WebGL: هیچ — لایهٔ UI مستقل کار می‌کند
    return { setState: function () {}, tick: function () {}, dispose: function () {} };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  camera.position.set(0, 0, 7.2);

  /* --- بدنه: کرهٔ براق با گرادیان شفقی --- */
  const bodyGroup = new THREE.Group();
  scene.add(bodyGroup);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#4F46E5"),
    roughness: 0.18,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.16,
    emissive: new THREE.Color("#1B1240"),
    emissiveIntensity: 0.55,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.55, 48, 48), bodyMat);
  bodyGroup.add(body);

  /* گرادیان شفقی با نورهای رنگی (فیروزه‌ای از چپ، بنفش از راست) */
  const keyLight = new THREE.PointLight(new THREE.Color("#22D3EE"), 22, 30);
  keyLight.position.set(-3.4, 2.6, 3.2);
  scene.add(keyLight);
  const rimLight = new THREE.PointLight(new THREE.Color("#C084FC"), 20, 30);
  rimLight.position.set(3.4, -1.6, 2.6);
  scene.add(rimLight);
  scene.add(new THREE.AmbientLight(new THREE.Color("#8899CC"), 0.5));

  /* هایلایت specular (برق شیشه‌ای بالا-چپ) */
  const highlight = new THREE.Mesh(
    new THREE.SphereGeometry(0.34, 24, 24),
    new THREE.MeshBasicMaterial({ color: "#EAF6FF", transparent: true, opacity: 0.85 })
  );
  highlight.position.set(-0.52, 0.82, 1.28);
  highlight.scale.set(1, 0.62, 0.55);
  bodyGroup.add(highlight);

  /* --- چشم‌ها: تیرهٔ براق + هایلایت سفید --- */
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#0B1024"), roughness: 0.08, clearcoat: 1,
  });
  const eyeGeo = new THREE.SphereGeometry(0.20, 24, 24);
  const eyes = [];
  function makeEye(x) {
    const g = new THREE.Group();
    const e = new THREE.Mesh(eyeGeo, eyeMat);
    e.scale.set(1, 1.12, 0.72);
    g.add(e);
    const spark = new THREE.Mesh(
      new THREE.SphereGeometry(0.062, 12, 12),
      new THREE.MeshBasicMaterial({ color: "#FFFFFF" })
    );
    spark.position.set(0.055, 0.07, 0.13);
    g.add(spark);
    g.position.set(x, 0.28, 1.42);
    bodyGroup.add(g);
    eyes.push(g);
    return g;
  }
  makeEye(-0.44);
  makeEye(0.44);

  /* پلک: دو کرهٔ هم‌رنگ بدنه که هنگام پلک‌زدن جلو می‌آیند */
  const lidGeo = new THREE.SphereGeometry(0.225, 20, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  const lidMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color("#4F46E5"), roughness: 0.2 });
  const lids = [];
  [-0.44, 0.44].forEach(function (x) {
    const lid = new THREE.Mesh(lidGeo, lidMat);
    lid.position.set(x, 0.28, 1.44);
    lid.rotation.x = -Math.PI / 2;
    lid.scale.set(1, 1, 1);
    lid.visible = false;
    bodyGroup.add(lid);
    lids.push(lid);
  });

  /* --- لبخند: قوس کروی نازک --- */
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.045, 12, 32, Math.PI * 0.75),
    new THREE.MeshBasicMaterial({ color: "#0B1024" })
  );
  smile.position.set(0, -0.38, 1.40);
  smile.rotation.z = Math.PI + Math.PI * 0.125;
  bodyGroup.add(smile);

  /* --- حلقهٔ مداری + ۵ ذرهٔ نورانی --- */
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.15, 0.028, 10, 96),
    new THREE.MeshBasicMaterial({ color: "#22D3EE", transparent: true, opacity: 0.65 })
  );
  ring.rotation.x = Math.PI / 2.4;
  bodyGroup.add(ring);

  const particleMat = new THREE.MeshBasicMaterial({ color: "#C084FC" });
  const particles = [];
  for (let i = 0; i < 5; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 12), particleMat.clone());
    p.userData.angle = (i / 5) * Math.PI * 2;
    particles.push(p);
    bodyGroup.add(p);
  }

  /* --- هالهٔ نور پشت بدن (sprite گرادیانی رویه‌ای) --- */
  function makeGlowTexture() {
    const size = 128;
    const cv = document.createElement("canvas");
    cv.width = size; cv.height = size;
    const ctx = cv.getContext("2d");
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(129,140,248,0.55)");
    grad.addColorStop(0.5, "rgba(34,211,238,0.22)");
    grad.addColorStop(1, "rgba(34,211,238,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(cv);
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture(), transparent: true, opacity: 0.9, depthWrite: false,
  }));
  glow.scale.set(6.4, 6.4, 1);
  glow.position.z = -1.2;
  scene.add(glow);

  /* --- سایهٔ نرم زیر بدن (ه-plane گرادیانی) --- */
  function makeShadowTexture() {
    const size = 128;
    const cv = document.createElement("canvas");
    cv.width = size; cv.height = size;
    const ctx = cv.getContext("2d");
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(1,3,10,0.55)");
    grad.addColorStop(1, "rgba(1,3,10,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(cv);
  }
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.15),
    new THREE.MeshBasicMaterial({ map: makeShadowTexture(), transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2.1;
  shadow.position.y = -2.15;
  scene.add(shadow);

  function resize() {
    const w = canvas.clientWidth || canvas.width;
    const h = canvas.clientHeight || canvas.height;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize", resize);

  /* --- تعامل: نگاه دنبال نشانگر + ضربه --- */
  const el = opts.pointerHost || canvas;
  function onPointerMove(ev) {
    const r = canvas.getBoundingClientRect();
    state.pointer.x = ((ev.clientX - r.left) / r.width - 0.5) * 2;
    state.pointer.y = ((ev.clientY - r.top) / r.height - 0.5) * 2;
  }
  function onPointerDown() {
    state.clickBounce = 1;
    if (opts.onPoke) opts.onPoke(MASCOT_REACTIONS[Math.floor(Math.random() * MASCOT_REACTIONS.length)]);
  }
  el.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerdown", onPointerDown);

  function setState(mode, data) {
    if (mode === "listening") state.amplitude = (data && data.level) || state.amplitude;
    if (mode === state.mode) return;
    if (mode === "success" || mode === "error") {
      state.prevMode = state.mode === "success" || state.mode === "error" ? state.prevMode : state.mode;
      state.mode = mode;
      state.modeUntil = performance.now() + (mode === "success" ? 1400 : 900);
      return;
    }
    state.mode = mode;
  }

  const clock = { t: 0 };
  let rafId = 0;
  let lastFrame = 0;
  let disposed = false;

  function tick(now) {
    rafId = 0;
    if (!state.visible || disposed) return; // نامرئی/disposeشده: حلقه زمان‌بندی تازه نمی‌گیرد (Finding 26)
    if (now - lastFrame < (state.reduced ? 50 : 16)) { // ۶۰fps یا ۲۰fps کم‌مصرف
      rafId = requestAnimationFrame(tick);
      return;
    }
    lastFrame = now;
    clock.t += state.reduced ? 0.03 : 0.016;
    const t = clock.t;

    /* حالت‌های لحظه‌ای به حالت قبلی برمی‌گردند */
    if ((state.mode === "success" || state.mode === "error") && now > state.modeUntil) {
      state.mode = state.prevMode || "idle";
    }

    const m = state.mode;
    const thinking = m === "thinking";
    const speaking = m === "speaking";
    const listening = m === "listening";
    const success = m === "success";
    const error = m === "error";
    const sleep = m === "sleep";

    /* شناور سینوسی + تنفس */
    const breath = 1 + Math.sin(t * (sleep ? 0.7 : 1.5)) * (sleep ? 0.008 : 0.022);
    let scale = breath;
    let bounceY = Math.sin(t * (sleep ? 0.5 : 1.15)) * (sleep ? 0.035 : 0.1);

    if (state.clickBounce > 0) {
      state.clickBounce = Math.max(0, state.clickBounce - 0.045);
      const k = state.clickBounce;
      scale += Math.sin(k * Math.PI) * 0.09;
      bounceY += Math.sin(k * Math.PI) * 0.16;
    }
    if (success) {
      const k = Math.max(0, 1 - (state.modeUntil - now) / 1400);
      bounceY += Math.sin(k * Math.PI * 2) * 0.3 * (1 - k * 0.5);
    }
    if (error) {
      bounceY += Math.sin(now * 0.09) * 0.05;
    }

    bodyGroup.scale.setScalar(scale);
    bodyGroup.position.y = bounceY;

    /* نگاه: دنبال نشانگر (ملایم) + چرخش آرام */
    const lookX = THREE.MathUtils.clamp(state.pointer.x, -1, 1);
    const lookY = THREE.MathUtils.clamp(state.pointer.y, -1, 1);
    const eyeTargetX = thinking ? 0 : lookX * 0.16;
    const eyeTargetY = thinking ? 0.22 : -lookY * 0.12;
    eyes.forEach(function (g, i) {
      g.position.x += ((thinking ? (i ? 0.46 : -0.46) : (i ? 0.44 : -0.44) + eyeTargetX) - g.position.x) * 0.12;
      g.position.y += (eyeTargetY + (i ? 0.28 : 0.28) - g.position.y) * 0.12;
    });
    bodyGroup.rotation.y += ((thinking ? Math.sin(t * 2.4) * 0.25 : lookX * 0.22) - bodyGroup.rotation.y) * 0.07;
    bodyGroup.rotation.x += ((thinking ? -0.12 : lookY * 0.10 + (listening ? 0.10 : 0)) - bodyGroup.rotation.x) * 0.07;

    /* پلک‌زدن هر ۳ تا ۵ ثانیه */
    const blinkPeriod = 3000 + (Math.abs(Math.sin(t * 0.7)) * 2000);
    const blinking = (now % blinkPeriod) < 130 && !thinking;
    lids.forEach(function (lid) {
      lid.visible = blinking;
      lid.rotation.x = blinking ? -Math.PI / 2 + 0.35 : -Math.PI / 2;
    });

    /* حلقه: سرعت بر اساس حالت + تپش هاله */
    const ringSpeed = sleep ? 0.06 : thinking ? 1.7 : speaking ? 1.1 : listening ? 1.2 : 0.5;
    ring.rotation.z += ringSpeed * 0.02;
    const ringPulse = listening
      ? 0.028 + state.amplitude * 0.05
      : thinking ? 0.03 + Math.sin(t * 6) * 0.008 : 0.028;
    ring.scale.setScalar(1 + (ringPulse - 0.028) * 2);

    /* ذرات مداری */
    const pSpeed = ringSpeed * 0.9;
    particles.forEach(function (p, i) {
      p.userData.angle += pSpeed * 0.02;
      const a = p.userData.angle;
      const r = 2.15;
      p.position.set(
        Math.cos(a) * r * Math.cos(ring.rotation.x * 0),
        Math.sin(a) * r * 0.42,
        Math.cos(a) * r * 0.3 + 0.4
      );
      p.position.applyAxisAngle(new THREE.Vector3(1, 0, 0), ring.rotation.x);
      p.material.color.set(thinking ? "#22D3EE" : "#C084FC");
      p.scale.setScalar(thinking ? 1.5 : 1);
    });

    /* هاله و نورها بر اساس حالت */
    const glowScale = 6.4 + Math.sin(t * (thinking ? 4 : 1.4)) * (thinking ? 0.5 : 0.22);
    glow.scale.set(glowScale, glowScale, 1);
    glow.material.opacity = sleep ? 0.25 : thinking ? 1 : 0.85;

    const errK = error ? 1 : 0;
    keyLight.color.set(errK ? "#F87171" : "#22D3EE");
    rimLight.color.set(errK ? "#DC2643" : "#C084FC");
    keyLight.intensity = 22 * (sleep ? 0.4 : 1) * (1 + (speaking || listening ? Math.sin(t * 7) * 0.12 : 0));
    bodyMat.emissive.set(errK ? "#3A0B14" : "#1B1240");

    /* سایهٔ نرم: با ارتفاع شناور کوچک/بزرگ می‌شود */
    const sScale = 1 - bounceY * 0.35;
    shadow.scale.set(sScale, sScale, 1);
    shadow.material.opacity = 0.9 - bounceY * 0.6;

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);
  }
  rafId = requestAnimationFrame(tick);

  function setVisible(v) {
    state.visible = v;
    if (v) {
      lastFrame = 0;
      if (!rafId && !disposed) rafId = requestAnimationFrame(tick);
    } else if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    window.removeEventListener("resize", resize);
    if (el) el.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerdown", onPointerDown);
    /* آزادسازی صریح منابع GPU صحنه (Finding 27): renderer.dispose در three
       0.187.0 کش‌های داخلی (هندسه/تکستچر/برنامه) را خالی می‌کند، اما اسلات
       کانتکست WebGL را رها نمی‌کند — forceContextLoss همان کاری است که سقف
       کانتکست در ویندوزهای ضعیف را آزاد می‌کند. dispose صریح هندسه/متریال
       (با dedupe برای منابع مشترک مثل eyeGeo و eyeMat) و تکستچر map همان
       الگوی مستند three است؛ dispose دوباره در three امن است (شنوندهٔ
       dispose در اولین destroy برداشته می‌شود)، اما پرچم disposed این‌جا
       تکرار را از ابتدا بی‌اثر می‌کند. */
    const seenGeometries = new Set();
    const seenMaterials = new Set();
    scene.traverse(function (obj) {
      if (obj.geometry && !seenGeometries.has(obj.geometry)) {
        seenGeometries.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mats = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
      mats.forEach(function (m) {
        if (seenMaterials.has(m)) return;
        seenMaterials.add(m);
        if (m.map) m.map.dispose();
        m.dispose();
      });
    });
    renderer.dispose();
    renderer.forceContextLoss();
  }

  return {
    setState: setState,
    setReduced: function (r) { state.reduced = r; },
    setVisible: setVisible,
    dispose: dispose,
  };
}

export { createMascot, MASCOT_REACTIONS };
