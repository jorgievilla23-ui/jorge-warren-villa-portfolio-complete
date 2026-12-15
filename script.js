// Jorge Warren Villa — small, plain interactions.
document.addEventListener("DOMContentLoaded", () => {
  const root = document.documentElement;
  const body = document.body;

  // Motto entrance (the only automatic animation on the page)
  requestAnimationFrame(() => requestAnimationFrame(() => body.classList.add("loaded")));

  // Light / dark mode
  const toggle = document.querySelector(".theme-toggle");
  const sync = () => {
    const dark = root.classList.contains("dark");
    toggle.setAttribute("aria-pressed", String(dark));
    toggle.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  };
  sync();
  toggle.addEventListener("click", () => {
    const dark = !root.classList.contains("dark");
    root.classList.toggle("dark", dark);
    try { localStorage.setItem("jorge-theme-v2", dark ? "dark" : "light"); } catch (e) {}
    sync();
  });

  // Header background after scrolling
  const nav = document.querySelector(".nav");
  const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 10);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  // Mobile menu
  const menuBtn = document.querySelector(".menu-toggle");
  const links = document.querySelector(".nav-links");
  const setMenu = (open) => {
    links.classList.toggle("open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.textContent = open ? "Close" : "Menu";
    menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  };
  menuBtn.addEventListener("click", () => setMenu(!links.classList.contains("open")));
  links.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setMenu(false)));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });

  // Underline the nav link for the section on screen
  const navLinks = [...links.querySelectorAll("a")];
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === `#${entry.target.id}`));
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  document.querySelectorAll("main section[id]").forEach((s) => observer.observe(s));

  // Film player
  const player = document.querySelector("[data-player]");
  const video = document.getElementById("film-video");
  const play = () => { video.controls = true; video.play().catch(() => {}); };
  player.querySelector(".play").addEventListener("click", play);
  video.addEventListener("play", () => player.classList.add("playing"));
  video.addEventListener("ended", () => {
    player.classList.remove("playing");
    video.controls = false;
    video.load();
  });
  document.querySelectorAll("[data-seek]").forEach((btn) => {
    btn.setAttribute("aria-label", `Play from ${btn.querySelector("span").textContent}`);
    btn.addEventListener("click", () => {
      const t = Number(btn.dataset.seek);
      const go = () => { video.currentTime = t; play(); };
      if (video.readyState >= 1) go(); else video.addEventListener("loadedmetadata", go, { once: true });
      player.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  });

  document.getElementById("year").textContent = new Date().getFullYear();
});
