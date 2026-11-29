/* Rendering only. Every value from a card or model is escaped before insertion. */
(function () {
  "use strict";
  const D = window.RethinkDomain;
  const P = window.RethinkPrinciples;
  const iconPaths = {
    edit: "M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L9 17l-4 1 1-4z",
    archive: "M4 8h16v12H4z M3 4h18v4H3z M10 12h4",
    book: "M12 5v15 M12 6C8.7 3.5 5.4 3.5 2.5 5v14c3-1.5 6.2-1.5 9.5 1 3.3-2.5 6.5-2.5 9.5-1V5c-2.9-1.5-6.2-1.5-9.5 1z",
    settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M10 2h4l.7 2.5 2 .9 2.4-1 2.8 2.8-1 2.4.8 2 .3.1v.6l-2.6.7-.8 2 1 2.5-2.8 2.8-2.5-1-2 .8L14 22h-4l-.7-2.5-2-.8-2.5 1L2 16.9l1-2.5-.8-2L2 12v-.6l2.6-.7.8-2-1-2.4L7.2 3.5l2.4 1 .4-2.5z",
    shield: "M12 22s7-3 7-9V5l-7-3-7 3v8c0 6 7 9 7 9z M9 12l2 2 4-4",
    step: "M3 19h6v-5h6V8h6 M18 5l3 3-3 3",
    quote: "M10 10H5v5h5v-5zm9 0h-5v5h5v-5z M5 10c0-3 1-4 3-5 M14 10c0-3 1-4 3-5",
    branch: "M6 3v11m0 0a3 3 0 1 1 0 6 3 3 0 0 1 0-6z M6 12c0-4 6-5 11-5m0 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M7 12c4 2 6 4 10 4m0 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    arrow: "M4 12h15m-6-6 6 6-6 6",
    back: "M20 12H5m6-6-6 6 6 6",
    mic: "M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z M5 11v1a7 7 0 0 0 14 0v-1m-7 8v3m-3 0h6",
    file: "M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6m-6 4h6",
    people: "M10 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M3 19v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2 M17 4a3 3 0 0 1 0 6m2 3a3 3 0 0 1 2 3v2",
    message: "M4 4h16v12h-8l-5 4v-4H4z M8 9h8m-8 3h5",
    layers: "M12 2 2 8l10 6 10-6-10-6z M2 12l10 6 10-6 M2 16l10 6 10-6",
    check: "m5 12 4 4L19 6",
    plus: "M12 5v14M5 12h14",
    close: "m6 6 12 12M18 6 6 18",
    trash: "M3 6h18M8 6V3h8v3m-11 0 1 15h12l1-15 M10 10v7m4-7v7",
    spark: "M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10-6 0-10-4-10-10z",
    info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 11v6m0-10h.01",
    heart: "M20.8 4.6a5.4 5.4 0 0 0-7.6 0L12 5.8l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6l1.2 1.2L12 21l7.6-7.6 1.2-1.2a5.4 5.4 0 0 0 0-7.6z",
    search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z m5-2 4 4",
    download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
    upload: "M12 15V3m-5 5 5-5 5 5M4 16v5h16v-5",
    history: "M3 12a9 9 0 1 1 2.2 6 M3 5v7h7m2-5v6l4 2",
    external: "M13 4h7v7m0-7-9 9m6 0v7H4V7h7",
    folder: "M3 20V5h6l3 3h9v12H3z",
    bookmark: "M6 3h12v18l-6-4-6 4z"
  };
  const substitutions = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const t = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => substitutions[c]);
  const icon = (name) => iconPaths[name] ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${iconPaths[name]}"/></svg>` : "";
  const btn = (name, label, kind = "secondary", glyph = "", attrs = "") =>
    `<button type="button" class="button ${kind}" data-act="${name}" ${attrs}>${glyph ? icon(glyph) : ""}${t(label)}</button>`;
  const link = (name, label, glyph = "", attrs = "") =>
    `<button type="button" class="text-button" data-act="${name}" ${attrs}>${glyph ? icon(glyph) : ""}${t(label)}</button>`;
  const oneIcon = (name, label, glyph, attrs = "") =>
    `<button type="button" class="icon-button" data-act="${name}" aria-label="${t(label)}" title="${t(label)}" ${attrs}>${icon(glyph)}</button>`;
  const pill = (text, variant = "") => `<span class="pill ${variant}">${t(text)}</span>`;
  const notice = (message, kind = "", glyph = "info") => `<div class="notice ${kind}">${icon(glyph)}<p>${t(message)}</p></div>`;
  const errorSlot = (error) => `<div id="form-error" class="form-error" role="status" ${error ? "" : "hidden"}>${t(error)}</div>`;
  const formatDate = (date) => new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "short", day: "numeric" }).format(date);
  const sampleAttrs = (i) => `data-index="${i}"`;

  function scale(key, label, value) {
    return `<div class="scale"><label for="${key}"><span>${label}</span><output data-score="${key}">${value === null ? "未填" : value + " / 10"}</output></label>
      <input id="${key}" data-field="${key}" type="range" min="0" max="10" value="${value ?? 5}" aria-valuetext="${value === null ? "未填写，移动滑块可记录" : value + " 分"}">
      ${link("clear-scale", "不记录强度", "", `data-key="${key}"`)}</div>`;
  }

  function home(card, error, latest) {
    return `<section class="hero" aria-labelledby="hero-title">
      <div class="hero-copy">
        <p class="hero-kicker">${icon("step")}校园日常 · 认知重评</p>
        <h1 id="hero-title" data-stage-title tabindex="-1"><span>把一件事，</span><em>再看一步。</em></h1>
        <p>从一条反馈开始。核对发生的事，看看还能怎么理解，再决定要不要往前走一步。</p>
      </div>
      <div class="hero-art"><img src="assets/artwork/hero.webp" width="1440" height="960" alt="" fetchpriority="high"></div>
    </section>
    <div class="columns">
      <section class="panel" aria-labelledby="compose-title">
        <div class="panel-head"><div><h2 id="compose-title">刚刚发生了什么？</h2><p class="subtle" id="raw-guide">写下一件事。记得对方的原话，也可以一并写下。</p></div>${card.raw ? pill("草稿", "draft") : ""}</div>
        <form id="compose-form">
          <div class="editor">
            <label for="raw" class="sr-only">事件叙述</label>
            <textarea id="raw" data-field="raw" maxlength="${D.MAX_RAW}" aria-describedby="raw-guide raw-count" placeholder="例如：汇报结束后，老师说第三部分缺少例子。我回来之后还在想这件事……">${t(card.raw)}</textarea>
            <div class="editor-footer"><span>${icon("shield")}保存在此浏览器</span><span class="count" id="raw-count">${card.raw.length} / ${D.MAX_RAW}</span></div>
          </div>
          ${errorSlot(error)}
          <div class="form-actions"><button class="button primary" type="submit">开始复盘${icon("arrow")}</button><div class="button-set">${link("save-draft", "保存草稿", "bookmark")}<span class="keyboard"><kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>Enter</kbd></span></div></div>
          <div class="examples"><span class="micro-label">试一个示例</span><div class="chip-row">
            ${D.examples.map((item, i) => `<button type="button" class="chip" data-act="example" ${sampleAttrs(i)}>${icon(item.icon)}${item.label}</button>`).join("")}
          </div></div>
          <details class="optional" ${card.emotion || card.intensity !== null ? "open" : ""}>
            <summary>记录感受或场景（选填）</summary>
            <div class="chip-row" aria-label="当前感受">${D.emotions.map((value) => `<button type="button" class="chip" data-act="emotion" data-value="${value}" aria-pressed="${card.emotion === value}">${value}</button>`).join("")}</div>
            <div class="optional-grid">
              <label class="field"><span>事件类型</span><select data-field="tag"><option value="">自动建议</option>${D.tags.map((tag) => `<option ${card.tag === tag ? "selected" : ""} value="${tag}">${tag}</option>`).join("")}</select></label>
              ${scale("intensity", "感受强度", card.intensity)}
            </div>
          </details>

        </form>
      </section>
      <aside class="panel secondary-panel home-guide" aria-labelledby="guide-title">
        <h2 id="guide-title">一次复盘怎么走</h2>
        <ol class="guide-list">${P.steps.map(([glyph,title,desc]) => `<li><span class="guide-icon">${icon(glyph)}</span><div><strong>${title}</strong><p>${desc}</p></div></li>`).join("")}</ol>
        <div class="panel-rule"><button type="button" class="text-button" data-go="principles">看看脑区怎么协作${icon("arrow")}</button></div>
      </aside>
    </div>
    ${latest ? `<div class="resume"><div><strong>上次的草稿</strong><span class="subtle">${t(D.cardTitle(latest))}</span></div>${btn("resume-card", "继续整理", "secondary compact", "arrow", `data-id="${t(latest.id)}"`)}</div>` : ""}`;
  }

  function source(card, highlight = "", editable = true) {
    const offset = highlight ? card.raw.indexOf(highlight) : -1;
    const quote = offset < 0 ? t(card.raw) :
      t(card.raw.slice(0, offset)) + "<mark tabindex='-1' id='highlighted-source'>" + t(highlight) + "</mark>" + t(card.raw.slice(offset + highlight.length));
    return `<section class="panel secondary-panel context-card">
      <div class="panel-head"><h3>${icon("quote")}原始叙述</h3>${editable ? link("edit-original", "改原文") : ""}</div>
      <blockquote class="source-quote" id="source-quote" tabindex="-1">${quote}</blockquote>
      <div class="context-meta">${[card.tag, card.emotion, card.intensity === null ? "" : "当时 " + card.intensity + " / 10", card.after === null ? "" : "结束时 " + card.after + " / 10"].filter(Boolean).map((text) => pill(text)).join("")}</div>
    </section>`;
  }

  function contextTip(stage) {
    const hints = [
      "", "你可以确认的是「我听到这句话」或「卷面显示了这个分数」。对他人想法的猜测先放在下一步。",
      "试着追问：这条线索说的是这次表现、某个环节，还是有证据可以说得更广？",
      "用自己能完成的动词开头，比如写、标出、确认或发出一句询问。", "请读过这一版再保存。以后也可以补记结果或修订。"
    ];
    return `<div class="context-tip">${icon("info")}<p>${hints[stage]}</p></div>`;
  }

  function modelRow(state, stage) {
    if (!state.preferences.cloud || state.guard !== "regular" || state.modelSafety) return "";
    if (state.loading === stage) {
      return `<div class="model-row" role="status"><span class="loading-dot" aria-hidden="true"></span><span class="subtle">Luna 正在整理，可以继续查看原文。</span>${link("cancel-model", "取消等待")}</div>`;
    }
    if (!state.connection.running) return "";
    if (!state.connection.ready) return `<div class="model-row">${link("settings", "查看 Luna 连接", "spark")}</div>`;
    const labels = { draft: "用 Luna 核对原句", reframe: "用 Luna 起草候选", action: "用 Luna 起草行动" };
    const attr = `data-model-stage="${stage}"`;
    const sent = stage === "draft" ? "发送当前事件" : stage === "reframe" ? "发送已核对事实与当时的理解" : "发送已核对事实与当前解释";
    return `<div class="model-row">${btn("use-model", labels[stage], "secondary compact", "spark", attr)}<span class="subtle">${sent}</span></div>`;
  }

  function factsStage(card, state) {
    const factItems = card.facts.map((fact, i) => {
      const attrs = `data-id="${t(fact.id)}"`;
      const hasSource = Boolean(fact.source);
      const origin = fact.origin === "luna" ? "Luna 摘录" : fact.origin === "local" ? "本地摘录" : "你填写的内容";
      return `<div class="fact">
        <label class="sr-only" for="fact-${i}">事实 ${i+1}</label><textarea id="fact-${i}" data-field="fact" ${attrs} maxlength="300" placeholder="写下你确认的一条具体事实">${t(fact.text)}</textarea>
        <div class="fact-meta"><span data-fact-origin="${t(fact.id)}">${origin}</span><div class="button-set">
          ${hasSource ? link("show-source", "查看原句", "quote", attrs) : ""}${card.scope && !card.clarified ? link("choose-fact-event", "从这条开始", "check", attrs) : ""}${oneIcon("delete-fact", "删除事实 " + (i + 1), "trash", attrs)}
        </div></div>
      </div>`;
    }).join("");
    return `<div class="panel-head"><div><h2 data-stage-title tabindex="-1">核对事实</h2><p class="subtle">一条条核对。删掉猜测，或补上你记得的原话。</p></div></div>
      ${card.question ? notice(card.question, "warm") : ""}
      ${card.scope && !card.clarified ? `<div class="inline-actions">${btn("edit-original", "回去聚焦一件事", "secondary compact", "edit")}${link("ack-scope", "我已核对为同一件事")}</div>` : ""}
      <div class="fact-list">${factItems}</div>
      <div class="inline-actions">${card.facts.length < D.MAX_FACTS ? link("add-fact", "补一条事实", "plus") : '<span class="subtle">已添加 5 条事实</span>'}</div>
      <div id="model-slot">${modelRow(state,"draft")}</div>
      ${errorSlot(state.error)}
      <div class="form-actions"><div class="button-set">${btn("next-facts", "确认事实并比较", "primary", "arrow")}${link("edit-original", "返回事件", "back")}</div></div>`;
  }

  function reframeStage(card, state) {
    const options = card.options.map((option) => {
      const chosen = card.decision === "accept" && card.interpretation === option.interpretation;
      return `<article class="option" data-chosen="${chosen}">
      <strong>${t(option.title)}</strong><p class="option-copy">${t(option.interpretation)}</p>
      <p class="anchor">${icon("quote")}<span>${t(option.anchor)}</span></p><p class="option-note">${t(option.note)}</p>
      ${btn("accept-option", chosen ? "已采用" : "采用这条", "secondary compact", "check", `data-id="${t(option.id)}" ${chosen ? "disabled" : ""}`)}
    </article>`;
    }).join("");
    return `<div class="panel-head"><div><h2 data-stage-title tabindex="-1">比较解释</h2><p class="subtle">把当时的理解留在左边。在右边写下你现在愿意保留的解释。</p></div></div>
      <div class="compare">
        <label class="field"><span>${icon("quote")}当时的理解</span><textarea id="old-view" data-field="original" maxlength="480" placeholder="那一刻，你怎样解释这件事？">${t(card.original)}</textarea></label>
        <div class="field current" id="current-interpretation" tabindex="-1"><label for="new-view">${icon("edit")}现在的解释</label><textarea id="new-view" data-field="interpretation" maxlength="480" placeholder="选一个候选，或写下你自己的理解">${t(card.interpretation)}</textarea><div class="interpretation-control"><small id="interpretation-state">${card.decision === "skip" ? "你选择了暂留空。" : card.decision === "accept" ? "候选已经写入，可以继续改。" : "可以随时改写。"}</small>${state.undoInterpretation ? link("undo-interpretation", "撤回", "history") : ""}</div></div>
      </div>
      ${options ? `<div class="options-head"><h3>可以比较的解释</h3><span>${card.options.some((o) => o.origin === "luna") ? "Luna 草稿" : "本地提示"}</span></div><div class="options">${options}</div>` : ""}
      <div class="choice-row">${link("write-own", card.options.length ? "都不贴切，我自己写" : "我自己写", "edit")}${link("keep-old", "保留当时的理解")}${link("skip-view", "暂时留空")}</div>
      <div id="model-slot">${modelRow(state,"reframe")}</div>
      ${errorSlot(state.error)}
      <div class="form-actions">${btn("next-reframe", "选一个下一步", "primary", "arrow")}</div>`;
  }

  const actionSourceCopy = { user: "你编辑的行动", luna: "Luna 行动草稿", local: "本地行动建议" };

  function actionStage(card, state) {
    return `<div class="panel-head"><div><h2 data-stage-title tabindex="-1">选一个下一步</h2><p class="subtle">动作可以小到几分钟就能开始。也可以先停在目前的理解。</p></div>
      <span id="action-origin" class="pill" ${card.defer || !card.actionSource ? "hidden" : ""}>${t(actionSourceCopy[card.actionSource])}</span></div>
      ${card.defer ? notice("这一版暂不安排动作。你可以直接预览，也可以回来填写。") :
        (card.actionReview ? notice("事实或解释有变化。可以再读一遍你原先写的动作，看看它是否仍适合。") : "") +
        `<div class="action-fields">
          <label class="field"><span>什么时候开始</span><input id="plan-when" data-field="when" maxlength="160" value="${t(card.action.when)}" placeholder="下次打开课件时"></label>
          <label class="field"><span>我愿意做什么</span><textarea id="plan-what" data-field="what" maxlength="250" placeholder="先写下一个备选例子">${t(card.action.what)}</textarea></label>
          <label class="field"><span>怎样算完成</span><input id="plan-done" data-field="done" maxlength="180" value="${t(card.action.done)}" placeholder="对应页有一行例子的标题"></label>
        </div>`}
      <div class="choice-row">
        ${card.defer ? link("resume-action", "填写行动", "edit") : link("smaller", "再拆小一点", "step") + link("skip-action", "先不安排动作")}
      </div>
      <div id="model-slot">${card.defer ? "" : modelRow(state,"action")}</div>
      ${errorSlot(state.error)}
      <div class="form-actions">${btn("next-action", "预览并确认", "primary", "arrow")}</div>`;
  }

  function summary(card) {
    const rows = card.facts.filter((f) => D.sensible(f.text));
    return `<div class="summary">
      <div class="summary-item"><span>核对后的事实</span>${rows.length ? `<ul>${rows.map((f) => `<li>${t(f.text)}</li>`).join("")}</ul>` : "<p>暂未填写</p>"}</div>
      <div class="summary-item"><span>当时的理解</span><p>${t(card.original || "暂未填写")}</p></div>
      <div class="summary-item"><span>现在的解释</span><p>${t(card.interpretation || "暂留空")}</p></div>
      <div class="summary-item"><span>下一步</span>${card.defer ? "<p>暂不安排动作</p>" : `<dl><dt>时机</dt><dd>${t(card.action.when || "待填写")}</dd><dt>动作</dt><dd>${t(card.action.what || "待填写")}</dd><dt>完成条件</dt><dd>${t(card.action.done || "待填写")}</dd></dl>`}</div>
    </div>`;
  }

  function checkStage(card, state) {
    return `<div class="panel-head"><div><h2 data-stage-title tabindex="-1">确认这张复盘卡</h2><p class="subtle">确认后卡片会留在这个浏览器。你可以随时回来补记和修订。</p></div></div>
      ${summary(card)}
      <details class="optional" ${card.after === null ? "" : "open"}><summary>记录此刻感受强度（选填）</summary><div class="panel-rule">${scale("after", "此刻的强度", card.after)}</div></details>
      <label class="check-line"><input id="final-check" type="checkbox" data-field="final" ${state.finalChecked ? "checked" : ""}><span>我已读过当前版本，愿意把它保存下来。</span></label>
      ${errorSlot(state.error)}
      <div class="form-actions">${btn("save-confirmed", "确认并保存", "primary", "check")}</div>`;
  }

  function workbench(card, state, latest) {
    if (!card.stage) return home(card, state.error, latest);
    const panels = [null, factsStage, reframeStage, actionStage, checkStage];
    const guard = state.guard;
    const pause = guard === "urgent" ||
      ((guard === "check" || state.modelSafety) && !card.safetyAck && card.stage === 1);
    let content = panels[card.stage](card, state);
    if (pause) {
      content = `<h2 data-stage-title tabindex="-1">先确认安全</h2>
        ${notice(guard === "urgent" ? "你写下的内容可能涉及当下的伤害。如果你或其他人可能马上受伤，请先到安全的地方，联系附近可信任的人、当地紧急服务，或前往最近的急诊。此刻可以暂停复盘。" :
          "这段话中出现了可能与伤害有关的表达。如果谁可能马上受伤，请先联系身边可信任的人、当地紧急服务或最近的急诊。若你正在转述、讨论或描述已过去的事，可以继续本地记录。", "urgent", "heart")}
        <div class="inline-actions">${guard === "urgent" ? "" : btn("ack-safety", "继续本地记录", "secondary compact")}${btn("edit-original", "修改事件叙述", "secondary compact", "edit")}${link("save-draft", "存草稿并退出", "bookmark")}</div>`;
    } else if (guard === "support" && card.stage <= 2) {
      content = notice("你可以如实保留受到的对待。考虑先记录情况，或向信任的人寻求支持，再决定要不要复盘。", "warm", "heart") + content;
    }
    return `<div class="work-head">${link("new", "新的复盘", "plus")}
      <div class="work-head-right">${pill(D.states[card.status], card.status)}${link("save-draft", "稍后回来", "bookmark")}</div></div>
      <ol class="stepper" aria-label="复盘进度">${D.stages.map((label, i) => `<li><button type="button" data-act="stage" ${sampleAttrs(i)} ${card.stage === i ? 'aria-current="step"' : ""} ${i > card.stage || (pause && i > 0) ? "disabled" : ""}><span class="step-dot">${i < card.stage ? icon("check") : i+1}</span><span>${label}</span></button></li>`).join("")}</ol>
      <div class="work-grid">
        <section class="panel" id="stage-panel">${content}</section>
        <aside class="context-stack sticky" id="context-stack">${source(card, state.highlight)}${contextTip(card.stage)}</aside>
      </div>`;
  }

  function tiles(cards, filtering) {
    if (!cards.length) return `<div class="panel empty">${filtering ? `<span class="guide-icon">${icon("search")}</span>` : '<img class="archive-art" width="520" height="350" alt="" src="assets/artwork/archive.webp">'}<h2>${filtering ? "没有找到符合条件的卡片" : "还没有复盘卡"}</h2><p class="subtle">${filtering ? "换一个关键词或筛选条件试试。" : "整理完一件事之后，可以在这里回看。"} </p>${filtering ? link("reset-filter", "清除筛选") : btn("new", "开始一张", "primary", "plus")}</div>`;
    return `<div class="card-list">${cards.map((card) => `<button type="button" class="card-tile" data-act="open-card" data-id="${t(card.id)}">
      <div>${pill(D.states[card.status], card.status)}<time datetime="${new Date(card.updated).toISOString()}">${formatDate(card.updated)}</time></div>
      <h3>${t(D.cardTitle(card))}</h3><p>${t(card.interpretation || card.raw)}</p><p>${t(card.tag || "日常事件")}${card.notes.length ? " · " + card.notes.length + " 条回看" : ""}</p>
    </button>`).join("")}</div>`;
  }

  function cardsPage(cards, state) {
    return `<div class="page-title"><div><h1 data-stage-title tabindex="-1">我的复盘卡</h1><p>回到当时的理解，看看后来发生了什么。</p></div>${btn("new", "新的复盘", "primary", "plus")}</div>
      <div class="card-tools">
        <label><span class="sr-only">搜索复盘卡</span>${icon("search")}<input type="search" class="control" data-field="query" value="${t(state.query)}" placeholder="找一句原话、解释或行动"></label>
        <label class="sr-only" for="card-filter">筛选状态</label><select id="card-filter" class="control" data-field="filter"><option value="">全部状态</option>${Object.entries(D.states).map(([key,val]) => `<option value="${key}" ${state.filter === key ? "selected" : ""}>${val}</option>`).join("")}</select>
        <div class="button-set">${btn("import", "导入", "secondary compact", "upload")}${btn("export-all", "备份", "secondary compact", "download")}</div>
      </div>
      <div id="card-results">${tiles(cards, state.query || state.filter)}</div>`;
  }

  function cardDetail(card, state) {
    return `<div class="work-head">${link("back-cards", "返回复盘卡", "back")}</div>
      <div class="page-title"><div><h1 data-stage-title tabindex="-1">${t(D.cardTitle(card))}</h1><p>${pill(D.states[card.status], card.status)}　${formatDate(card.updated)}${card.tag ? " · " + t(card.tag) : ""}</p></div></div>
      <div class="work-grid detail-grid">
        <section class="panel">
          <h2>复盘内容</h2>${summary(card)}
          <div class="form-actions">${btn("resume-card", card.status === "draft" ? "继续整理" : "修订这张卡", "primary", "edit", `data-id="${t(card.id)}"`)}
            <div class="button-set">${link("export-card", "导出单卡", "download")}${oneIcon("delete-card", "删除这张卡", "trash")}</div>
          </div>
          ${card.revisions.length ? `<details class="optional"><summary>查看修订前的版本（${card.revisions.length}）</summary>
            <ol class="rev-list">${card.revisions.map((v) => `<li class="summary-item revision"><details><summary>${formatDate(v.at)} · ${D.states[v.status]}</summary>
              <p>${t(v.facts.join("；") || "事实未填写")}</p><p>${t(v.interpretation || "解释留空")}</p><p>${t(v.defer ? "不安排动作" : [v.action.when, v.action.what, v.action.done].filter(Boolean).join("；") || "未填写动作")}</p>
            </details></li>`).join("")}</ol></details>` : ""}
        </section>
        <aside class="context-stack">
          ${source(card, "", false)}
          ${card.status === "draft" ? "" : `<section class="panel secondary-panel">
            <h3>记录后来发生的事</h3><p class="subtle detail-copy">可以补记进展、遇到的困难，或者得到的新信息。</p>
            <form id="review-form">
              <label class="field"><span>目前的进展</span><select name="outcome">${Object.entries(D.reviews).map(([key,val]) => `<option value="${key}" ${key === (state.noteOutcome || (card.defer ? "observed" : "waiting")) ? "selected" : ""}>${val}</option>`).join("")}</select></label>
              <label class="field"><span>想补记的内容（选填）</span><textarea name="note" maxlength="800" placeholder="这次后来发生了……">${t(state.noteText || "")}</textarea></label>
              <div class="form-actions"><button type="submit" class="button secondary compact">保存回看${icon("check")}</button></div>
            </form>
            ${card.notes.length ? `<ul class="note-list">${card.notes.map((n) => `<li class="summary-item"><span>${D.reviews[n.outcome]} · ${formatDate(n.at)}</span><p class="card-note">${t(n.text)}</p></li>`).join("")}</ul>` : ""}
          </section>`}
        </aside>
      </div>`;
  }

  function principles(publication = false) {
    return `<div class="page-title atlas-heading"><div><h1 data-stage-title tabindex="-1">科学机制</h1><p>从一次反馈，到解释、感受和动作。点亮脑区，看看这几步需要哪些加工。</p></div></div>
      ${window.RethinkAtlas?.view(icon, t) || ""}
      <section class="panel principles-intro">
        <h2>为什么把事实、解释和行动分开？</h2>
        <p>一条评价引起的感受可以保留。我们还可以检查对这条评价的解释，尤其是从局部反馈推到自我评价的那一步。工作台提供对照、来源和修改权。</p>
      </section>
      <div class="mechanisms">${P.mechanisms.map((m) => `<article class="panel mech-card">
        <span class="guide-icon">${icon(m.icon)}</span><h3>${m.title}</h3>${pill(m.label)}
        <p>${m.summary}</p><details><summary>展开机理与证据</summary><p>${m.detail}</p>
        <ul class="references">${m.refs.map(([title, doi]) => `<li><a href="https://doi.org/${doi}" target="_blank" rel="noopener noreferrer">${title}</a></li>`).join("")}</ul></details>
      </article>`).join("")}</div>
      <section class="panel"><h2>使用附录</h2><div class="details-list">
        ${P.details.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div>
        <div class="panel-rule" data-publication ${publication ? "" : "hidden"}><a class="button secondary compact" href="/publication.pdf" target="_blank" rel="noopener">${icon("file")}阅读完整论文 PDF${icon("external")}</a></div>
      </section>`;
  }

  function modal(title, content, controls = "") {
    return `<div class="modal-content"><div class="modal-head"><h2 id="dialog-title">${t(title)}</h2>${oneIcon("close-dialog","关闭","close")}</div>${content}
      ${controls ? `<div class="form-actions end">${controls}</div>` : ""}</div>`;
  }

  function settings(state) {
    const on = state.connection.running;
    const message = state.connection.ready ? "已找到当前 Codex 登录。调用时需要网络。" :
      on ? "本地服务已启动。登录 Codex 后可以重新检查。" : "当前打开的是离线入口。启动本地服务后，可以用本机已登录的 Codex 账户访问 Luna。";
    const startup = on ? "" : `<p>在项目目录运行启动文件，或在终端执行：</p>
        <pre>bash 启动再看一步.sh</pre>
        <p>本地网址 <a href="http://127.0.0.1:8765/">127.0.0.1:8765</a>。两个入口各有自己的浏览器记录，可用备份和导入迁移。</p>`;
    return modal("设置与更多", `<section><h3>GPT‑6‑Luna</h3><p>${message}</p>${startup}
      ${on ? link("check-connection", "重新检查连接", "history") : ""}
      <label class="preferences-row"><input type="checkbox" data-preference="cloud" ${state.preferences.cloud ? "checked" : ""}>允许在复盘中手动调用 Luna</label></section>
      <section class="modal-section"><h3>使用偏好</h3>
      <label class="preferences-row"><input type="checkbox" data-preference="autosave" ${state.preferences.autosave ? "checked" : ""}>自动保存当前草稿到浏览器</label>
      <label class="preferences-row"><input type="checkbox" data-preference="motion" ${state.preferences.motion === "reduce" ? "checked" : ""}>减少动效</label>
      <p>保存的复盘可从「我的复盘卡」导出或删除。模型只在你按下调用按钮时接收当前所需字段。</p></section>
      <section class="modal-section"><h3>资料与数据</h3>
      <div class="inline-actions">${btn("open-principles", "科学机制与附录", "secondary compact", "book")}${btn("export-all", "备份卡片", "secondary compact", "download")}${btn("import", "导入备份", "secondary compact", "upload")}</div></section>`);
  }

  window.RethinkViews = { t, icon, btn, link, source, actionSourceCopy, modelRow, workbench, cardsPage, tiles, cardDetail, principles, modal, settings, formatDate };
})();
