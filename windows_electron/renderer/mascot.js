"use strict";
/*
 * ماسکات واحد جیبی — Three.js (نسخهٔ ویندوز)
 * یک کاراکتر، دو موتور: این نسخه باید با نسخهٔ اندروید عین هم دیده شود.
 * طراحی مشترک: بدنهٔ کروی براق با گرادیان شفقی (فیروزه‌ای→بنفش)، clearcoat،
 * پوستهٔ هالهٔ Fresnel، نوار شفقی روی بدن، دو چشم تیرهٔ براق با عنبیهٔ
 * نورانی و مردمکِ متحرک، دو هایلایت سفید، ابروهای واکنشی، دهان با سه حالت
 * (لبخند / دایرهٔ صوتی / خط صاف)، دو حلقهٔ مداری با ذرات نورانی و دنباله،
 * هالهٔ نور پشت بدن و سایهٔ نرم زیر بدن. ۷ حالت از وضعیت واقعی.
 */

const MASCOT_REACTIONS = [
  "سلام! بیدارم و آماده‌ام!",
  "اوه! چه لمسی!",
  "بله؟ می‌شنوتم!",
  "دوباره بگو!",
  "خوشحالم اینجایی!",
  "اوکیه، حسابی‌ام!",
];

/* Compact Nova portrait. The atlas holds the face, two eyes and two curved lids.
   Only animate while the gaze is settling, blinking, or reacting to a change. */
function createPortrait(canvas, opts) {
  const ctx = canvas.getContext("2d");
  const host = opts.pointerHost || canvas;
  const image = new Image();
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = v => Math.max(-1, Math.min(1, v));
  let ready = false, visible = true, disposed = false, reduced = !!opts.reduced;
  let mode = "idle", until = 0, nextBlink = 0, poke = 0;
  let x = 0, y = 0, targetX = 0, targetY = 0, last = 0, raf = 0, timer = 0;

  function wake() {
    clearTimeout(timer);
    if (!disposed && visible && ready && !raf) raf = requestAnimationFrame(draw);
  }
  function resize() {
    const size = Math.round((canvas.clientWidth || 128) * Math.min(3, Math.max(2, window.devicePixelRatio || 1)));
    if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
    wake();
  }
  function move(e) {
    if (!visible || disposed || motion.matches || reduced) return;
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    // Normalise over a comfortable part of the window, not the tiny avatar.
    targetX = clamp((e.clientX - r.left - r.width / 2) / Math.max(200, innerWidth * 0.68));
    targetY = clamp((e.clientY - r.top - r.height / 2) / Math.max(180, innerHeight * 0.75));
    wake();
  }
  function reset() { targetX = targetY = 0; wake(); }
  function tap() {
    poke = performance.now() + 500;
    if (opts.onPoke) opts.onPoke(MASCOT_REACTIONS[Math.floor(Math.random() * MASCOT_REACTIONS.length)]);
    wake();
  }
  function draw(now) {
    raf = 0;
    if (!visible || disposed || !ready) return;
    if (until && now >= until) { mode = "idle"; until = 0; }
    const still = motion.matches || reduced;
    const happy = mode === "success" || now < poke;
    const asleep = mode === "sleep";
    const thinking = mode === "thinking";
    const tx = still || asleep ? 0 : thinking ? 0.55 : targetX;
    const ty = still || asleep ? 0 : thinking ? -0.85 : targetY;
    const ease = still ? 1 : 1 - Math.exp(-Math.min(50, now - last) / 86);
    last = now;
    x += (tx - x) * ease; y += (ty - y) * ease;
    if (!nextBlink || now > nextBlink + 190) nextBlink = now + 3100 + Math.random() * 2300;
    const blinking = !still && !asleep && !happy && now >= nextBlink;
    const open = blinking ? Math.abs(Math.cos(Math.PI * (now - nextBlink) / 190)) : 1;
    const talk = !still && (mode === "speaking" || mode === "listening");
    const lift = still ? 0 : now < poke ? Math.sin((poke - now) * Math.PI / 500) * 13 : talk ? 4 * Math.sin(now / 115) : 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const scale = canvas.width / 512;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.translate(256 + x * 5, 256 + y * 4 - lift);
    ctx.rotate(x * 0.045 + (mode === "error" ? -0.09 : 0));
    ctx.globalAlpha = asleep ? 0.73 : 1;
    ctx.drawImage(image, 0, 0, 512, 512, -256, -256, 512, 512);
    for (let i = 0; i < 2; i++) {
      const cx = i ? 111 : -110;
      if (asleep || happy || open < 0.17) {
        ctx.drawImage(image, happy ? 400 : 320, 512, 80, 120, cx - 70, -64, 140, 210);
      } else {
        ctx.drawImage(image, 160 * i, 512, 160, 160, cx - 80 + 11 * x, 32 - 80 * open + 8 * y, 160, 160 * open);
      }
    }
    if (blinking || talk || (!still && now < poke) || Math.abs(tx - x) + Math.abs(ty - y) > 0.005) {
      wake();
    } else {
      const due = Math.min(until || Infinity, now < poke ? poke : Infinity, still || asleep || happy ? Infinity : nextBlink);
      if (Number.isFinite(due)) timer = setTimeout(wake, Math.max(1, due - now));
    }
  }
  host.addEventListener("pointermove", move);
  host.addEventListener("pointerleave", reset);
  canvas.addEventListener("pointerdown", tap);
  window.addEventListener("resize", resize);
  window.addEventListener("blur", reset);
  motion.addEventListener("change", reset);
  image.onload = () => { ready = true; resize(); };
  image.src = "./nova.webp";
  return {
    setState(value) {
      if (value === mode && !until) return;
      mode = value;
      until = value === "success" ? performance.now() + 1200 : value === "error" ? performance.now() + 900 : 0;
      wake();
    },
    setVisible(value) {
      visible = value;
      if (visible) resize();
      else { clearTimeout(timer); cancelAnimationFrame(raf); raf = 0; }
    },
    setReduced(value) { reduced = value; reset(); },
    dispose() {
      disposed = true;
      image.onload = null;
      clearTimeout(timer); cancelAnimationFrame(raf);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", reset);
      canvas.removeEventListener("pointerdown", tap);
      window.removeEventListener("resize", resize);
      window.removeEventListener("blur", reset);
      motion.removeEventListener("change", reset);
    },
  };
}

/* حالت‌ها: idle / listening / thinking / speaking / success / error / sleep */
function createMascot(canvas, options) {
  const opts = options || {};
  if (opts.portrait) return createPortrait(canvas, opts);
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
    /* نگاهِ زنده: مردمک‌ها با مکث‌های کوتاه (saccade) می‌پرند، مثل چشم واقعی */
    gazeX: 0, gazeY: 0,
    saccadeAt: 0,
    /* پلک‌زدن نرم: ۰ باز … ۱ بسته */
    blinkK: 0,
    blinkStart: 0,
    nextBlink: 0,
  };

  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      alpha: true,
      antialias: true,
    });
  } catch (_e) {
    // بدون WebGL: هیچ — لایهٔ UI مستقل کار می‌کند
    return { setState() {}, setVisible() {}, setReduced() {}, dispose() {} };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = false;
  /* Tone mapping و فضای رنگی sRGB، اگر این نسخهٔ three آن‌ها را داشته باشد
     (گارد، چون تست‌ها یک THREE تقلبی تزریق می‌کنند). */
  if (THREE.ACESFilmicToneMapping !== undefined) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
  }
  if (THREE.SRGBColorSpace !== undefined) renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  camera.position.set(0, 0, 7.2);

  /* --- NOVA v9.10: بچه‌گربهٔ کیهانی — سر با گوش‌ها، بدن کوچک + پنجه‌ها،
     دم نورانی با ستارهٔ نوک، و چهرهٔ ستاره‌چشم. همان ۷ حالت واقعی. --- */
  const bodyGroup = new THREE.Group();
  scene.add(bodyGroup);

  /* --- NOVA v9.11 — کیهان دور نوا: غبار ستاره‌ای، هالهٔ شفق و نور لبه --- */
  const novaCosmos = { dust: null, ring: null };
  try {
    if (THREE.Points && THREE.BufferGeometry && THREE.BufferAttribute &&
        THREE.PointsMaterial && THREE.AdditiveBlending) {
      // غبار ستاره‌ای — ۲۲۰ ذرهٔ رنگی که آرام دور کاراکتر می‌چرخند
      const N = 220;
      const pos = new Float32Array(N * 3);
      const col = new Float32Array(N * 3);
      const palette = [[0.22, 0.83, 0.93], [0.51, 0.45, 0.96], [0, 1, 0.64], [1, 1, 1]];
      for (let i = 0; i < N; i++) {
        const th = Math.random() * Math.PI * 2;
        const rr = 1.7 + Math.random() * 2.1;
        pos[i * 3] = Math.cos(th) * rr;
        pos[i * 3 + 1] = (Math.random() - 0.5) * 3.4;
        pos[i * 3 + 2] = Math.sin(th) * rr - 0.6;
        const c = palette[i % 4];
        const j = 0.7 + Math.random() * 0.3;
        col[i * 3] = c[0] * j; col[i * 3 + 1] = c[1] * j; col[i * 3 + 2] = c[2] * j;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      novaCosmos.dust = new THREE.Points(g, new THREE.PointsMaterial({
        size: 0.05, vertexColors: true, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      scene.add(novaCosmos.dust);
    }
    if (THREE.TorusGeometry && THREE.AdditiveBlending) {
      // حلقهٔ شفق — یک توروس نازک درخشان که کج دور کاراکتر می‌چرخد
      novaCosmos.ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.75, 0.012, 8, 110),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color('#E5E5E5'), transparent: true, opacity: 0.35,
          blending: THREE.AdditiveBlending, depthWrite: false,
        })
      );
      novaCosmos.ring.rotation.x = 1.35;
      novaCosmos.ring.position.y = 0.1;
      scene.add(novaCosmos.ring);
      // نور لبه (rim light) — یک اسپرایت بزرگ و نرم پشت-بالا کاراکتر تا
      // لبهٔ سر خط نور بگیرد و از گرادیان تخت فاصله بگیرد
      if (THREE.Sprite && THREE.SpriteMaterial) {
        const rim = new THREE.Sprite(new THREE.SpriteMaterial({
          map: makeGlowTexture(),
          color: new THREE.Color('#D4D4D4'),
          transparent: true, opacity: 0.5,
          blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        rim.position.set(1.15, 1.55, -1.1);
        rim.scale.setScalar(3.2);
        scene.add(rim);
      }
    }
  } catch (_e) { /* بدون غبار هم کاراکتر کامل است */ }

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#4A4A4A"),
    roughness: 0.16,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
    emissive: new THREE.Color("#1B1240"),
    emissiveIntensity: 0.6,
  });
  /* سر */
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.05, 64, 64), bodyMat);
  body.position.set(0, 0.35, 0);
  bodyGroup.add(body);

  /* پوستهٔ Fresnel دور سر */
  const shellMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#D4D4D4"),
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.BackSide !== undefined ? THREE.BackSide : 1,
  });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1.16, 48, 48), shellMat);
  shell.position.set(0, 0.35, 0);
  bodyGroup.add(shell);

  /* بدن کوچک + پنجه‌ها */
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.58, 40, 40), bodyMat);
  torso.position.set(0, -0.85, -0.05);
  torso.scale.set(1, 0.9, 0.95);
  bodyGroup.add(torso);
  const pawMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#8C8C8C"), roughness: 0.2, clearcoat: 0.8,
  });
  [-0.26, 0.26].forEach(function (x) {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 20), pawMat);
    paw.position.set(x, -1.28, 0.28);
    bodyGroup.add(paw);
  });

  /* گوش‌ها: مخروط‌های براق با داخل صورتی — با حالت بالا می‌روند/می‌افتند */
  const earMat = bodyMat;
  const innerEarMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#F9A8D4") });
  const ears = [];
  [-1, 1].forEach(function (s) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.78, 24), earMat);
    ear.position.set(s * 0.62, 1.32, 0);
    ear.rotation.z = -s * 0.28;
    bodyGroup.add(ear);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.44, 16), innerEarMat);
    inner.position.set(s * 0.58, 1.26, 0.20);
    inner.rotation.z = -s * 0.28;
    bodyGroup.add(inner);
    ears.push({ mesh: ear, inner: inner, side: s, baseZ: -s * 0.28 });
  });

  /* دم: زنجیرهٔ کره‌های باریک‌شونده + ستارهٔ نوک؛ در tick تاب می‌خورد */
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0.45, -1.0, -0.2);
  bodyGroup.add(tailGroup);
  const tailSegs = [];
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const seg = new THREE.Mesh(new THREE.SphereGeometry(0.14 - 0.095 * t, 14, 14), bodyMat);
    /* خم به‌سمت بالا-راست، عین دم گربه */
    seg.position.set(
      0.55 * t + 0.45 * t * t,
      0.25 * t + 1.15 * t * t,
      -0.15 * t
    );
    tailGroup.add(seg);
    tailSegs.push(seg);
  }

  /* گرادیان شفقی با نورهای رنگی (فیروزه‌ای از چپ، بنفش از راست) */
  const keyLight = new THREE.PointLight(new THREE.Color("#E5E5E5"), 22, 30);
  keyLight.position.set(-3.4, 2.6, 3.2);
  scene.add(keyLight);
  const rimLight = new THREE.PointLight(new THREE.Color("#A3A3A3"), 20, 30);
  rimLight.position.set(3.4, -1.6, 2.6);
  scene.add(rimLight);
  /* نورِ پشت برای لبهٔ روشن بالای بدنه */
  const backLight = new THREE.PointLight(new THREE.Color("#A5F3FC"), 14, 30);
  backLight.position.set(0.4, 3.4, -3.2);
  scene.add(backLight);
  scene.add(new THREE.AmbientLight(new THREE.Color("#8899CC"), 0.5));

  /* هایلایت specular روی سر (برق شیشه‌ای بالا-چپ) */
  const highlight = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 24, 24),
    new THREE.MeshBasicMaterial({ color: "#F2F2F2", transparent: true, opacity: 0.85 })
  );
  highlight.position.set(-0.38, 1.0, 0.85);
  highlight.scale.set(1, 0.62, 0.55);
  bodyGroup.add(highlight);
  /* هایلایت دوم، کوچک‌تر */
  const highlight2 = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 16, 16),
    new THREE.MeshBasicMaterial({ color: "#FFFFFF", transparent: true, opacity: 0.55 })
  );
  highlight2.position.set(-0.62, 0.62, 0.80);
  highlight2.scale.set(1, 0.7, 0.5);
  bodyGroup.add(highlight2);

  /* --- چشم‌ها v9.9: کرهٔ تیرهٔ بزرگ‌تر + عنبیهٔ دو‌رنگ + مردمکِ متحرک +
     برقِ ستاره‌ای + گونه‌های گل‌گون — همان چهرهٔ «ستاره‌چشم» اندروید.
     مردمک‌ها گروه «نگاه» را می‌سازند؛ گروه نگاه روی کرهٔ چشم جابه‌جا می‌شود و
     همین است که کاراکتر را «زنده و نگاه‌کننده» نشان می‌دهد. */
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#0B1024"), roughness: 0.06, clearcoat: 1,
  });
  const irisMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#E5E5E5") });
  const irisMat2 = new THREE.MeshBasicMaterial({ color: new THREE.Color("#8C8C8C") });
  const pupilMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#05070F") });
  const sparkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#FFFFFF") });
  const inkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#0B1024") });

  const eyeGeo = new THREE.SphereGeometry(0.28, 28, 28);
  const irisGeo = new THREE.SphereGeometry(0.185, 20, 20);
  const irisGeo2 = new THREE.SphereGeometry(0.12, 16, 16);
  const pupilGeo = new THREE.SphereGeometry(0.095, 16, 16);
  const sparkGeo2 = new THREE.SphereGeometry(0.03, 10, 10);

  /* برق ستاره‌ای: بافت چهار‌پر روی canvas — امضای چهرهٔ جدید */
  function makeStarTexture() {
    const size = 64;
    const cv = document.createElement("canvas");
    cv.width = size; cv.height = size;
    const ctx = cv.getContext("2d");
    const c = size / 2, R = size * 0.46, k = R * 0.18;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.moveTo(c, c - R);
    ctx.quadraticCurveTo(c + k, c - k, c + R, c);
    ctx.quadraticCurveTo(c + k, c + k, c, c + R);
    ctx.quadraticCurveTo(c - k, c + k, c - R, c);
    ctx.quadraticCurveTo(c - k, c - k, c, c - R);
    ctx.closePath();
    ctx.fill();
    return new THREE.CanvasTexture(cv);
  }
  const starTex = makeStarTexture();

  /* ستارهٔ نوک دم + ستارهٔ پیشانی — امضای نوا */
  const tailStar = new THREE.Sprite(new THREE.SpriteMaterial({
    map: starTex, transparent: true, opacity: 0.95, depthWrite: false,
  }));
  tailStar.scale.set(0.34, 0.34, 1);
  tailStar.position.set(1.02, 1.42, -0.15);
  tailGroup.add(tailStar);
  const foreheadStar = new THREE.Sprite(new THREE.SpriteMaterial({
    map: starTex, transparent: true, opacity: 0.85, depthWrite: false,
  }));
  foreheadStar.scale.set(0.17, 0.17, 1);
  foreheadStar.position.set(0, 0.98, 0.95);
  bodyGroup.add(foreheadStar);

  /* گونه‌های گل‌گون: هالهٔ صورتی نرم روی گونه‌ها */
  function makeBlushTexture() {
    const size = 64;
    const cv = document.createElement("canvas");
    cv.width = size; cv.height = size;
    const ctx = cv.getContext("2d");
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(249,168,212,0.5)");
    grad.addColorStop(1, "rgba(249,168,212,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(cv);
  }
  const blushTex = makeBlushTexture();
  [-0.72, 0.72].forEach(function (x) {
    const blush = new THREE.Sprite(new THREE.SpriteMaterial({
      map: blushTex, transparent: true, opacity: 0.85, depthWrite: false,
    }));
    blush.scale.set(0.5, 0.32, 1);
    blush.position.set(x, 0.10, 0.80);
    bodyGroup.add(blush);
  });

  const eyes = [];
  function makeEye(x) {
    const root = new THREE.Group();
    root.position.set(x, 0.42, 0.92);

    const ball = new THREE.Mesh(eyeGeo, eyeMat);
    ball.scale.set(0.86, 1.24, 0.55);
    root.add(ball);

    /* گروه نگاه: عنبیهٔ دو‌رنگ + مردمک با هم حرکت می‌کنند */
    const gaze = new THREE.Group();
    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.z = 0.13;
    iris.scale.set(1, 1, 0.3);
    gaze.add(iris);
    const iris2 = new THREE.Mesh(irisGeo2, irisMat2);
    iris2.position.set(0, -0.045, 0.15);
    iris2.scale.set(1, 1, 0.3);
    gaze.add(iris2);
    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.z = 0.17;
    pupil.scale.set(1, 1, 0.3);
    gaze.add(pupil);
    root.add(gaze);

    const spark = new THREE.Sprite(new THREE.SpriteMaterial({
      map: starTex, transparent: true, opacity: 0.95, depthWrite: false,
    }));
    spark.scale.set(0.17, 0.17, 1);
    spark.position.set(0.075, 0.10, 0.20);
    root.add(spark);
    const spark2 = new THREE.Mesh(sparkGeo2, sparkMat);
    spark2.position.set(-0.07, -0.075, 0.19);
    root.add(spark2);

    bodyGroup.add(root);
    eyes.push({ root: root, gaze: gaze, baseX: x });
    return root;
  }
  makeEye(-0.42);
  makeEye(0.42);

  /* --- ابروها: دو نوار گرد که با حالت، بالا می‌روند یا کج می‌شوند --- */
  const browGeo = new THREE.SphereGeometry(0.15, 16, 16);
  const brows = [];
  [-0.42, 0.42].forEach(function (x) {
    const brow = new THREE.Mesh(browGeo, inkMat);
    brow.position.set(x, 0.86, 0.92);
    brow.scale.set(1.25, 0.24, 0.35);
    bodyGroup.add(brow);
    brows.push({ mesh: brow, baseX: x, side: x < 0 ? -1 : 1 });
  });

  /* --- دهان v9.9: لبخند / دایرهٔ صوتی با زبان / خط صاف + لبخند باز شادی --- */
  const tongueMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#F472B6") });
  /* لبخند ω گربه‌ای: دو کمان کوچک کنار هم */
  const smile = new THREE.Group();
  [-0.09, 0.09].forEach(function (x) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.026, 10, 20, Math.PI * 0.85), inkMat);
    arc.position.set(x, 0, 0);
    arc.rotation.z = Math.PI + Math.PI * 0.075;
    smile.add(arc);
  });
  smile.position.set(0, -0.02, 1.02);
  bodyGroup.add(smile);

  const mouthO = new THREE.Mesh(
    new THREE.TorusGeometry(0.12, 0.045, 12, 28),
    inkMat
  );
  mouthO.position.set(0, -0.08, 1.03);
  mouthO.visible = false;
  bodyGroup.add(mouthO);

  /* زبانِ کوچک داخل دایرهٔ صوتی */
  const tongueO = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), tongueMat);
  tongueO.position.set(0, -0.12, 1.04);
  tongueO.scale.set(1, 0.7, 0.4);
  tongueO.visible = false;
  bodyGroup.add(tongueO);

  /* لبخند باز شادی (success): نیم‌بیضی تیره + زبان صورتی */
  const openSmile = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 20), inkMat);
  openSmile.position.set(0, -0.04, 1.02);
  openSmile.scale.set(1, 0.62, 0.3);
  openSmile.visible = false;
  bodyGroup.add(openSmile);
  const tongueSmile = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), tongueMat);
  tongueSmile.position.set(0, -0.10, 1.05);
  tongueSmile.scale.set(1, 0.55, 0.3);
  tongueSmile.visible = false;
  bodyGroup.add(tongueSmile);

  const mouthFlat = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 16, 16),
    inkMat
  );
  mouthFlat.position.set(0, -0.08, 1.03);
  mouthFlat.scale.set(1, 0.13, 0.3);
  mouthFlat.visible = false;
  bodyGroup.add(mouthFlat);

  /* --- حلقه‌های مداری: حلقهٔ اصلی + حلقهٔ نازکِ خلاف‌جهت + ذرات با دنباله --- */
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.15, 0.028, 10, 96),
    new THREE.MeshBasicMaterial({ color: "#E5E5E5", transparent: true, opacity: 0.65 })
  );
  ring.rotation.x = Math.PI / 2.4;
  bodyGroup.add(ring);

  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(1.95, 0.014, 8, 80),
    new THREE.MeshBasicMaterial({ color: "#A3A3A3", transparent: true, opacity: 0.45 })
  );
  ring2.rotation.x = -Math.PI / 3.1;
  ring2.rotation.z = 0.5;
  bodyGroup.add(ring2);

  /* حلقهٔ تپش: هنگام success از بدنه بیرون می‌جهد و محو می‌شود */
  const burstRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.0, 0.03, 8, 64),
    new THREE.MeshBasicMaterial({ color: "#E5E5E5", transparent: true, opacity: 0, depthWrite: false })
  );
  burstRing.rotation.x = Math.PI / 2.2;
  burstRing.visible = false;
  bodyGroup.add(burstRing);

  const particleMat = new THREE.MeshBasicMaterial({ color: "#A3A3A3" });
  const particleGeo = new THREE.SphereGeometry(0.075, 12, 12);
  const trailGeo = new THREE.SphereGeometry(0.05, 10, 10);
  /* سه سطح شفافیتِ مشترک برای دنباله‌ها: هر چه عقب‌تر، کم‌رنگ‌تر */
  const trailMats = [0.55, 0.32, 0.14].map(function (op) {
    return new THREE.MeshBasicMaterial({ color: "#A3A3A3", transparent: true, opacity: op, depthWrite: false });
  });
  const particles = [];
  for (let i = 0; i < 5; i++) {
    const p = new THREE.Mesh(particleGeo, particleMat.clone());
    p.userData.angle = (i / 5) * Math.PI * 2;
    particles.push(p);
    bodyGroup.add(p);
    const trail = [];
    for (let k = 0; k < 3; k++) {
      const t = new THREE.Mesh(trailGeo, trailMats[k]);
      t.userData.lag = (k + 1) * 0.16;
      trail.push(t);
      bodyGroup.add(t);
    }
    p.userData.trail = trail;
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
    // The pointer host can receive events during splash, while the canvas is hidden.
    if (!r.width || !r.height) return;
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

    /* NOVA v9.11 — کیهان با کاراکتر نفس می‌کشد: غبار آرام می‌چرخد، حلقهٔ
       شفق تموج دارد، و در شنیدن/فکر کردن تندتر می‌شود */
    if (novaCosmos.dust) {
      novaCosmos.dust.rotation.y += (sleep ? 0.0004 : thinking || listening ? 0.0035 : 0.0012);
      novaCosmos.dust.position.y = bounceY * 0.4;
    }
    if (novaCosmos.ring) {
      novaCosmos.ring.rotation.z += (sleep ? 0.0008 : thinking ? 0.006 : 0.002);
      novaCosmos.ring.rotation.x = 1.35 + Math.sin(t * (sleep ? 0.4 : 1.1)) * 0.07;
      novaCosmos.ring.position.y = 0.1 + bounceY * 0.55;
    }

    /* نگاه: دنبال نشانگر + پرش‌های کوتاه (saccade) وقتی نشانگر روی کاراکتر نیست */
    const lookX = THREE.MathUtils.clamp(state.pointer.x, -1, 1);
    const lookY = THREE.MathUtils.clamp(state.pointer.y, -1, 1);
    const pointerNear = Math.abs(lookX) < 0.16 && Math.abs(lookY) < 0.16;
    if (now > state.saccadeAt) {
      state.saccadeAt = now + 900 + Math.random() * 1900;
      state.saccX = (Math.random() - 0.5) * 0.11;
      state.saccY = (Math.random() - 0.5) * 0.07;
    }
    if (state.saccX === undefined) { state.saccX = 0; state.saccY = 0; }
    const freeLook = pointerNear && !thinking && !sleep ? 1 : 0;
    const gazeTargetX = thinking ? 0 : lookX * 0.075 + state.saccX * freeLook;
    const gazeTargetY = thinking ? 0.065 : -lookY * 0.06 + state.saccY * freeLook;
    state.gazeX += (gazeTargetX - state.gazeX) * 0.16;
    state.gazeY += (gazeTargetY - state.gazeY) * 0.16;

    /* پلک‌زدن نرم هر ۳ تا ۵ ثانیه */
    if (now > state.nextBlink) {
      state.blinkStart = now;
      state.nextBlink = now + 2800 + Math.random() * 2400;
    }
    const bt = (now - state.blinkStart) / 190;
    state.blinkK = bt >= 0 && bt <= 1 && !thinking ? Math.sin(bt * Math.PI) : 0;
    /* خوشحالی: چشم‌ها نیمه‌بسته و کشیده می‌شوند؛ خطا: چشم‌ها ریز می‌شوند */
    const squint = success ? 0.35 : error ? 0.22 : 0;
    const lid = Math.max(state.blinkK, squint);

    eyes.forEach(function (e) {
      const root = e.root;
      const targetX = e.baseX + (thinking ? 0 : lookX * 0.05);
      root.position.x += (targetX - root.position.x) * 0.14;
      root.position.y += (0.42 - root.position.y) * 0.14;
      root.scale.set(1, 1 - lid * 0.9, 1);
      e.gaze.position.x = state.gazeX;
      e.gaze.position.y = state.gazeY;
    });
    bodyGroup.rotation.y += ((thinking ? Math.sin(t * 2.4) * 0.25 : lookX * 0.24) - bodyGroup.rotation.y) * 0.07;
    bodyGroup.rotation.x += ((thinking ? -0.12 : lookY * 0.11 + (listening ? 0.10 : 0)) - bodyGroup.rotation.x) * 0.07;

    /* ابروها: بالا رفتن با تعجب/گوش‌دادن، کج شدن با خطا، افتادن در خواب */
    const browLift = listening ? 0.075 : success ? 0.085 : thinking ? 0.03 : error ? -0.035 : sleep ? -0.07 : 0;
    const browTilt = error ? 0.38 : thinking ? 0.14 : sleep ? 0.1 : 0;
    brows.forEach(function (b) {
      b.mesh.position.y += (0.86 + browLift - b.mesh.position.y) * 0.12;
      b.mesh.rotation.z += ((b.side * browTilt) - b.mesh.rotation.z) * 0.12;
    });

    /* گوش‌ها: سیخ هنگام شنیدن/شادی، افتاده هنگام خطا/خواب */
    const earPerk = listening ? -0.16 : success ? -0.12 : error ? 0.42 : sleep ? 0.52 : thinking ? 0.08 : 0;
    ears.forEach(function (e) {
      const target = e.baseZ + e.side * earPerk;
      e.mesh.rotation.z += (target - e.mesh.rotation.z) * 0.12;
      e.inner.rotation.z = e.mesh.rotation.z;
    });
    /* دم: تاب نرم هم‌فاز با نفس؛ تندتر هنگام فکر */
    tailGroup.rotation.z = Math.sin(t * (thinking ? 3.2 : 1.3)) * (thinking ? 0.16 : 0.10);

    /* دهان: لبخند / دایرهٔ صوتی با زبان / لبخند باز شادی / خط صاف */
    const talking = listening || speaking;
    const openMouth = talking;
    const happyMouth = success && !openMouth;
    smile.visible = !openMouth && !happyMouth && !error && !sleep;
    mouthFlat.visible = !openMouth && !happyMouth && (error || sleep);
    mouthO.visible = openMouth;
    tongueO.visible = openMouth;
    openSmile.visible = happyMouth;
    tongueSmile.visible = happyMouth;
    if (openMouth) {
      const voice = listening
        ? 0.75 + state.amplitude * 0.9
        : 0.8 + Math.abs(Math.sin(t * 9)) * 0.55;
      mouthO.scale.set(0.85 + voice * 0.25, 0.7 + voice * 0.7, 1);
      tongueO.scale.set(0.85 + voice * 0.2, 0.5 + voice * 0.4, 0.4);
    }

    /* حلقه‌ها: سرعت بر اساس حالت + تپش هاله */
    const ringSpeed = sleep ? 0.06 : thinking ? 1.7 : speaking ? 1.1 : listening ? 1.2 : 0.5;
    ring.rotation.z += ringSpeed * 0.02;
    ring2.rotation.z -= ringSpeed * 0.014;
    const ringPulse = listening
      ? 0.028 + state.amplitude * 0.05
      : thinking ? 0.03 + Math.sin(t * 6) * 0.008 : 0.028;
    ring.scale.setScalar(1 + (ringPulse - 0.028) * 2);
    ring2.scale.setScalar(1 + (ringPulse - 0.028) * 1.2);

    /* حلقهٔ تپشِ success */
    if (success) {
      const k = Math.max(0, Math.min(1, 1 - (state.modeUntil - now) / 1400));
      burstRing.visible = true;
      burstRing.scale.setScalar(1 + k * 1.9);
      burstRing.material.opacity = 0.75 * (1 - k);
    } else if (burstRing.visible) {
      burstRing.visible = false;
      burstRing.material.opacity = 0;
    }

    /* ذرات مداری + دنباله */
    const pSpeed = ringSpeed * 0.9;
    particles.forEach(function (p) {
      p.userData.angle += pSpeed * 0.02;
      const a = p.userData.angle;
      const r = 2.15;
      p.position.set(
        Math.cos(a) * r * Math.cos(ring.rotation.x * 0),
        Math.sin(a) * r * 0.42,
        Math.cos(a) * r * 0.3 + 0.4
      );
      p.position.applyAxisAngle(new THREE.Vector3(1, 0, 0), ring.rotation.x);
      p.material.color.set(thinking ? "#E5E5E5" : "#A3A3A3");
      p.scale.setScalar(thinking ? 1.5 : 1);
      const trail = p.userData.trail || [];
      for (let k = 0; k < trail.length; k++) {
        const ta = a - trail[k].userData.lag * pSpeed;
        trail[k].position.set(
          Math.cos(ta) * r * Math.cos(ring.rotation.x * 0),
          Math.sin(ta) * r * 0.42,
          Math.cos(ta) * r * 0.3 + 0.4
        );
        trail[k].position.applyAxisAngle(new THREE.Vector3(1, 0, 0), ring.rotation.x);
        trail[k].scale.setScalar((thinking ? 1.3 : 1) * (1 - k * 0.22));
      }
    });

    /* هاله و نورها بر اساس حالت */
    const glowScale = 6.4 + Math.sin(t * (thinking ? 4 : 1.4)) * (thinking ? 0.5 : 0.22);
    glow.scale.set(glowScale, glowScale, 1);
    glow.material.opacity = sleep ? 0.25 : thinking ? 1 : 0.85;
    shellMat.opacity = sleep ? 0.1 : 0.2 + Math.sin(t * 1.7) * 0.07 + (listening ? state.amplitude * 0.2 : 0);

    const errK = error ? 1 : 0;
    keyLight.color.set(errK ? "#F87171" : "#E5E5E5");
    rimLight.color.set(errK ? "#DC2643" : "#A3A3A3");
    backLight.color.set(errK ? "#FCA5A5" : "#A5F3FC");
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
    const seenTextures = new Set();
    scene.traverse(function (obj) {
      if (obj.geometry && !seenGeometries.has(obj.geometry)) {
        seenGeometries.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mats = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
      mats.forEach(function (m) {
        if (seenMaterials.has(m)) return;
        seenMaterials.add(m);
        /* بافت‌های مشترک (ستارهٔ برق، گونهٔ گل‌گون) بین چند متریال‌اند:
           هر بافت فقط یک بار dispose شود. */
        if (m.map && !seenTextures.has(m.map)) {
          seenTextures.add(m.map);
          m.map.dispose();
        }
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
