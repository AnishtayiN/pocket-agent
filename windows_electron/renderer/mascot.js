"use strict";
/* ماسکات سه‌بعدی آورا — UI renderer module. */
export function createMascot(canvas, options) {
  const opts = options || {};
  const THREE = opts.THREE;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); }
  catch (_err) { return { setState() {}, tick() {}, dispose() {} }; }
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  camera.position.z = 7.2;
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.55, 48, 48), new THREE.MeshPhysicalMaterial({ color: 0x4f46e5, roughness: 0.18, clearcoat: 1 }));
  scene.add(body);
  let raf = 0;
  function render() { raf = requestAnimationFrame(render); renderer.render(scene, camera); }
  render();
  return { setState() {}, tick() {}, dispose() { cancelAnimationFrame(raf); body.geometry.dispose(); body.material.dispose(); renderer.dispose(); } };
}
