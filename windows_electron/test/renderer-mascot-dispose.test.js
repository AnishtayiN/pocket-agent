"use strict";
/*
 * تست توقف حلقهٔ tick و dispose کامل ماسکات — Findings 26+27 (P2):
 * (الف) tick ماسکات هم مثل ذرات، اول requestAnimationFrame می‌گیرد و بعد
 * در صورت نامرئی‌بودن برمی‌گردد؛ setVisible(false) باید حلقه را کامل
 * متوقف کند و setVisible(true) باید آن را برگرداند؛ بدون زنجیرهٔ دوم.
 * (ب) dispose() باید RAF را لغو کند، renderer.dispose را صدا بزند،
 * هندسه‌ها/متریال‌ها/تکستچرهای صحنه را آزاد کند، کانتکست WebGL را با
 * forceContextLoss رها کند، شنوندهٔ resize را بردارد و idempotent باشد.
 * اجرا:
 *   node test/renderer-mascot-dispose.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

/* ---------- THREE جعلی: فقط آن‌چه createMascot لمس می‌کند، با جاسوس dispose ---------- */
const created = { geometries: [], materials: [], textures: [], renderers: [], scenes: [] };

class FakeColor {
  constructor(v) { this.value = v; }
  set(v) { this.value = v; return this; }
}

class FakeObject3D {
  constructor() {
    this.children = [];
    this.position = new FakeVector3(0, 0, 0);
    this.rotation = { x: 0, y: 0, z: 0 };
    this.scale = {
      x: 1, y: 1, z: 1,
      set: function (x, y, z) { this.x = x; this.y = y; this.z = z; },
      setScalar: function (s) { this.x = s; this.y = s; this.z = s; },
    };
    this.userData = {};
    this.visible = true;
    this._listeners = {};
  }
  add(child) { this.children.push(child); return this; }
  traverse(fn) {
    fn(this);
    for (const c of this.children) c.traverse(fn);
  }
  addEventListener(type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); }
  removeEventListener() {}
}
class FakeGroup extends FakeObject3D {}
class FakeScene extends FakeObject3D {
  constructor() { super(); created.scenes.push(this); }
}
class FakeMesh extends FakeObject3D {
  constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
}
class FakeSprite extends FakeObject3D {
  constructor(material) { super(); this.material = material; }
}
class FakeCamera extends FakeObject3D {
  constructor() { super(); this.aspect = 1; }
  updateProjectionMatrix() {}
}

function makeGeometryClass() {
  return class {
    constructor() { this.disposeCount = 0; created.geometries.push(this); }
    dispose() { this.disposeCount += 1; }
  };
}
function makeMaterialClass() {
  return class {
    constructor(params) {
      this.params = params || {};
      this.disposeCount = 0;
      this.map = this.params.map || null;
      this.color = new FakeColor(this.params.color);
      this.emissive = new FakeColor(this.params.emissive);
      this.opacity = this.params.opacity;
      created.materials.push(this);
    }
    dispose() { this.disposeCount += 1; }
    clone() { return new this.constructor(this.params); }
  };
}
class FakeTexture {
  constructor() { this.disposeCount = 0; created.textures.push(this); }
  dispose() { this.disposeCount += 1; }
}
class FakeRenderer {
  constructor(opts) {
    this.canvas = opts && opts.canvas;
    this.disposeCount = 0;
    this.forceCount = 0;
    this.renderCount = 0;
    this.shadowMap = {};
    created.renderers.push(this);
  }
  setPixelRatio() {}
  setSize() {}
  render() { this.renderCount += 1; }
  dispose() { this.disposeCount += 1; }
  forceContextLoss() { this.forceCount += 1; }
}
class FakeLight extends FakeObject3D {
  constructor(color, intensity) {
    super();
    this.color = new FakeColor(color);
    this.intensity = intensity;
  }
}
class FakeVector3 {
  constructor(x, y, z) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  applyAxisAngle() { return this; }
}

const FakeTHREE = {
  Color: FakeColor,
  Group: FakeGroup,
  Scene: FakeScene,
  Mesh: FakeMesh,
  Sprite: FakeSprite,
  PerspectiveCamera: FakeCamera,
  WebGLRenderer: FakeRenderer,
  PointLight: FakeLight,
  AmbientLight: FakeLight,
  CanvasTexture: FakeTexture,
  Vector3: FakeVector3,
  MathUtils: { clamp: function (v, a, b) { return Math.max(a, Math.min(b, v)); } },
  MeshPhysicalMaterial: makeMaterialClass(),
  MeshBasicMaterial: makeMaterialClass(),
  SpriteMaterial: makeMaterialClass(),
  SphereGeometry: makeGeometryClass(),
  TorusGeometry: makeGeometryClass(),
  ConeGeometry: makeGeometryClass(),
  PlaneGeometry: makeGeometryClass(),
};

/* ---------- دامنهٔ جعلی ---------- */
class FakeElement {
  constructor(tag) {
    this.tagName = (tag || "div").toUpperCase();
    this.children = [];
    this.style = {};
    this.dataset = {};
    this._listeners = {};
    this.width = 100;
    this.height = 100;
    this.clientWidth = 100;
    this.clientHeight = 100;
  }
  addEventListener(type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); }
  removeEventListener(type, fn) {
    const arr = this._listeners[type] || [];
    const i = arr.indexOf(fn);
    if (i >= 0) arr.splice(i, 1);
  }
  fire(type, arg) { (this._listeners[type] || []).forEach(function (fn) { fn(arg || {}); }); }
  getContext() {
    return {
      createRadialGradient: function () { return { addColorStop: function () {} }; },
      fillRect: function () {},
      /* v9.9: بافت ستاره‌ای و گونهٔ گل‌گون از مسیر canvas استفاده می‌کنند */
      beginPath: function () {},
      moveTo: function () {},
      quadraticCurveTo: function () {},
      closePath: function () {},
      fill: function () {},
      fillStyle: "",
    };
  }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}

function loadMascot() {
  created.geometries.length = 0;
  created.materials.length = 0;
  created.textures.length = 0;
  created.renderers.length = 0;
  created.scenes.length = 0;
  const rafQueue = [];
  let rafId = 0;
  let now = 1000;
  const windowListeners = { added: [], removed: [] };
  const windowStub = {
    devicePixelRatio: 1,
    addEventListener: function (type, fn) { windowListeners.added.push({ type: type, fn: fn }); },
    removeEventListener: function (type, fn) { windowListeners.removed.push({ type: type, fn: fn }); },
  };
  const documentStub = {
    createElement: function () { return new FakeElement("canvas"); },
  };
  const sandbox = {
    window: windowStub,
    document: documentStub,
    performance: { now: function () { return now; } },
    console: console,
    requestAnimationFrame: function (cb) {
      const id = ++rafId;
      rafQueue.push({ id: id, cb: cb });
      return id;
    },
    cancelAnimationFrame: function (id) {
      const i = rafQueue.findIndex(function (e) { return e.id === id; });
      if (i >= 0) rafQueue.splice(i, 1);
    },
    THREE: FakeTHREE,
  };
  vm.createContext(sandbox);
  const src = fs.readFileSync(path.join(__dirname, "..", "renderer", "mascot.js"), "utf8")
    .replace(/^export \{[^}]*\};?$/m, "");
  new vm.Script(src + "\n;globalThis.__createMascot = createMascot;", { filename: "mascot.js" })
    .runInContext(sandbox);
  const canvas = new FakeElement("canvas");
  const mascot = sandbox.__createMascot(canvas, { THREE: FakeTHREE });
  assert.strictEqual(created.renderers.length, 1, "باید یک WebGLRenderer ساخته شده باشد");
  const renderer = created.renderers[0];
  return {
    mascot: mascot,
    canvas: canvas,
    renderer: renderer,
    windowListeners: windowListeners,
    pendingFrames: function () { return rafQueue.length; },
    stepOne: function (dt) {
      const e = rafQueue.shift();
      if (!e) return 0;
      now += (dt === undefined ? 40 : dt);
      e.cb(now);
      return 1;
    },
    stepFrames: function (n) {
      let fired = 0;
      for (let i = 0; i < n; i++) fired += this.stepOne(40);
      return fired;
    },
  };
}

let passed = 0;
function ok(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(function () { passed += 1; console.log("  ✓ " + name); })
    .catch(function (e) {
      console.error("  ✗ " + name + " → " + e.message);
      process.exitCode = 1;
    });
}

async function main() {
  await ok("نامرئی: setVisible(false) حلقهٔ tick را کامل متوقف می‌کند", async function () {
    const m = loadMascot();
    assert.strictEqual(m.pendingFrames(), 1, "پس از ساخت باید دقیقاً یک tick در صف باشد");
    assert.strictEqual(m.stepFrames(2), 2, "دو فریم باید اجرا شوند");
    const renders = m.renderer.renderCount;
    assert.ok(renders >= 2, "دو فریم مرئی باید رندر کرده باشند؛ شد " + renders);
    m.mascot.setVisible(false);
    assert.strictEqual(m.pendingFrames(), 0,
      "بعد از setVisible(false) باید صف rAF خالی شده باشد؛ هنوز " + m.pendingFrames() + " کالبک در صف است");
    assert.strictEqual(m.stepFrames(5), 0, "بعد از نامرئی‌شدن نباید هیچ کالبکی برای اجرا مانده باشد");
    assert.strictEqual(m.renderer.renderCount, renders, "بعد از نامرئی‌شدن نباید رندر تازه‌ای انجام شود");
  });

  await ok("مرئی: setVisible(true) حلقه را برمی‌گرداند", async function () {
    const m = loadMascot();
    assert.strictEqual(m.stepFrames(1), 1);
    const renders = m.renderer.renderCount;
    m.mascot.setVisible(false);
    assert.strictEqual(m.pendingFrames(), 0, "بعد از نامرئی‌شدن صف باید خالی باشد");
    m.mascot.setVisible(true);
    assert.strictEqual(m.pendingFrames(), 1, "بعد از مرئی‌شدن باید دقیقاً یک tick برگشته باشد");
    assert.strictEqual(m.stepFrames(3), 3, "بعد از مرئی‌شدن باید ۳ فریم اجرا شود");
    assert.ok(m.renderer.renderCount > renders, "بعد از مرئی‌شدن رندر باید ادامه پیدا کند");
  });

  await ok("setVisible سریع (۵ بار): دقیقاً یک زنجیره باقی می‌ماند", async function () {
    const m = loadMascot();
    for (let i = 0; i < 5; i++) {
      m.mascot.setVisible(false);
      m.mascot.setVisible(true);
    }
    assert.strictEqual(m.pendingFrames(), 1,
      "بعد از ۵ بار تغییر وضعیت باید دقیقاً یک tick در صف باشد؛ شد " + m.pendingFrames());
    assert.strictEqual(m.stepFrames(1), 1, "یک قدم باید دقیقاً یک کالبک اجرا کند");
    assert.strictEqual(m.pendingFrames(), 1, "بعد از یک قدم هنوز باید دقیقاً یک زنجیره باشد");
  });

  await ok("dispose: RAF لغو، renderer آزاد، هندسه/متریال/تکستچر آزاد، کانتکست رها، resize برداشته می‌شود", async function () {
    const m = loadMascot();
    assert.strictEqual(m.stepFrames(1), 1, "پیش از dispose باید فریم اجرا شود");
    const geoCount = created.geometries.length;
    const matCount = created.materials.length;
    const texCount = created.textures.length;
    assert.ok(geoCount > 0 && matCount > 0 && texCount > 0,
      "صحنه باید هندسه و متریال و تکستچر داشته باشد؛ شد " + geoCount + "/" + matCount + "/" + texCount);
    assert.strictEqual(m.windowListeners.added.filter(function (l) { return l.type === "resize"; }).length, 1,
      "باید یک شنوندهٔ resize روی window ثبت شده باشد");
    // مجموعهٔ موردانتظار: فقط منابعِ واقعاً متصل به صحنه (متریال پایهٔ
    // particleMat هرگز به هیچ مشی وصل نمی‌شود و هیچ منبع GPU ندارد؛
    // dispose صحنه نباید دنبال چیزی بگردد که در صحنه نیست).
    const sceneGeos = new Set();
    const sceneMats = new Set();
    const sceneTexs = new Set();
    created.scenes[0].traverse(function (obj) {
      if (obj.geometry) sceneGeos.add(obj.geometry);
      const mats = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
      mats.forEach(function (mt) {
        sceneMats.add(mt);
        if (mt.map) sceneTexs.add(mt.map);
      });
    });
    assert.ok(sceneGeos.size > 0 && sceneMats.size > 0 && sceneTexs.size > 0, "صحنه باید منابع قابل‌ردیابی داشته باشد");
    m.mascot.dispose();
    assert.strictEqual(m.pendingFrames(), 0, "بعد از dispose نباید tick معلقی در صف باشد");
    assert.strictEqual(m.stepFrames(3), 0, "بعد از dispose نباید هیچ کالبکی اجرا شود");
    assert.strictEqual(m.renderer.disposeCount, 1, "renderer.dispose باید دقیقاً یک بار صدا زده شود");
    assert.strictEqual(m.renderer.forceCount, 1, "forceContextLoss باید دقیقاً یک بار صدا زده شود (رهایی کانتکست)");
    sceneGeos.forEach(function (g) {
      assert.strictEqual(g.disposeCount, 1, "هندسهٔ صحنه باید دقیقاً یک بار dispose شود؛ شد " + g.disposeCount);
    });
    sceneMats.forEach(function (mt) {
      assert.strictEqual(mt.disposeCount, 1, "متریال صحنه باید دقیقاً یک بار dispose شود؛ شد " + mt.disposeCount);
    });
    sceneTexs.forEach(function (t) {
      assert.strictEqual(t.disposeCount, 1, "تکستچر صحنه باید دقیقاً یک بار dispose شود؛ شد " + t.disposeCount);
    });
    assert.strictEqual(
      created.geometries.filter(function (g) { return g.disposeCount === 1; }).length, sceneGeos.size,
      "تعداد هندسه‌های disposeشده باید دقیقاً برابر هندسه‌های صحنه باشد");
    assert.strictEqual(
      created.materials.filter(function (mt) { return mt.disposeCount === 1; }).length, sceneMats.size,
      "تعداد متریال‌های disposeشده باید دقیقاً برابر متریال‌های صحنه باشد");
    assert.strictEqual(m.windowListeners.removed.filter(function (l) { return l.type === "resize"; }).length, 1,
      "شنوندهٔ resize باید در dispose برداشته شود");
  });

  await ok("dispose دوباره: هیچ شمارنده‌ای دوباره بالا نمی‌رود", async function () {
    const m = loadMascot();
    m.mascot.dispose();
    const d1 = m.renderer.disposeCount;
    const f1 = m.renderer.forceCount;
    m.mascot.dispose();
    assert.strictEqual(m.renderer.disposeCount, d1, "dispose دوم نباید renderer.dispose را دوباره صدا بزند");
    assert.strictEqual(m.renderer.forceCount, f1, "dispose دوم نباید forceContextLoss را دوباره صدا بزند");
    assert.strictEqual(m.pendingFrames(), 0, "بعد از dispose دوم هم نباید tick در صف باشد");
  });

  await ok("بعد از dispose، setVisible(true) حلقه را برنمی‌گرداند", async function () {
    const m = loadMascot();
    m.mascot.dispose();
    m.mascot.setVisible(true);
    assert.strictEqual(m.pendingFrames(), 0, "ماسکات disposeشده نباید با setVisible دوباره tick بگیرد");
    assert.strictEqual(m.stepFrames(2), 0, "بعد از dispose نباید هیچ فریمی اجرا شود");
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) { console.error(err); process.exitCode = 1; process.exit(1); });
