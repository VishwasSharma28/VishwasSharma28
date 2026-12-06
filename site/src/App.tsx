import { lazy, Suspense } from "react";
import Hero from "./components/Hero";
import About from "./components/About";
import Contact from "./components/Contact";
import LazyMount from "./components/LazyMount";

// Below-the-fold sections are separate chunks, fetched when scrolled near.
const Projects = lazy(() => import("./components/Projects"));
const Activity = lazy(() => import("./components/Activity"));

export default function App() {
  return (
    <>
      <a className="skip" href="#about">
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
        <LazyMount minHeight={480}>
          <Suspense fallback={null}>
            <Activity />
          </Suspense>
        </LazyMount>
      </main>
      <Contact />
    </>
  );
}
