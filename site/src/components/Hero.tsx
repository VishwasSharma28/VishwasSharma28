import { useEffect, useRef, useState } from "react";
import portrait from "../art/portrait.txt?raw";
import type { HeroScene } from "../lib/heroScene";
import { assetUrl, config } from "../lib/data";
import { useReducedMotion } from "../lib/useReducedMotion";

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

type Status = "loading" | "ready" | "fallback";

// `?capture` renders the bare, centred artwork — used to produce the README preview.
const CAPTURE = new URLSearchParams(window.location.search).has("capture");
const COARSE = window.matchMedia("(pointer: coarse)").matches;
const BIOS = [
  "Computer Science Engineering student",
  "Exploring AI / ML and Backend Systems",
  "Building developer tools and experiments",
  "Interested in Open Source and distributed systems",
];

function useTyping(reduced: boolean) {
  const [text, setText] = useState(BIOS[0]);
  useEffect(() => {
    if (reduced) { setText(BIOS[0]); return; }
    let word = 0, pos = BIOS[0].length, deleting = true, timer = 0;
    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      const target = BIOS[word];
      if (deleting) {
        pos = Math.max(0, pos - 1); setText(target.slice(0, pos));
        if (!pos) { deleting = false; word = (word + 1) % BIOS.length; timer = window.setTimeout(tick, 500); return; }
        timer = window.setTimeout(tick, 48);
      } else {
        const next = BIOS[word]; pos = Math.min(next.length, pos + 1); setText(next.slice(0, pos));
        if (pos === next.length) { deleting = true; timer = window.setTimeout(tick, 2400); return; }
        timer = window.setTimeout(tick, 78);
      }
    };
    timer = window.setTimeout(tick, 1500);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [reduced]);
  return text;
}

export default function Hero() {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<HeroScene | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const reduced = useReducedMotion();
  const bio = useTyping(reduced);
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  useEffect(() => {
    if (!hasWebGL()) {
      setStatus("fallback");
      return;
    }
    let cancelled = false;
    // three.js is a separate chunk, fetched after first paint.
    import("../lib/heroScene")
      .then(({ createHeroScene }) => {
        if (cancelled || !host.current) return;
        scene.current = createHeroScene(host.current, {
          art: portrait,
          reducedMotion: reducedRef.current,
          composition: CAPTURE ? "center" : "auto",
        });
        setStatus("ready");
      })
      .catch(() => !cancelled && setStatus("fallback"));
    return () => {
      cancelled = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    scene.current?.setReducedMotion(reduced);
  }, [reduced]);

  const interactive = status === "ready";

  return (
    <header className={`hero${CAPTURE ? " hero--capture" : ""}`} id="top">
      <div className="hero-heading">
        <p className="eyebrow mono">~/ {config.login.toLowerCase()} <span>· profile interface</span></p>
        <h1>{config.name}</h1>
        <p className="lede mono" aria-label={reduced ? BIOS[0] : undefined}>
          <span className="typing-text" aria-hidden={reduced ? undefined : true}>{reduced ? BIOS[0] : bio}</span>
          {!reduced && <span className="typing-cursor" aria-hidden="true">_</span>}
          <span className="sr-only">{BIOS.join(". ")}</span>
        </p>
      </div>
      <div className="art-frame">
        <div className="art-meta mono"><span>SIGNATURE ARTIFACT</span><span>ASCII / RELIEF STUDY</span></div>
        <div className="hero-stage">
        <img
          className={`hero-fallback${interactive ? " is-hidden" : ""}`}
          src={assetUrl("assets/hero.png")}
          alt="ASCII portrait rendered as a layered 3D relief in green and teal glyphs"
          width={1280}
          height={720}
          decoding="async"
          fetchPriority="high"
        />
        <div ref={host} className="hero-canvas" />
        </div>
        <p className="hint mono" aria-hidden={!interactive}>
          {interactive
            ? COARSE
              ? "drag to rotate · pinch to zoom"
              : "drag to rotate · pinch or ctrl+scroll to zoom"
            : status === "loading"
              ? "loading 3d…"
              : "3d view unavailable — showing a still"}
        </p>
      </div>

      {interactive && (
        <div className="hero-controls" role="group" aria-label="3D view controls">
          <button type="button" onClick={() => scene.current?.zoomBy(1 / 1.2)} aria-label="Zoom out">
            −
          </button>
          <button type="button" onClick={() => scene.current?.zoomBy(1.2)} aria-label="Zoom in">
            +
          </button>
          <button type="button" className="mono" onClick={() => scene.current?.reset()}>
            reset view
          </button>
        </div>
      )}

      <a className="scroll-cue mono" href="#operator" aria-label="Scroll to the operator profile">
        ↓
      </a>
    </header>
  );
}
