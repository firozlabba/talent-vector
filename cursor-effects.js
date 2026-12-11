
/* ==========================================
   TALENT VECTOR — GLOBAL CURSOR TRAIL
   Works across all website pages
========================================== */

(() => {
    "use strict";

    // Prevent duplicate initialization
    if (window.tvCursorTrailInitialized) return;
    window.tvCursorTrailInitialized = true;

    const finePointer = window.matchMedia(
        "(hover: hover) and (pointer: fine)"
    ).matches;

    const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    if (!finePointer || reduceMotion) return;

    let lastTime = 0;
    let activeParticles = 0;

    const MAX_PARTICLES = 16;
    const PARTICLE_INTERVAL = 35;

    document.addEventListener("pointermove", (event) => {

        const now = performance.now();

        if (now - lastTime < PARTICLE_INTERVAL) return;
        if (activeParticles >= MAX_PARTICLES) return;

        lastTime = now;

        const particle = document.createElement("span");

        particle.className = "tv-cursor-particle";

        particle.style.left = `${event.clientX}px`;
        particle.style.top = `${event.clientY}px`;

        document.body.appendChild(particle);

        activeParticles++;

        particle.addEventListener("animationend", () => {
            particle.remove();
            activeParticles--;
        }, { once: true });

    }, { passive: true });

})();
