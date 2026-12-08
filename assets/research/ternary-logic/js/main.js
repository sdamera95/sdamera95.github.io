// Mounts every interactive figure on the page.
// A figure is <figure class="rx-fig" data-rx="name"> with an empty
// <div class="rx-stage"> inside; the module ./name.js exports mount(stage).

for (const fig of document.querySelectorAll("figure[data-rx]")) {
  const stage = fig.querySelector(".rx-stage");
  import(`./${fig.dataset.rx}.js`)
    .then((m) => {
      stage.replaceChildren();
      m.mount(stage, fig);
    })
    .catch(() => {
      stage.replaceChildren(Object.assign(document.createElement("p"), { className: "rx-failed", textContent: "This figure could not be loaded." }));
    });
}

// The figure at the top of the page is wider than the text column. It is
// centred on the window, and the table-of-contents sidebar starts below it.
for (const hero of document.querySelectorAll("figure.rx-hero")) {
  const place = () => {
    const win = document.documentElement.clientWidth;
    const w = Math.min(1180, win - 32);
    hero.style.width = `${w}px`;
    hero.style.marginLeft = "0px";
    hero.style.marginLeft = `${(win - w) / 2 - hero.getBoundingClientRect().left}px`;
    const toc = document.getElementById("toc-sidebar");
    if (!toc) return;
    toc.style.marginTop = "0px";
    const beside = toc.getBoundingClientRect().right <= hero.parentElement.getBoundingClientRect().left + 1;
    if (beside) toc.style.marginTop = `${Math.max(0, hero.getBoundingClientRect().bottom - toc.getBoundingClientRect().top + 24)}px`;
  };
  new ResizeObserver(place).observe(hero);
  addEventListener("resize", place);
  place();
}

