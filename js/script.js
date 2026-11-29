(() => {
  "use strict";

  const btn = document.getElementById("menuBtn");
  const drawer = document.getElementById("drawer");

  if (!btn || !drawer) return;

  btn.setAttribute("aria-expanded", "false");

  const menuLinks = Array.from(drawer.querySelectorAll('a[href^="#"]'));
  const sections = [
    { id: "inicio", element: document.getElementById("inicio") },
    { id: "inicio", element: document.querySelector(".trust") },
    { id: "productos", element: document.getElementById("productos") },
    { id: "pagos", element: document.getElementById("pagos") },
    { id: "contactar", element: document.getElementById("contactar") }
  ].filter(section => section.element);
  let scrollFrame = 0;

  function closeDrawer() {
    drawer.classList.remove("show");
    btn.classList.remove("open");
    btn.setAttribute("aria-expanded", "false");
  }

  function setActiveLink(id) {
    menuLinks.forEach(link => {
      if (link.hash === `#${id}`) {
        link.setAttribute("aria-current", "location");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  function updateScrollLocation() {
    scrollFrame = 0;

    const hash = window.location.hash;

    if (hash.startsWith("#f=")) return;

    if (hash.startsWith("#producto/")) {
      setActiveLink("productos");
      return;
    }

    const headerHeight = document.querySelector(".header")?.offsetHeight || 0;
    const marker = window.scrollY + headerHeight +
      Math.min(window.innerHeight * 0.3, 240);
    let activeId = sections[0]?.id;

    sections.forEach(section => {
      const top = section.element.getBoundingClientRect().top + window.scrollY;
      if (top <= marker) activeId = section.id;
    });

    if (!activeId) return;

    setActiveLink(activeId);
    if (window.location.hash !== `#${activeId}`) {
      const url = new URL(window.location.href);
      url.hash = activeId;
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`
      );
    }
  }

  function scheduleScrollLocationUpdate() {
    if (!scrollFrame) {
      scrollFrame = window.requestAnimationFrame(updateScrollLocation);
    }
  }

  function toggleDrawer() {
    const isOpen = drawer.classList.toggle("show");

    btn.classList.toggle("open", isOpen);
    btn.setAttribute("aria-expanded", String(isOpen));
  }

  btn.addEventListener("click", toggleDrawer);

  drawer.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
      setActiveLink(link.hash.slice(1));
      closeDrawer();
    });
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && drawer.classList.contains("show")) {
      closeDrawer();
    }
  });

  window.addEventListener("scroll", scheduleScrollLocationUpdate, {
    passive: true
  });
  document.addEventListener("scroll", scheduleScrollLocationUpdate, {
    passive: true,
    capture: true
  });
  window.addEventListener("scrollend", scheduleScrollLocationUpdate, {
    passive: true
  });
  window.addEventListener("touchend", scheduleScrollLocationUpdate, {
    passive: true
  });
  window.addEventListener("resize", scheduleScrollLocationUpdate);
  window.addEventListener("hashchange", scheduleScrollLocationUpdate);
  window.addEventListener("popstate", scheduleScrollLocationUpdate);
  window.addEventListener("pageshow", scheduleScrollLocationUpdate);
  window.visualViewport?.addEventListener(
    "resize",
    scheduleScrollLocationUpdate,
    { passive: true }
  );
  updateScrollLocation();

})();
