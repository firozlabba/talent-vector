
// =====================================================
// TALENT VECTOR — FUTURISTIC HOMEPAGE ENGINE
// Medium particles | 3D mouse interaction
// Existing homepage functionality preserved
// =====================================================


// =========================
// RESUME UPLOAD FUNCTION
// Keep this function globally accessible
// =========================

function uploadResume() {
    const resumeInput = document.getElementById("resumeInput");

    if (resumeInput) {
        resumeInput.click();
    }
}


// =========================
// HOMEPAGE INITIALIZATION
// =========================

document.addEventListener("DOMContentLoaded", function () {

    const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    const isTouchDevice = window.matchMedia(
        "(hover: none), (pointer: coarse)"
    ).matches;


    // =================================================
    // 1. FUTURISTIC PARTICLE NETWORK
    // =================================================

    function createParticleNetwork() {

        if (reduceMotion) return;

        const hero = document.querySelector(".hero");

        if (!hero) return;

        const canvas = document.createElement("canvas");

        canvas.id = "tv-particle-canvas";
        canvas.setAttribute("aria-hidden", "true");

        hero.insertBefore(canvas, hero.firstChild);

        const ctx = canvas.getContext("2d");

        if (!ctx) {
            canvas.remove();
            return;
        }

        let width = 0;
        let height = 0;
        let particles = [];
        let animationFrame = null;
        let heroVisible = true;

        const mouse = {
            x: null,
            y: null,
            radius: 145
        };

        const particleCount = window.innerWidth <= 760 ? 30 : 58;
        const connectionDistance = 135;

        function resizeCanvas() {

            const rect = hero.getBoundingClientRect();

            width = rect.width;
            height = rect.height;

            const dpr = Math.min(
                window.devicePixelRatio || 1,
                1.5
            );

            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);

            canvas.style.width = width + "px";
            canvas.style.height = height + "px";

            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            particles = [];

            for (let i = 0; i < particleCount; i++) {

                particles.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    vx: (Math.random() - .5) * .35,
                    vy: (Math.random() - .5) * .35,
                    radius: Math.random() * 1.5 + .7,
                    alpha: Math.random() * .45 + .25
                });

            }
        }

        function drawParticles() {

            if (!heroVisible || document.hidden) {
                animationFrame = null;
                return;
            }

            ctx.clearRect(0, 0, width, height);

            // Move and draw particles
            particles.forEach(function (particle) {

                particle.x += particle.vx;
                particle.y += particle.vy;

                if (particle.x < 0 || particle.x > width) {
                    particle.vx *= -1;
                }

                if (particle.y < 0 || particle.y > height) {
                    particle.vy *= -1;
                }

                // Gentle mouse attraction / repulsion
                if (mouse.x !== null && mouse.y !== null) {

                    const dx = mouse.x - particle.x;
                    const dy = mouse.y - particle.y;

                    const distance = Math.sqrt(dx * dx + dy * dy);

                    if (distance < mouse.radius && distance > 0) {

                        const force = (mouse.radius - distance) / mouse.radius;

                        particle.x -= (dx / distance) * force * .25;
                        particle.y -= (dy / distance) * force * .25;
                    }
                }

                ctx.beginPath();

                ctx.arc(
                    particle.x,
                    particle.y,
                    particle.radius,
                    0,
                    Math.PI * 2
                );

                ctx.fillStyle =
                    "rgba(56,189,248," + particle.alpha + ")";

                ctx.fill();
            });

            // Connect nearby particles
            for (let i = 0; i < particles.length; i++) {

                for (let j = i + 1; j < particles.length; j++) {

                    const a = particles[i];
                    const b = particles[j];

                    const dx = a.x - b.x;
                    const dy = a.y - b.y;

                    const distance = Math.sqrt(dx * dx + dy * dy);

                    if (distance < connectionDistance) {

                        const opacity =
                            (1 - distance / connectionDistance) * .17;

                        ctx.beginPath();

                        ctx.moveTo(a.x, a.y);
                        ctx.lineTo(b.x, b.y);

                        ctx.strokeStyle =
                            "rgba(56,189,248," + opacity + ")";

                        ctx.lineWidth = .7;
                        ctx.stroke();
                    }
                }
            }

            animationFrame = requestAnimationFrame(drawParticles);
        }

        function startAnimation() {

            if (
                animationFrame === null &&
                heroVisible &&
                !document.hidden
            ) {
                animationFrame = requestAnimationFrame(drawParticles);
            }
        }

        function stopAnimation() {

            if (animationFrame !== null) {
                cancelAnimationFrame(animationFrame);
                animationFrame = null;
            }
        }

        if (!isTouchDevice) {

            hero.addEventListener("mousemove", function (event) {

                const rect = canvas.getBoundingClientRect();

                mouse.x = event.clientX - rect.left;
                mouse.y = event.clientY - rect.top;

            }, { passive: true });

        }

        hero.addEventListener("mouseleave", function () {
            mouse.x = null;
            mouse.y = null;
        });

        document.addEventListener("visibilitychange", function () {

            if (document.hidden) {
                stopAnimation();
            } else {
                startAnimation();
            }

        });

        if ("IntersectionObserver" in window) {

            const particleObserver = new IntersectionObserver(
                function (entries) {

                    heroVisible = entries[0].isIntersecting;

                    if (heroVisible) {
                        startAnimation();
                    } else {
                        stopAnimation();
                    }

                },
                { threshold: 0.01 }
            );

            particleObserver.observe(hero);

        }

        let resizeTimeout;

        window.addEventListener("resize", function () {

            clearTimeout(resizeTimeout);

            resizeTimeout = setTimeout(function () {
                resizeCanvas();
                startAnimation();
            }, 180);

        }, { passive: true });

        resizeCanvas();
        startAnimation();
    }

    createParticleNetwork();


    // =================================================
    // 2. 3D RESUME CARD MOUSE INTERACTION
    // =================================================

    function setupResumeTilt() {

        if (reduceMotion || isTouchDevice) return;

        const resumeArea = document.querySelector(".resume-area");
        const resumeCard = document.querySelector(".resume-card");

        if (!resumeArea || !resumeCard) return;

        resumeArea.addEventListener("mousemove", function (event) {

            const rect = resumeArea.getBoundingClientRect();

            const x = (event.clientX - rect.left) / rect.width;
            const y = (event.clientY - rect.top) / rect.height;

            const rotateX = (0.5 - y) * 9;
            const rotateY = (x - 0.5) * 12;

            resumeCard.style.setProperty(
                "--tv-tilt-x",
                rotateX.toFixed(2) + "deg"
            );

            resumeCard.style.setProperty(
                "--tv-tilt-y",
                rotateY.toFixed(2) + "deg"
            );

        }, { passive: true });

        resumeArea.addEventListener("mouseleave", function () {

            resumeCard.style.setProperty("--tv-tilt-x", "0deg");
            resumeCard.style.setProperty("--tv-tilt-y", "0deg");

        });
    }

    setupResumeTilt();


    // =================================================
    // 3. SCROLL REVEAL ANIMATIONS
    // =================================================

    const revealSelectors = [
        ".about-content",
        ".about-visual",
        ".premium-heading",
        ".premium-feature-card",
        ".process-step",
        ".recruiter-visual",
        ".recruiter-content",
        ".contact-heading",
        ".contact-card",
        ".stat",
        ".quote",
        ".footer-logo",
        ".start"
    ];

    const revealElements = document.querySelectorAll(
        revealSelectors.join(",")
    );

    if (!reduceMotion && "IntersectionObserver" in window) {

        const revealObserver = new IntersectionObserver(
            function (entries, observer) {

                entries.forEach(function (entry) {

                    if (entry.isIntersecting) {

                        entry.target.classList.add("tv-visible");

                        observer.unobserve(entry.target);
                    }

                });

            },
            {
                threshold: .12,
                rootMargin: "0px 0px -35px 0px"
            }
        );

        revealElements.forEach(function (element, index) {

            element.classList.add("tv-reveal");

            if (
                element.matches(
                    ".premium-feature-card, .contact-card, .process-step"
                )
            ) {

                element.style.transitionDelay =
                    (index % 4) * 80 + "ms";
            }

            revealObserver.observe(element);

        });

    }


    // =================================================
    // 4. STATISTICS COUNTER ANIMATION
    // =================================================

    const statNumbers = document.querySelectorAll(".stat h2");

    function animateStat(element) {

        if (element.dataset.animated === "true") return;

        element.dataset.animated = "true";

        const originalText = element.textContent.trim();

        const numberMatch = originalText.match(/[\d,]+/);

        if (!numberMatch) return;

        const target = parseInt(
            numberMatch[0].replace(/,/g, ""),
            10
        );

        const suffix = originalText.replace(
            numberMatch[0],
            ""
        );

        if (reduceMotion) {
            return;
        }

        const duration = 2000;
        const startTime = performance.now();

        function updateCounter(currentTime) {

            const progress = Math.min(
                (currentTime - startTime) / duration,
                1
            );

            const eased = 1 - Math.pow(1 - progress, 4);

            const current = Math.round(target * eased);

            element.textContent =
                current.toLocaleString() + suffix;

            if (progress < 1) {

                requestAnimationFrame(updateCounter);

            } else {

                element.textContent =
                    target.toLocaleString() + suffix;
            }
        }

        requestAnimationFrame(updateCounter);
    }

    if ("IntersectionObserver" in window) {

        const statsObserver = new IntersectionObserver(
            function (entries, observer) {

                entries.forEach(function (entry) {

                    if (entry.isIntersecting) {

                        animateStat(entry.target);

                        observer.unobserve(entry.target);
                    }

                });

            },
            { threshold: .5 }
        );

        statNumbers.forEach(function (element) {

            if (reduceMotion) {
                element.dataset.animated = "true";
            } else {
                statsObserver.observe(element);
            }

        });

    } else {

        statNumbers.forEach(animateStat);
    }


    // =================================================
    // 5. NAVBAR SCROLL EFFECT
    // =================================================

    const navbar = document.querySelector(".navbar");
    const backToTop = document.querySelector(".back-to-top");

    let scrollPending = false;

    function updateScrollUI() {

        const scrollPosition = window.scrollY;

        if (navbar) {

            navbar.classList.toggle(
                "tv-scrolled",
                scrollPosition > 30
            );
        }

        if (backToTop) {

            backToTop.classList.toggle(
                "tv-show",
                scrollPosition > 400
            );
        }

        scrollPending = false;
    }

    window.addEventListener("scroll", function () {

        if (!scrollPending) {

            requestAnimationFrame(updateScrollUI);

            scrollPending = true;
        }

    }, { passive: true });

    updateScrollUI();


    // =================================================
    // 6. BACK TO TOP BUTTON
    // =================================================

    if (backToTop) {

        backToTop.addEventListener("click", function (event) {

            event.preventDefault();

            window.scrollTo({
                top: 0,
                behavior: reduceMotion ? "auto" : "smooth"
            });

        });
    }


    // =================================================
    // 7. ACTIVE NAVIGATION LINK
    // =================================================

    const navLinks = document.querySelectorAll(
        '.navbar nav a[href^="#"]'
    );

    const sections = document.querySelectorAll(
        "section[id]"
    );

    if ("IntersectionObserver" in window && navLinks.length) {

        const sectionObserver = new IntersectionObserver(
            function (entries) {

                entries.forEach(function (entry) {

                    if (entry.isIntersecting) {

                        const currentId = entry.target.id;

                        navLinks.forEach(function (link) {

                            const active =
                                link.getAttribute("href") === "#" + currentId;

                            link.classList.toggle("active", active);

                        });
                    }

                });

            },
            {
                rootMargin: "-30% 0px -60% 0px"
            }
        );

        sections.forEach(function (section) {
            sectionObserver.observe(section);
        });
    }

});

/* =========================================================
   TALENT VECTOR — LIGHTWEIGHT HOMEPAGE INTERACTIONS
   No cursor trail, no magnetic movement, no repeated card transforms.
========================================================= */

(() => {
    "use strict";

    const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    /* 1. Thin scroll progress indicator */
    const progressTrack = document.createElement("div");
    progressTrack.className = "tv-scroll-progress";
    progressTrack.setAttribute("aria-hidden", "true");

    const progressFill = document.createElement("span");
    progressTrack.appendChild(progressFill);
    document.body.prepend(progressTrack);

    let progressFramePending = false;

    function updatePageProgress() {
        const scrollableHeight =
            document.documentElement.scrollHeight - window.innerHeight;

        const progress = scrollableHeight > 0
            ? Math.min(window.scrollY / scrollableHeight, 1)
            : 0;

        progressFill.style.transform = `scaleX(${progress})`;
        progressFramePending = false;
    }

    window.addEventListener("scroll", () => {
        if (progressFramePending) return;
        progressFramePending = true;
        window.requestAnimationFrame(updatePageProgress);
    }, { passive: true });

    window.addEventListener("resize", updatePageProgress, { passive: true });
    updatePageProgress();

    /* 2. Animate the How It Works timeline once it enters view */
    const processWrapper = document.querySelector(".process-wrapper");

    if (processWrapper) {
        if (reduceMotion || !("IntersectionObserver" in window)) {
            processWrapper.classList.add("tv-process-active");
        } else {
            const processObserver = new IntersectionObserver((entries, observer) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;
                    entry.target.classList.add("tv-process-active");
                    observer.unobserve(entry.target);
                });
            }, { threshold: 0.25 });

            processObserver.observe(processWrapper);
        }
    }

    /* 3. Small press ripple for primary interactive controls */
    if (!reduceMotion) {
        const rippleSelector = [
            ".primary-btn",
            ".secondary-btn",
            ".register-btn",
            ".login-btn",
            ".recruiter-btn",
            ".start button",
            ".premium-feature-card > a",
            ".back-to-top"
        ].join(",");

        document.addEventListener("pointerdown", (event) => {
            const control = event.target.closest(rippleSelector);
            if (!control || control.matches(":disabled")) return;

            const rect = control.getBoundingClientRect();
            const diameter = Math.max(rect.width, rect.height) * 2.2;
            const ripple = document.createElement("span");

            ripple.className = "tv-ripple";
            ripple.style.width = `${diameter}px`;
            ripple.style.height = `${diameter}px`;
            ripple.style.left = `${event.clientX - rect.left - diameter / 2}px`;
            ripple.style.top = `${event.clientY - rect.top - diameter / 2}px`;

            control.appendChild(ripple);
            ripple.addEventListener("animationend", () => ripple.remove(), {
                once: true
            });
        }, { capture: true });
    }

    /* 4. Clear temporary animation elements when the tab is hidden */
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
            document.querySelectorAll(".tv-ripple").forEach((ripple) => {
                ripple.remove();
            });
        }
    });
})();

