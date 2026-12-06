import {
  CanvasTexture,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
} from "three";
import { RAMP, PALETTE, buildRelief } from "./relief";

export interface HeroSceneOptions {
  art: string;
  reducedMotion: boolean;
  /** "auto" shifts the art clear of the copy; "center" keeps it centred (preview capture). */
  composition?: "auto" | "center";
}

export interface HeroScene {
  reset(): void;
  zoomBy(factor: number): void;
  rotateBy(dYaw: number, dPitch: number): void;
  setReducedMotion(value: boolean): void;
  dispose(): void;
}

const REST_YAW = -0.28;
const REST_PITCH = 0.12;
const MIN_ZOOM = 0.55;
const MAX_ZOOM = 2.4;
const IDLE_DELAY_MS = 2600;
const IDLE_SPIN = 0.16; // rad / s
const MAX_PITCH = 1.15;

const FONT_STACK =
  '600 76px ui-monospace, "JetBrains Mono", "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';

/** One row of glyphs, one per ramp character, padded so mip-maps don't bleed. */
function makeAtlas(): CanvasTexture {
  const cw = 64;
  const ch = 128;
  const canvas = document.createElement("canvas");
  canvas.width = cw * RAMP.length;
  canvas.height = ch;
  const ctx = canvas.getContext("2d")!;
  ctx.font = FONT_STACK;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  for (let i = 1; i < RAMP.length; i++) {
    ctx.fillText(RAMP[i], i * cw + cw / 2, ch / 2 + 4);
  }
  const tex = new CanvasTexture(canvas);
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  return tex;
}

const rgb = (c: readonly number[]) => new Color(c[0] / 255, c[1] / 255, c[2] / 255);

const VERT = /* glsl */ `
  attribute vec3 aOffset;
  attribute float aGlyph;
  attribute float aShade;
  attribute vec3 aNormal;
  uniform float uGlyphCount;
  uniform float uSize;
  uniform vec3 uLight;
  uniform float uFogNear;
  uniform float uFogFar;
  varying vec2 vUv;
  varying float vTone;
  varying float vLight;
  varying float vFog;
  void main() {
    vec4 mv = modelViewMatrix * vec4(aOffset, 1.0);
    // Billboard: expand the quad in view space so glyphs always face the camera.
    mv.xy += position.xy * vec2(1.0, 2.0) * uSize;
    gl_Position = projectionMatrix * mv;
    vUv = vec2((aGlyph + uv.x) / uGlyphCount, uv.y);
    vTone = aGlyph / (uGlyphCount - 1.0);
    vec3 nw = normalize(mat3(modelMatrix) * aNormal);
    float lambert = max(dot(nw, normalize(uLight)), 0.0);
    vLight = (0.56 + 0.62 * lambert) * aShade;
    vFog = 1.0 - smoothstep(uFogNear, uFogFar, -mv.z);
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform vec3 uMuted;
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uHighlight;
  varying vec2 vUv;
  varying float vTone;
  varying float vLight;
  varying float vFog;
  void main() {
    float a = texture2D(uAtlas, vUv).a;
    if (a < 0.45) discard;
    vec3 c = mix(uMuted * 0.55, uPrimary, smoothstep(0.0, 0.5, vTone));
    c = mix(c, uSecondary, smoothstep(0.55, 0.85, vTone) * 0.85);
    c = mix(c, uHighlight, smoothstep(0.86, 1.0, vTone));
    gl_FragColor = vec4(c * vLight, smoothstep(0.45, 0.7, a) * vFog);
  }
`;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const TAU = Math.PI * 2;
/** Shortest signed angular distance from a to b. */
const angleDelta = (a: number, b: number) => ((((b - a) % TAU) + 3 * Math.PI) % TAU) - Math.PI;

export function createHeroScene(host: HTMLElement, options: HeroSceneOptions): HeroScene {
  let reduced = options.reducedMotion;
  const relief = buildRelief(options.art);

  const renderer = new WebGLRenderer({ antialias: false, alpha: true, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);
  host.appendChild(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  // Horizontal drags rotate; vertical gestures still scroll the page on touch.
  canvas.style.touchAction = "pan-y";
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute(
    "aria-label",
    "Interactive 3D relief of ASCII artwork. Use arrow keys to rotate, plus and minus to zoom, zero to reset.",
  );

  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 1, 1000);

  // ---- geometry: one billboard quad, instanced per glyph -------------------
  const n = relief.points.length;
  const geo = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(1, 1);
  geo.index = quad.index;
  geo.setAttribute("position", quad.getAttribute("position"));
  geo.setAttribute("uv", quad.getAttribute("uv"));
  const offsets = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);
  const glyphs = new Float32Array(n);
  const shades = new Float32Array(n);
  relief.points.forEach((p, i) => {
    offsets.set([p.x, p.y, p.z], i * 3);
    normals.set([p.nx, p.ny, p.nz], i * 3);
    glyphs[i] = p.glyph;
    shades[i] = p.shade;
  });
  geo.setAttribute("aOffset", new InstancedBufferAttribute(offsets, 3));
  geo.setAttribute("aNormal", new InstancedBufferAttribute(normals, 3));
  geo.setAttribute("aGlyph", new InstancedBufferAttribute(glyphs, 1));
  geo.setAttribute("aShade", new InstancedBufferAttribute(shades, 1));
  geo.instanceCount = n;

  const atlas = makeAtlas();
  const material = new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: true,
    uniforms: {
      uAtlas: { value: atlas },
      uGlyphCount: { value: RAMP.length },
      uSize: { value: 1.06 },
      uLight: { value: new Vector3(-0.45, 0.6, 0.8) },
      uFogNear: { value: 40 },
      uFogFar: { value: 260 },
      uMuted: { value: rgb(PALETTE.muted) },
      uPrimary: { value: rgb(PALETTE.primary) },
      uSecondary: { value: rgb(PALETTE.secondary) },
      uHighlight: { value: rgb(PALETTE.highlight) },
    },
  });
  const mesh = new Mesh(geo, material);
  mesh.frustumCulled = false;
  scene.add(mesh);

  // ---- state ----------------------------------------------------------------
  let yaw = REST_YAW - 1.1; // starts turned away, eases into the rest pose
  let pitch = REST_PITCH;
  let vYaw = 0;
  let vPitch = 0;
  let zoom = 1;
  let zoomTarget = 1;
  let lastInteraction = -Infinity;
  let spin = 0;
  let resetAnim: { t: number; fromYaw: number; fromPitch: number; toYaw: number } | null = null;
  let intro = !reduced;
  if (reduced) yaw = REST_YAW;

  let width = 1;
  let height = 1;
  let baseDistance = 150;

  function fit() {
    const rect = host.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const tanHalf = Math.tan((camera.fov * Math.PI) / 360);
    // Composition: on wide screens the artwork owns the right ~62% and the
    // copy sits left; on tall screens it owns the top ~62% with copy below.
    // setViewOffset slides the picture without changing the perspective.
    const centered = options.composition === "center";
    const wide = !centered && camera.aspect >= 1.15;
    const availW = wide ? 0.62 : centered ? 0.9 : 1;
    const availH = wide ? 0.94 : centered ? 0.9 : 0.62;
    const needH = (relief.halfH + 4) / (tanHalf * availH);
    const needW = (relief.halfW + 4) / (tanHalf * camera.aspect * availW);
    baseDistance = Math.max(needH, needW) + relief.halfD * 0.55;
    const shiftX = wide ? (width * (1 - availW)) / 2 : 0;
    const shiftY = wide || centered ? 0 : (height * (1 - availH)) / 2;
    camera.setViewOffset(width, height, -shiftX, shiftY, width, height);
    material.uniforms.uFogNear.value = baseDistance - relief.halfD * 1.5;
    material.uniforms.uFogFar.value = baseDistance + relief.halfW * 2.4;
    dirty = true;
  }

  // ---- input ---------------------------------------------------------------
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchStart = 0;
  let pinchZoomStart = 1;
  let dragging = false;
  let lastMoveT = 0;

  const touch = () => {
    lastInteraction = performance.now();
    intro = false;
    resetAnim = null;
    dirty = true;
  };

  function onDown(e: PointerEvent) {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      dragging = true;
      vYaw = 0;
      vPitch = 0;
      lastMoveT = performance.now();
    } else if (pointers.size === 2) {
      dragging = false;
      const [a, b] = [...pointers.values()];
      pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
      pinchZoomStart = zoomTarget;
    }
    touch();
  }

  function onMove(e: PointerEvent) {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const now = performance.now();
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchStart > 0) zoomTarget = clamp(pinchZoomStart * (dist / pinchStart), MIN_ZOOM, MAX_ZOOM);
      touch();
      return;
    }
    if (!dragging) return;
    const k = 0.0062;
    yaw += dx * k;
    pitch = clamp(pitch + dy * k, -MAX_PITCH, MAX_PITCH);
    const dt = Math.max(1, now - lastMoveT) / 1000;
    // Smoothed velocity so a release carries momentum.
    vYaw = vYaw * 0.6 + ((dx * k) / dt) * 0.4;
    vPitch = vPitch * 0.6 + ((dy * k) / dt) * 0.4;
    lastMoveT = now;
    touch();
  }

  function onUp(e: PointerEvent) {
    pointers.delete(e.pointerId);
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (pointers.size < 2) pinchStart = 0;
    if (pointers.size === 0) {
      dragging = false;
      // A stale pointer-up (pause before release) shouldn't fling.
      if (performance.now() - lastMoveT > 90) {
        vYaw = 0;
        vPitch = 0;
      }
      if (reduced) {
        vYaw = 0;
        vPitch = 0;
      }
    }
    touch();
  }

  function onWheel(e: WheelEvent) {
    // Plain scrolling must keep scrolling the page. Trackpad pinch arrives as
    // ctrl+wheel, and ctrl/cmd+scroll zooms for mouse users.
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    zoomTarget = clamp(zoomTarget * Math.exp(-e.deltaY * 0.0022), MIN_ZOOM, MAX_ZOOM);
    touch();
  }

  function onKey(e: KeyboardEvent) {
    const step = 0.18;
    switch (e.key) {
      case "ArrowLeft":
        api.rotateBy(-step, 0);
        break;
      case "ArrowRight":
        api.rotateBy(step, 0);
        break;
      case "ArrowUp":
        api.rotateBy(0, -step);
        break;
      case "ArrowDown":
        api.rotateBy(0, step);
        break;
      case "+":
      case "=":
        api.zoomBy(1.15);
        break;
      case "-":
      case "_":
        api.zoomBy(1 / 1.15);
        break;
      case "0":
      case "Home":
        api.reset();
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("keydown", onKey);

  // ---- loop ----------------------------------------------------------------
  let dirty = true;
  let raf = 0;
  let running = false;
  let visible = true;
  let last = performance.now();
  let disposed = false;

  function frame(now: number) {
    raf = 0;
    if (disposed) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let moving = false;

    if (resetAnim) {
      resetAnim.t = Math.min(1, resetAnim.t + dt / 0.75);
      const e = easeInOut(resetAnim.t);
      yaw = resetAnim.fromYaw + (resetAnim.toYaw - resetAnim.fromYaw) * e;
      pitch = resetAnim.fromPitch + (REST_PITCH - resetAnim.fromPitch) * e;
      if (resetAnim.t >= 1) resetAnim = null;
      moving = true;
    } else if (intro) {
      const d = REST_YAW - yaw;
      yaw += d * (1 - Math.exp(-dt * 2.4));
      if (Math.abs(d) < 0.002) intro = false;
      moving = true;
    } else if (!dragging) {
      const idle = now - lastInteraction > IDLE_DELAY_MS;
      const targetSpin = idle && !reduced ? IDLE_SPIN : 0;
      spin += (targetSpin - spin) * (1 - Math.exp(-dt * 1.6));
      // Inertia: exponential decay of the release velocity.
      const decay = Math.exp(-dt * 3.6);
      vYaw *= decay;
      vPitch *= decay;
      yaw += (vYaw + spin) * dt;
      pitch = clamp(pitch + vPitch * dt, -MAX_PITCH, MAX_PITCH);
      if (idle && !reduced) pitch += (REST_PITCH - pitch) * (1 - Math.exp(-dt * 0.9));
      if (Math.abs(vYaw) > 0.004 || Math.abs(vPitch) > 0.004 || Math.abs(spin) > 0.003) moving = true;
    } else {
      moving = true;
    }

    const zd = zoomTarget - zoom;
    if (Math.abs(zd) > 0.0005) {
      zoom += zd * (reduced ? 1 : 1 - Math.exp(-dt * 9));
      moving = true;
    }

    if (moving || dirty) {
      mesh.rotation.set(pitch, yaw, 0, "YXZ");
      camera.position.set(0, 0, baseDistance / zoom);
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      dirty = false;
    }
    if (moving || !reduced) schedule();
    else running = false;
  }

  function schedule() {
    if (disposed || raf || !visible || document.hidden) {
      if (!raf) running = false;
      return;
    }
    running = true;
    raf = requestAnimationFrame(frame);
  }

  function wake() {
    dirty = true;
    last = performance.now();
    if (!running) schedule();
  }

  const io = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
    },
    { threshold: 0.01 },
  );
  io.observe(host);
  const ro = new ResizeObserver(() => {
    fit();
    wake();
  });
  ro.observe(host);
  const onVisibility = () => {
    if (!document.hidden) wake();
  };
  document.addEventListener("visibilitychange", onVisibility);

  fit();
  schedule();

  const api: HeroScene = {
    reset() {
      lastInteraction = performance.now();
      intro = false;
      vYaw = 0;
      vPitch = 0;
      zoomTarget = 1;
      const toYaw = yaw + angleDelta(yaw, REST_YAW);
      if (reduced) {
        yaw = REST_YAW;
        pitch = REST_PITCH;
        zoom = 1;
        resetAnim = null;
      } else {
        resetAnim = { t: 0, fromYaw: yaw, fromPitch: pitch, toYaw };
      }
      wake();
    },
    zoomBy(factor) {
      zoomTarget = clamp(zoomTarget * factor, MIN_ZOOM, MAX_ZOOM);
      touch();
      wake();
    },
    rotateBy(dYaw, dPitch) {
      touch();
      yaw += dYaw;
      pitch = clamp(pitch + dPitch, -MAX_PITCH, MAX_PITCH);
      wake();
    },
    setReducedMotion(value) {
      reduced = value;
      if (value) {
        vYaw = 0;
        vPitch = 0;
        spin = 0;
        intro = false;
      }
      wake();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("keydown", onKey);
      geo.dispose();
      quad.dispose();
      material.dispose();
      atlas.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
  return api;
}
