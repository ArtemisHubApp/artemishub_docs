/* Artemis docs: revela seções da landing ao rolar a página */
(function () {
  var root = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !("IntersectionObserver" in window)) return;
  root.classList.add("art-js");
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
  function arm() {
    document.querySelectorAll(".art-reveal:not(.is-in)").forEach(function (el) { io.observe(el); });
  }
  if (document.readyState !== "loading") arm(); else document.addEventListener("DOMContentLoaded", arm);
  if (window.document$) window.document$.subscribe(arm);
})();

/* Artemis docs: a barra do navegador (theme-color) acompanha o tema escolhido no site */
(function () {
  function sync() {
    var cor = getComputedStyle(document.body).getPropertyValue("--md-default-bg-color").trim();
    if (!cor) return;
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (meta) {
      meta.removeAttribute("media");
      meta.setAttribute("content", cor);
    });
  }
  function arm() {
    sync();
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ["data-md-color-scheme"] });
  }
  if (document.readyState !== "loading") arm(); else document.addEventListener("DOMContentLoaded", arm);
})();
