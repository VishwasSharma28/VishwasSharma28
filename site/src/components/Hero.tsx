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

export default function Hero() {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<HeroScene | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const reduced = useReducedMotion();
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

      <div className="hero-copy">
        <p className="eyebrow mono">~/{config.login.toLowerCase()}</p>
        <h1>{config.name}</h1>
        <p className="lede">
          {config.role}. Building across{" "}
          {config.focus
            .join(", ")
            .replace(/, ([^,]*)$/, " and $1")
            .replace(/ \/ /g, "\u00a0/\u00a0")}
          .
        </p>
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

      <a className="scroll-cue mono" href="#about" aria-label="Scroll to the about section">
        ↓
      </a>
    </header>
  );
}
