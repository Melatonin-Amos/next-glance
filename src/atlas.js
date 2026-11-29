/* The atlas UI works offline with stills. The 3D engine is loaded only on this page. */
(function () {
  "use strict";
  const data = window.RethinkAtlasData;
  const modelFiles = ["assets/atlas/brain-mesh.js", "assets/atlas/atlas-engine.js"];
  const scripts = new Map();
  const regionKeys = Object.keys(data.regions);
  const motion = () => window.RethinkMotion?.allowed() ?? false;

  function loadScript(url) {
    if (!scripts.has(url)) {
      const promise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = url;
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      }).catch((error) => {
        scripts.delete(url);
        throw error;
      });
      scripts.set(url, promise);
    }
    return scripts.get(url);
  }

  function doi(title, id) {
    return `<a href="https://doi.org/${id}" target="_blank" rel="noopener noreferrer">${title}</a>`;
  }

  function view(icon, escape) {
    return `<div data-atlas class="science-space">
      <section class="atlas" aria-labelledby="atlas-title">
        <div class="atlas-top">
          <div><p class="atlas-kicker">${icon("layers")} 互动脑区图</p><h2 id="atlas-title">一次重评涉及哪些脑区？</h2></div>
          <button type="button" class="atlas-play" data-play aria-pressed="false"><span aria-hidden="true" data-play-glyph>▷</span><span data-play-text>播放讲解</span></button>
        </div>
        <div class="atlas-tabs" role="tablist" aria-label="重评加工">
          ${data.stages.map((stage, index) => `<button type="button" role="tab" id="atlas-tab-${index}" aria-controls="atlas-panel" aria-selected="${index === 0}" tabindex="${index === 0 ? 0 : -1}" data-stage-select="${index}"><span>${index + 1}</span>${stage.label}</button>`).join("")}
        </div>
        <div class="atlas-progress" aria-hidden="true" hidden><div></div></div>
        <div id="atlas-panel" class="atlas-panel" role="tabpanel" aria-labelledby="atlas-tab-0">
          <div class="atlas-map" data-map data-mode="static" data-tone="blue">
            <div class="atlas-map-tools">
              <p>左半球 <span aria-hidden="true">·</span> <span data-view-label>皮层表面</span></p>
              <div class="atlas-switch" role="group" aria-label="脑图视角">
                <button type="button" data-brain-view="surface" aria-pressed="true">侧面</button>
                <button type="button" data-brain-view="deep" aria-pressed="false">深部</button>
              </div>
            </div>
            <div class="brain-frame" data-frame>
              <img class="brain-still" src="assets/atlas/brain-surface.webp" data-fallback alt="" width="686" height="396">
              <div class="brain-canvas" data-canvas aria-hidden="true"></div>
              <svg class="atlas-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path class="atlas-line-base" d="" vector-effect="non-scaling-stroke"/>
                <path class="atlas-line-flow" d="" vector-effect="non-scaling-stroke" pathLength="100"/>
              </svg>
              ${regionKeys.map((key) => `<button type="button" class="brain-pin" data-region="${key}" aria-pressed="false" hidden>
                <span class="pin-dot" aria-hidden="true"></span><span class="pin-label">${data.regions[key].name}</span></button>`).join("")}
            </div>
            <div class="atlas-map-foot"><span><i></i>脑区位置示意 <em data-drag hidden> · 可拖动</em></span><button type="button" class="atlas-reset" data-reset-view hidden>${icon("history")}复位</button></div>
          </div>
          <article class="atlas-story" aria-live="polite" aria-atomic="true">
            <h3 data-story-title>${data.stages[0].title}</h3>
            <blockquote data-story-example>${data.stages[0].example}</blockquote>
            <p data-story-explains>${data.stages[0].explains}</p>
            <p class="atlas-bridge"><span>界面怎么用</span><span data-story-interface>${data.stages[0].interface}</span></p>
            <div class="atlas-region-list" data-story-regions aria-label="本步所示脑区"></div>
            <details class="atlas-evidence" open>
              <summary>读这一步的研究依据</summary>
              <p data-story-evidence>${data.stages[0].evidence}</p>
              <div data-story-sources></div>
            </details>
          </article>
        </div>
        <div class="atlas-bottom"><p><span data-region-detail>点图上的标记，可以查看该区域的位置与作用。</span></p>
          <p>图示为教学定位。连线表示共同讨论的加工关系，实际过程可以重叠。 <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html" target="_blank" rel="noopener noreferrer">BodyParts3D, © The Database Center for Life Science · CC BY 4.0</a></p>
        </div>
      </section>
      <section class="panel signal-panel" aria-labelledby="signal-title">
        <div class="evidence-heading"><div><h2 id="signal-title">压力和工作记忆</h2><p class="subtle">切换受体，沿图查看动物实验里的信息保持与空间调谐。</p></div>
          <div class="signal-tabs" role="group" aria-label="选择受体">${data.signals.map((signal, index) => `<button type="button" data-signal="${index}" aria-pressed="${index === 0}">${signal.label}</button>`).join("")}</div>
        </div>
        <div data-signal-body></div>
      </section>
      <section class="panel research-panel" aria-labelledby="research-title">
        <div class="evidence-heading"><div><h2 id="research-title">看看论文原图</h2><p class="subtle">两张图各有自己的任务和对照。解读时先看比较的是哪两个条件。</p></div></div>
        <div class="research-grid">
          ${data.figures.map((figure) => `<article class="research-card">
            <button type="button" class="research-image" data-figure="${figure.id}" aria-label="放大${figure.label}">
              <img loading="lazy" src="${figure.file}" alt="${escape(figure.alt)}">
              <span aria-hidden="true">⤢</span>
            </button>
            <div class="research-copy"><p class="subtle">${figure.year}</p><h3>${figure.label}</h3>
              <p>${figure.reading}</p><div class="research-credit">${doi(figure.source, figure.doi)}<span>${figure.license}</span></div>
            </div>
          </article>`).join("")}
        </div>
      </section>
      <dialog class="modal research-modal" aria-labelledby="figure-modal-title" data-figure-modal>
        <div class="modal-content">
          <header class="modal-head"><h2 id="figure-modal-title"></h2><button type="button" class="icon-button" aria-label="关闭原图" data-close-figure>${icon("close")}</button></header>
          <img data-modal-image alt=""><p data-modal-reading></p><div data-modal-credit class="research-credit"></div>
        </div>
      </dialog>
    </div>`;
  }

  function signalView(signalIndex, selectedPoint) {
    const current = data.signals[signalIndex];
    const doses = data.signals[1].doses;
    const dots = [[48,83],[156,38],[265,83]];
    const graph = signalIndex === 1 ? `<div class="dose-diagram">
      <svg viewBox="0 0 314 136" role="img" aria-label="D1 受体刺激程度与空间调谐的倒 U 型关系示意">
        <path d="M29 16V104H288" class="dose-axis"/>
        <path d="M48 83C95 83 100 38 156 38C208 38 221 83 265 83" class="dose-trace"/>
        ${dots.map(([x,y],i)=>`<circle class="dose-dot ${selectedPoint === i ? "active" : ""}" cx="${x}" cy="${y}" r="6"/>`).join("")}
        <text x="37" y="15">空间调谐</text><text x="286" y="123" text-anchor="end">刺激程度</text>
      </svg>
      <div class="dose-controls">${doses.map(([label],i)=>`<button type="button" data-signal-point="${i}" aria-pressed="${selectedPoint === i}">${label}</button>`).join("")}</div>
      <p class="signal-point-copy" aria-live="polite">${doses[selectedPoint][1]}</p></div>` : "";
    const flow = signalIndex === 0 ? `<div class="signal-flow">${current.steps.map((label, i) => `<button type="button" data-signal-point="${i}" aria-pressed="${selectedPoint === i}"><span>${i+1}</span>${label}</button>`).join("")}</div>
      <p class="signal-point-copy" aria-live="polite">${current.notes[selectedPoint]}</p>` : "";
    return `<div class="signal-content" data-signal-tone="${current.tone}"><h3>${current.title}</h3>${flow || graph}
      <div class="signal-note"><p>${current.detail}</p>${doi(current.source, current.doi)}</div></div>`;
  }

  function mount(root) {
    if (!root) return () => {};
    const one = (selector) => root.querySelector(selector);
    const all = (selector) => [...root.querySelectorAll(selector)];
    const map = one("[data-map]");
    const frame = one("[data-frame]");
    const fallback = one("[data-fallback]");
    const wave = one(".atlas-line-flow");
    const paths = all(".atlas-lines path");
    const tabs = all("[data-stage-select]");
    const pins = all("[data-region]");
    const signalBody = one("[data-signal-body]");
    const controls = all("[data-brain-view]");
    const playButton = one("[data-play]");
    const progress = one(".atlas-progress");
    const figureDialog = one("[data-figure-modal]");
    const reset = one("[data-reset-view]");
    const pointers = new AbortController();
    let disposed = false;
    let index = 0;
    let cameraView = "surface";
    let focusRegion = "";
    let renderer;
    let signal = 0;
    let signalPoint = 0;
    let timer;
    let barAnimation;
    let playing = false;

    function paintPins(points) {
      const here = data.stages[index];
      const assetWidth = 686;
      const assetHeight = 396;
      const width = frame.clientWidth || assetWidth;
      const height = frame.clientHeight || assetHeight;
      const fit = Math.min(width / assetWidth, height / assetHeight);
      const spots = {};
      for (const pin of pins) {
        const key = pin.dataset.region;
        const [x, y] = points?.[key] || data.regions[key][cameraView].map((percent, axis) => {
          const ratio = axis ? assetHeight * fit / height : assetWidth * fit / width;
          return 50 + (percent - 50) * ratio;
        });
        const bounded = [Math.max(12, Math.min(88, x)), Math.max(15, Math.min(87, y))];
        spots[key] = bounded;
        pin.style.left = bounded[0] + "%";
        pin.style.top = bounded[1] + "%";
        pin.dataset.side = x > 52 ? "right" : "left";
      }
      if (here.regions.length < 2) {
        paths.forEach((line) => line.setAttribute("d", ""));
        return;
      }
      const [a, b] = here.regions.map((key) => spots[key]);
      const midY = Math.max(6, Math.min(a[1], b[1]) - 11);
      const path = "M " + a.join(" ") + " Q " + ((a[0] + b[0]) / 2) + " " + midY + " " + b.join(" ");
      paths.forEach((line) => line.setAttribute("d", path));
    }

    function changeView(which, sceneFocus = focusRegion) {
      cameraView = which;
      map.dataset.view = which;
      controls.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.brainView === which)));
      one("[data-view-label]").textContent = which === "deep" ? "深部结构" : "皮层表面";
      fallback.src = "assets/atlas/brain-" + which + ".webp";
      renderer?.present({ view: which, regions: data.stages[index].regions, focus: sceneFocus, animate: motion() });
      if (!renderer) paintPins();
    }

    function chooseRegion(key) {
      if (!data.stages[index].regions.includes(key)) return;
      if (focusRegion === key) focusRegion = "";
      else focusRegion = key;
      for (const pin of all("[data-region], [data-story-region]")) {
        pin.setAttribute("aria-pressed", String((pin.dataset.region || pin.dataset.storyRegion) === focusRegion));
      }
      const region = data.regions[focusRegion];
      one("[data-region-detail]").textContent = region ? region.name + "（" + region.code + "） · " + region.detail
        : "点图上的标记，可以查看该区域的位置与作用。";
      if (focusRegion === "amy") changeView("deep");
      else renderer?.present({ view: cameraView, regions: data.stages[index].regions, focus: focusRegion, animate: motion() });
    }

    function selectStage(next, focus = false) {
      index = next;
      focusRegion = "";
      const here = data.stages[index];
      map.dataset.tone = here.color;
      one("#atlas-panel").setAttribute("aria-labelledby", "atlas-tab-" + index);
      for (const [n, tab] of tabs.entries()) {
        const active = n === index;
        tab.setAttribute("aria-selected", String(active));
        tab.tabIndex = active ? 0 : -1;
        if (active && focus) tab.focus();
      }
      for (const pin of pins) {
        pin.hidden = !here.regions.includes(pin.dataset.region);
        pin.setAttribute("aria-pressed", "false");
      }
      const story = one(".atlas-story");
      for (const key of ["title","example","explains","interface","evidence"]) one("[data-story-" + key + "]").textContent = here[key];
      one("[data-story-sources]").innerHTML = here.refs.map(([title,id]) => doi(title,id)).join("");
      one("[data-story-regions]").replaceChildren(...here.regions.map((key) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.storyRegion = key;
        button.setAttribute("aria-pressed", "false");
        button.textContent = data.regions[key].name + " " + data.regions[key].code;
        return button;
      }));
      one("[data-region-detail]").textContent = "点图上的标记，可以查看该区域的位置与作用。";
      if (motion() && story.animate) {
        story.animate([{ opacity: .64, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }],
          { duration: 330, easing: "cubic-bezier(.2,.8,.2,1)" });
        wave.animate([{ strokeDashoffset: 100, opacity: .3 }, { strokeDashoffset: 0, opacity: 1 }],
          { duration: 1020, easing: "cubic-bezier(.23,.65,.35,1)" });
      }
      changeView(here.view);
    }

    function stop() {
      clearTimeout(timer);
      barAnimation?.cancel();
      progress.hidden = true;
      playing = false;
      playButton.setAttribute("aria-pressed", "false");
      one("[data-play-text]").textContent = "播放讲解";
      one("[data-play-glyph]").textContent = "▷";
    }

    function playStage() {
      const duration = 6200;
      if (motion() && progress.firstElementChild.animate) {
        progress.hidden = false;
        barAnimation?.cancel();
        barAnimation = progress.firstElementChild.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
          { duration, fill: "forwards" });
      }
      timer = setTimeout(() => {
        if (!playing || disposed) return;
        if (index >= data.stages.length - 1) stop();
        else {
          selectStage(index + 1);
          playStage();
        }
      }, duration);
    }

    function togglePlay() {
      if (playing) return stop();
      if (index === data.stages.length - 1) selectStage(0);
      playing = true;
      playButton.setAttribute("aria-pressed", "true");
      one("[data-play-text]").textContent = "暂停讲解";
      one("[data-play-glyph]").textContent = "Ⅱ";
      playStage();
    }

    function updateSignal(focusPoint = false) {
      all("[data-signal]").forEach((button, i) => button.setAttribute("aria-pressed", String(i === signal)));
      signalBody.innerHTML = signalView(signal, signalPoint);
      if (focusPoint) one("[data-signal-point='" + signalPoint + "']")?.focus({ preventScroll: true });
    }

    root.addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      const dataset = button.dataset;
      if (Object.hasOwn(dataset, "stageSelect")) {
        stop();
        selectStage(Number(dataset.stageSelect));
      } else if (dataset.brainView) {
        stop();
        changeView(dataset.brainView);
      } else if (dataset.region || dataset.storyRegion) {
        stop();
        chooseRegion(dataset.region || dataset.storyRegion);
      } else if (button === playButton) togglePlay();
      else if (button === reset) renderer?.reset(motion());
      else if (Object.hasOwn(dataset, "signal")) {
        signal = Number(dataset.signal);
        signalPoint = signal === 0 ? 0 : 1;
        updateSignal();
      } else if (Object.hasOwn(dataset, "signalPoint")) {
        signalPoint = Number(dataset.signalPoint);
        updateSignal(true);
      } else if (dataset.figure) {
        const figure = data.figures.find((item) => item.id === dataset.figure);
        if (!figure) return;
        one("#figure-modal-title").textContent = figure.label;
        const image = one("[data-modal-image]");
        image.src = figure.file;
        image.alt = figure.alt;
        one("[data-modal-reading]").textContent = figure.reading;
        one("[data-modal-credit]").innerHTML = doi(figure.source, figure.doi) + "<span>" + figure.license + "</span>";
        figureDialog.showModal();
      } else if (Object.hasOwn(dataset, "closeFigure")) figureDialog.close();
    }, { signal: pointers.signal });
    root.addEventListener("keydown", (event) => {
      if (!Object.hasOwn(event.target.dataset, "stageSelect")) return;
      const n = tabs.length;
      const navigation = { ArrowLeft: (index + n - 1) % n, ArrowRight: (index + 1) % n, Home: 0, End: n - 1 };
      if (!Object.hasOwn(navigation, event.key)) return;
      event.preventDefault();
      stop();
      selectStage(navigation[event.key], true);
    }, { signal: pointers.signal });
    const vision = new MutationObserver(() => {
      if (!motion() && playing) stop();
      changeView(cameraView);
    });
    vision.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }, { signal: pointers.signal });
    const stillResize = new ResizeObserver(() => { if (!renderer) paintPins(); });
    stillResize.observe(frame);
    updateSignal();
    selectStage(0);
    void Promise.all(modelFiles.map(loadScript)).then(() => {
      if (disposed || !window.RethinkAtlas3D) return;
      renderer = window.RethinkAtlas3D.create({
        target: one("[data-canvas]"), frame, onProject: paintPins,
        onFallback: () => {
          renderer = null;
          map.dataset.mode = "static";
          reset.hidden = true;
          one("[data-drag]").hidden = true;
          paintPins();
        }
      });
      if (!renderer) return;
      map.dataset.mode = "webgl";
      reset.hidden = false;
      one("[data-drag]").hidden = false;
      changeView(cameraView);
    }).catch(() => { /* Still images and all educational controls remain usable. */ });
    return () => {
      disposed = true;
      stop();
      vision.disconnect();
      stillResize.disconnect();
      pointers.abort();
      renderer?.dispose();
      if (figureDialog.open) figureDialog.close();
    };
  }

  window.RethinkAtlas = { view, mount };
})();
