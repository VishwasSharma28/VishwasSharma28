import { lazy, Suspense } from "react";
import Hero from "./components/Hero";
import About from "./components/About";
import Contact from "./components/Contact";
import LazyMount from "./components/LazyMount";
import Technology from "./components/Technology";
import Telemetry from "./components/Telemetry";

// Below-the-fold sections are separate chunks, fetched when scrolled near.
const Projects = lazy(() => import("./components/Projects"));
const Activity = lazy(() => import("./components/Activity"));

export default function App() {
  return (
    <>
      <a className="skip" href="#operator">
        Skip to content
      </a>
      <Hero />
      <main>
        <About />
        <LazyMount minHeight={360}>
          <Suspense fallback={null}>
            <Projects />
          </Suspense>
        </LazyMount>
        <Technology />
        <LazyMount minHeight={220}><Suspense fallback={null}><Telemetry /></Suspense></LazyMount>
        <LazyMount minHeight={500}><Suspense fallback={null}><Activity /></Suspense></LazyMount>
      </main>
      <Contact />
    </>
  );
}
