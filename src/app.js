(function () {
  "use strict";
  const D = window.RethinkDomain;
  const V = window.RethinkViews;
  const Motion = window.RethinkMotion;
  const storage = window.RethinkStore;
  const $ = (selector, base = document) => base.querySelector(selector);
  const main = $("#main");
  const dialog = $("#dialog");
  const dialogContent = $("#dialog-content");
  const file = $("#import-file");
  const portal = location.protocol === "http:" && location.hostname === "127.0.0.1";
  const routeHashes = { workbench: "#workbench", cards: "#cards", principles: "#science" };
  const locationView = () => Object.keys(routeHashes).find((page) => routeHashes[page] === location.hash) || "workbench";
  const initialPreferences = storage.loadPreferences();
  const state = {
    page: locationView(), card: (initialPreferences.autosave && storage.loadWork()) || D.newCard(),
    preferences: initialPreferences, connection: { running: false, ready: false, csrf: "", publication: false },
    id: "", query: "", filter: "", guard: "regular", modelSafety: false, loading: "",
    error: "", highlight: "", finalChecked: false, undoInterpretation: null, noteText: "", noteOutcome: ""
  };
  let request = null;
  let statusProbe = null;
  let pendingDialog = null;
  let confirmationButton = null;
  let saveTimer = null;
  let toastTimer = null;
  let storageWarning = !storage.available;
  let unmountAtlas = null;

  function notify(message) {
    $("#live").textContent = message;
    const toast = $("#toast");
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 4400);
  }

  function error(message, target) {
    state.error = message;
    const slot = $("#form-error");
    if (slot) {
      slot.hidden = false;
      slot.textContent = message;
    } else notify(message);
    if (target) $(target)?.focus();
  }

  function clearError() {
    state.error = "";
    const slot = $("#form-error");
    if (slot) slot.hidden = true;
  }

  function guardOf(card) {
    const material = [card.raw, ...card.facts.map((f) => f.text), card.original, card.interpretation,
      card.action.when, card.action.what, card.action.done].map(D.riskLevel);
    return ["urgent", "check", "support"].find((level) => material.includes(level)) || "regular";
  }

  function refreshGuard() {
    state.guard = guardOf(state.card);
    state.modelSafety = Boolean(state.card.modelHold);
  }

  function visibleCards() {
    const query = state.query.trim().toLocaleLowerCase();
    return storage.all().filter((card) => {
      const text = [card.raw, card.tag, card.original, card.interpretation, card.action.what, ...card.facts.map((f) => f.text),
        ...card.notes.map((n) => n.text)].join(" ").toLocaleLowerCase();
      return (!state.filter || card.status === state.filter) && (!query || text.includes(query));
    });
  }

  function currentDetail() {
    return storage.get(state.id);
  }

  function render(focus = false) {
    Motion.cancel();
    unmountAtlas?.();
    unmountAtlas = null;
    refreshGuard();
    document.documentElement.dataset.motion = state.preferences.motion;
    const names = { workbench: "工作台", cards: "我的复盘卡", detail: "复盘记录", principles: "科学机制" };
    document.title = "再看一步 · " + names[state.page];
    document.querySelectorAll("nav [data-go]").forEach((button) => {
      const current = button.dataset.go === (state.page === "detail" ? "cards" : state.page);
      if (current) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    const cards = storage.all();
    const count = $("#nav-count");
    count.textContent = String(cards.length);
    count.hidden = !cards.length;
    updateConnection();
    if (state.page === "cards") main.innerHTML = V.cardsPage(visibleCards(), state);
    if (state.page === "principles") {
      main.innerHTML = V.principles(state.connection.publication);
      unmountAtlas = window.RethinkAtlas?.mount(main.querySelector("[data-atlas]"));
    }
    if (state.page === "detail") {
      const detail = currentDetail();
      if (!detail) {
        state.page = "cards";
        return render(focus);
      }
      main.innerHTML = V.cardDetail(detail, state);
    }
    if (state.page === "workbench") {
      const latest = !state.card.raw ? cards.find((card) => card.status === "draft") : null;
      main.innerHTML = V.workbench(state.card, state, latest);
    }
    if (focus) {
      window.scrollTo({ top: 0, behavior: "instant" });
      ($("[data-stage-title]", main) || main).focus({ preventScroll: true });
      Motion.reveal($("#stage-panel", main) || main.firstElementChild);
    }
  }

  function captureWork() {
    clearTimeout(saveTimer);
    if (!state.preferences.autosave || !D.sensible(state.card.raw)) return;
    try {
      storage.keepWork(state.card);
    } catch {
      if (!storageWarning) {
        storageWarning = true;
        notify("浏览器无法自动保存。你仍可继续整理，并在保存前备份。");
      }
    }
  }

  function scheduledSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(captureWork, 250);
  }

  function markChanged({ stop = true } = {}) {
    state.undoInterpretation = null;
    state.card.version++;
    state.card.status = "draft";
    state.finalChecked = false;
    if (stop) cancelRequest();
    scheduledSave();
    clearError();
  }

  function move(stage) {
    cancelRequest();
    state.card.stage = stage;
    state.undoInterpretation = null;
    state.finalChecked = false;
    state.highlight = "";
    clearError();
    captureWork();
    render(true);
  }

  function reflectView(where) {
    const hash = routeHashes[where];
    if (!hash || location.hash === hash || (!location.hash && where === "workbench")) return;
    try { history.pushState(null, "", hash); }
    catch { location.hash = hash; }
  }

  function nav(where, fromHistory = false) {
    if (!Object.hasOwn(routeHashes, where) || state.page === where) return;
    if (!fromHistory) reflectView(where);
    cancelRequest();
    captureWork();
    clearError();
    state.page = where;
    render(true);
  }

  function modal(title, content, controls, callback) {
    pendingDialog = callback || null;
    dialogContent.innerHTML = V.modal(title, content, controls);
    if (!dialog.open) {
      confirmationButton = document.activeElement;
      dialog.showModal();
    }
  }

  function closeModal() {
    pendingDialog = null;
    if (dialog.open) dialog.close();
  }

  function ask(title, message, label, callback, kind = "primary") {
    modal(title, "<p>" + V.t(message) + "</p>",
      V.btn("close-dialog", "返回") + V.btn("ok-dialog", label, kind), callback);
  }

  dialog.addEventListener("close", () => {
    pendingDialog = null;
    if (confirmationButton?.isConnected && !dialog.open) confirmationButton.focus({ preventScroll: true });
    confirmationButton = null;
  });

  function updateConnection() {
    $("#connection").dataset.ready = String(state.connection.ready && state.preferences.cloud);
    $("#connection-text").textContent = state.connection.ready && state.preferences.cloud
      ? "Luna 已连接" : state.connection.running && state.preferences.cloud ? "Luna 待连接" : "本地模式";
  }

  async function probeConnection(userAsked = false) {
    if (!portal) return;
    if (statusProbe) return statusProbe;
    statusProbe = (async () => {
      try {
        const response = await fetch("/api/status", { cache: "no-store", signal: AbortSignal.timeout(7000) });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (result.service !== "zaikan-local" || result.model !== "gpt-6-luna" || typeof result.csrf !== "string") return;
        state.connection = { running: true, ready: result.ready === true, csrf: result.csrf, publication: result.publication === true };
      } catch {
        state.connection = { running: false, ready: false, csrf: "", publication: false };
      } finally {
        statusProbe = null;
        updateConnection();
        const publication = $("[data-publication]");
        if (publication) publication.hidden = !state.connection.publication;
        renderModelSlot();
        if (userAsked && dialog.open && $("#dialog-title")?.textContent === "设置与更多") {
          dialogContent.innerHTML = V.settings(state);
          $("[data-act='check-connection']", dialogContent)?.focus();
          notify(state.connection.ready ? "本机 Codex 登录可用。" : "暂未连接。可以继续使用本地复盘。");
        }
      }
    })();
    return statusProbe;
  }

  function modelStage() {
    return ["", "draft", "reframe", "action"][state.card.stage] || "";
  }

  function renderModelSlot() {
    const slot = $("#model-slot");
    if (slot && state.page === "workbench" && !state.card.defer) slot.innerHTML = V.modelRow(state, modelStage());
  }

  function cancelRequest() {
    if (!request) return;
    const active = request;
    request = null;
    state.loading = "";
    active.abort.abort();
    // Cancel the matching server job as well as the browser fetch.
    void fetch("/api/cancel", {
      method: "POST", headers: { "Content-Type": "application/json", "X-Rethink-Session": state.connection.csrf },
      body: JSON.stringify({ id: active.id }), keepalive: true
    }).catch(() => {});
    renderModelSlot();
  }

  function resetAfterFacts() {
    const card = state.card;
    card.verified = false;
    card.options = [];
    resetAfterInterpretation();
    delete card.sources.reframe;
    if (card.decision === "accept") {
      card.interpretation = "";
      card.decision = "";
    }
  }

  function resetAfterInterpretation() {
    const card = state.card;
    card.actionReview = card.actionSource === "user";
    if (!card.actionReview) {
      card.action = D.emptyPlan();
      card.actionSource = "";
    }
    card.after = null;
    delete card.sources.action;
  }

  function acknowledgeScope() {
    state.card.clarified = true;
    state.card.question = "";
    markChanged();
    render();
    $("#stage-panel [data-stage-title]")?.focus();
  }

  function setRaw(value) {
    const card = state.card;
    if (card.raw === value) return;
    card.raw = D.safeText(value);
    card.facts = [];
    card.original = "";
    card.originalSource = "";
    card.decision = "";
    card.interpretation = "";
    card.question = "";
    card.scope = false;
    card.clarified = false;
    card.safetyAck = false;
    card.modelHold = false;
    card.sources = {};
    card.actionSource = "";
    card.defer = false;
    resetAfterFacts();
    markChanged();
    if (!D.sensible(card.raw) && storage.loadWork()?.id === card.id) {
      try { storage.clearWork(); } catch { /* The current editor still works in memory. */ }
    }
  }

  function start() {
    const card = state.card;
    if (!D.sensible(card.raw)) {
      error("先写一件具体的事，也可以点一个示例。", "#raw");
      return;
    }
    refreshGuard();
    if (!card.facts.some((f) => D.sensible(f.text))) {
      const result = D.inspectEvent(card.raw);
      card.facts = result.facts;
      if (!card.original && !card.originalSource && result.original) {
        card.original = result.original;
        card.originalSource = "local";
      }
      card.question = result.question;
      card.scope = result.scope;
      card.tag ||= result.tag;
      markChanged();
    }
    move(1);
  }

  function safeStage() {
    refreshGuard();
    const { card } = state;
    if (state.guard === "urgent" || ((state.guard === "check" || state.modelSafety) && !card.safetyAck)) {
      move(1);
      return false;
    }
    return true;
  }

  function nextFacts() {
    if (!safeStage()) return;
    const card = state.card;
    const populated = card.facts.filter((fact) => D.sensible(fact.text));
    if (card.scope && !card.clarified) {
      error("请先聚焦一件事，再继续。");
      return;
    }
    if (!populated.length) {
      error("请补一条你能核对的事实，或先存草稿。", "[data-field='fact']");
      return;
    }
    card.facts = populated;
    card.verified = true;
    markChanged();
    if (!card.options.length) card.options = D.localOptions(card);
    move(2);
  }

  function setInterpretation(value, decision, effect = null) {
    const card = state.card;
    if (card.interpretation === value && card.decision === decision) return;
    const snapshot = effect ? {
      card: card.id, interpretation: card.interpretation, decision: card.decision, action: card.action,
      actionSource: card.actionSource, actionReview: card.actionReview, defer: card.defer, after: card.after,
      sources: { ...card.sources }
    } : null;
    resetAfterInterpretation();
    card.interpretation = value;
    card.decision = decision;
    markChanged();
    if (!effect) {
      $("[data-act='undo-interpretation']")?.remove();
      const previousOption = $(".option[data-chosen='true']");
      const previousButton = previousOption?.querySelector("button");
      if (previousButton) {
        previousOption.dataset.chosen = "false";
        previousButton.disabled = false;
        previousButton.lastChild.textContent = "采用这条";
      }
      return;
    }
    state.undoInterpretation = snapshot;
    render();
    const current = $("#current-interpretation");
    const viewport = current?.getBoundingClientRect();
    if (viewport && (viewport.bottom < 84 || viewport.top > innerHeight - 50)) {
      current.scrollIntoView({ block: "center", behavior: Motion.allowed() ? "smooth" : "instant" });
      Motion.settle(current, 180);
    } else if (effect.origin) Motion.transfer(effect.origin, current, value);
    else Motion.settle(current);
    current?.focus({ preventScroll: true });
    notify("已写入现在的解释。你可以继续编辑或撤回。");
  }

  function undoInterpretation() {
    const snapshot = state.undoInterpretation;
    if (!snapshot || snapshot.card !== state.card.id || state.card.stage !== 2) return;
    const { card: cardId, ...fields } = snapshot;
    Object.assign(state.card, fields);
    markChanged();
    render();
    $("#new-view")?.focus({ preventScroll: true });
    notify("已恢复上一版解释。");
  }

  function nextReframe() {
    if (!safeStage()) return;
    const card = state.card;
    if (!card.verified) return move(1);
    if (!D.sensible(card.interpretation) && card.decision !== "skip") {
      error("选一个候选、写下自己的理解，或选择「暂时留空」。", "#new-view");
      return;
    }
    if (!card.defer && card.actionSource !== "user" && !Object.values(card.action).some(D.sensible)) {
      card.action = D.localPlan(card);
      card.actionSource = "local";
    }
    move(3);
  }

  function nextAction() {
    if (!safeStage()) return;
    const card = state.card;
    if (!card.defer && !D.completePlan(card.action)) {
      const missing = Object.keys(card.action).find((key) => !D.sensible(card.action[key]));
      error("请补齐时机、动作和完成条件，或先不安排动作。", "#plan-" + missing);
      return;
    }
    card.actionReview = false;
    move(4);
  }

  async function useModel(stage) {
    if (stage !== modelStage() || request || !state.preferences.cloud || !state.connection.ready || !safeStage()) return;
    const card = state.card;
    if (state.guard !== "regular" || card.modelHold) return;
    if (stage !== "draft" && !card.verified) return;
    const active = { id: D.id(), abort: new AbortController(), version: card.version, card: card.id };
    request = active;
    state.loading = stage;
    clearError();
    renderModelSlot();
    $("[data-act='cancel-model']")?.focus({ preventScroll: true });
    const payload = { id: active.id, stage };
    if (stage === "draft") payload.raw = card.raw;
    else {
      payload.facts = card.facts.map((f) => f.text);
      payload.interpretation = stage === "reframe" ? card.original : card.interpretation;
    }
    const same = () => request === active && state.card.id === active.card &&
      state.card.version === active.version && state.page === "workbench" && modelStage() === stage;
    try {
      const response = await fetch("/api/generate", {
        method: "POST", headers: { "Content-Type": "application/json", "X-Rethink-Session": state.connection.csrf },
        body: JSON.stringify(payload), signal: active.abort.signal
      });
      const result = await response.json();
      if (!same()) return;
      if (!response.ok) {
        if (response.status === 403) void probeConnection();
        if (result.code === "safety") {
          card.modelHold = true;
          card.safetyAck = false;
          markChanged({ stop: false });
          move(1);
          return;
        }
        throw new Error(result.message || "Luna 暂时不可用，你可以继续手动整理。");
      }
      if (result.model !== "gpt-6-luna") throw new Error("这次返回未能确认来自 GPT‑6‑Luna。");
      const content = D.validateModel(stage, result.result, card);
      request = null;
      state.loading = "";
      if (content.support) {
        card.modelHold = true;
        card.safetyAck = false;
        markChanged({ stop: false });
        move(1);
        return;
      }
      if (content.question && !content.facts && !content.options && !content.action) {
        if (stage === "draft") card.question = content.question;
        else {
          renderModelSlot();
          return error(content.question);
        }
      }
      if (content.facts) {
        const own = card.facts.filter((f) => f.origin === "user");
        card.facts = own.concat(content.facts.filter((f) => !own.some((x) => x.text === f.text))).slice(0, D.MAX_FACTS);
        if (card.originalSource !== "user" && content.original) {
          card.original = content.original;
          card.originalSource = "luna";
        }
        card.question = content.question || (card.scope && !card.clarified ? card.question : "");
        resetAfterFacts();
      }
      if (content.options) card.options = content.options;
      if (content.action) {
        card.action = content.action;
        card.actionSource = "luna";
        card.actionReview = false;
      }
      card.sources[stage] = result.model;
      markChanged({ stop: false });
      captureWork();
      render();
      $("#stage-panel [data-stage-title]")?.focus({ preventScroll: true });
      notify("GPT‑6‑Luna 已返回草稿，请核对内容。");
    } catch (exception) {
      if (same()) {
        const message = exception instanceof TypeError ? "连接中断。当前复盘已保留，可以继续手动整理。" : "Luna 暂不可用。" + (exception.message || "");
        error(message);
      }
    } finally {
      if (request === active) {
        request = null;
        state.loading = "";
        renderModelSlot();
      }
    }
  }

  function startNew() {
    cancelRequest();
    state.card = D.newCard();
    state.undoInterpretation = null;
    state.page = "workbench";
    reflectView("workbench");
    state.id = "";
    state.finalChecked = false;
    state.highlight = "";
    clearError();
    try { storage.clearWork(); } catch { /* The current editor still works in memory. */ }
    render(true);
    $("#raw")?.focus();
  }

  function commit(status, remain = false) {
    const current = state.card;
    if (!D.sensible(current.raw)) {
      error("先写下一件事，再保存草稿。", "#raw");
      return false;
    }
    cancelRequest();
    let saved;
    try {
      saved = storage.save({ ...current, status });
    } catch (exception) {
      if (exception.message.includes("另一处")) {
        ask("这张卡在另一处更新过", "另存会保留两份卡片。", "另存一张", () => {
          state.card = { ...current, id: D.id(), revisions: [] };
          commit(status, remain);
        });
      } else error(exception.name === "QuotaExceededError" ? "浏览器空间不足。请先从设置备份卡片。" : exception.message);
      return false;
    }
    clearTimeout(saveTimer);
    clearError();
    state.finalChecked = false;
    state.id = saved.id;
    state.noteText = "";
    state.noteOutcome = "";
    try { storage.clearWork(); } catch { /* Saving the card already succeeded. */ }
    state.card = remain ? saved : D.newCard();
    state.page = remain ? "workbench" : "detail";
    render(true);
    notify(!storage.available ? "已保存到本次页面，请在关闭前导出。" : status === "draft" ? "草稿已保存在本机。" : "复盘卡已保存。");
    return true;
  }

  function saveConfirmed() {
    if (!safeStage()) return;
    const card = state.card;
    if (!card.verified) return move(1);
    if (!D.sensible(card.interpretation) && card.decision !== "skip") return move(2);
    if (!card.defer && !D.completePlan(card.action)) return move(3);
    if (!state.finalChecked) {
      error("读过这一版后，勾选确认再保存。", "#final-check");
      return;
    }
    const status = card.notes.length ? "reviewed" : "confirmed";
    commit(status);
  }

  function saveOrReplace(title, text, label, callback) {
    if (D.sensible(state.card.raw) && (state.card.stage || !storage.get(state.card.id))) {
      modal(title, "<p>" + V.t(text) + "</p>",
        V.btn("close-dialog", "返回") + V.btn("drop-and-continue", label, "secondary") + V.btn("ok-dialog", "保存草稿并继续", "primary"),
        (save = true) => {
          if (save && !commit("draft")) return;
          callback();
        });
    } else callback();
  }

  function applyExample(item) {
    if (!item) return;
    if (state.card.raw === item.raw) return $("#raw")?.focus();
    const fill = () => {
      setRaw(item.raw);
      state.card.tag = item.tag;
      render();
      $("#raw")?.focus();
    };
    if (D.sensible(state.card.raw)) ask("载入示例", "示例会替换当前输入。需要保留的话，可以先继续整理并保存草稿。", "载入示例", fill, "secondary");
    else fill();
  }

  function resumeCard(id) {
    const item = storage.get(id);
    if (!item) return notify("这张卡没有找到，可能已删除。");
    const enter = () => {
      cancelRequest();
      state.card = item;
      state.undoInterpretation = null;
      state.page = "workbench";
      reflectView("workbench");
      state.finalChecked = false;
      state.highlight = "";
      if (item.status !== "draft" && item.verified) item.stage = 2;
      clearError();
      captureWork();
      render(true);
    };
    if (state.card.id !== item.id && D.sensible(state.card.raw)) {
      saveOrReplace("打开另一张卡", "可以先保存当前复盘，再继续这张卡。", "直接打开", enter);
    } else enter();
  }

  function openDetail(id) {
    if (!storage.get(id)) return notify("这张卡没有找到，可能已删除。");
    cancelRequest();
    captureWork();
    state.page = "detail";
    state.id = id;
    state.noteText = "";
    state.noteOutcome = "";
    render(true);
  }

  function saveNote(form) {
    const card = currentDetail();
    if (!card || card.status === "draft") return;
    const values = new FormData(form);
    const outcome = values.get("outcome");
    if (!Object.hasOwn(D.reviews, outcome)) return;
    const note = { at: Date.now(), outcome, text: D.clean(values.get("note"), 800) };
    try {
      storage.save({ ...card, notes: [note, ...card.notes].slice(0, 40), status: "reviewed" }, { keepSnapshot: false });
      state.noteText = "";
      state.noteOutcome = "";
      render();
      $("form#review-form select")?.focus();
      notify("回看已保存。");
    } catch (exception) {
      notify(exception.message);
    }
  }

  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  function exportAll() {
    captureWork();
    const backup = storage.backup();
    if (D.sensible(state.card.raw) && !state.preferences.autosave &&
        !backup.cards.some((item) => item.id === state.card.id && item.version === state.card.version)) {
      backup.cards.unshift({ ...state.card, id: D.id(), status: "draft" });
    }
    if (!backup.cards.length) return notify("目前没有可以备份的复盘卡。");
    download("再看一步-复盘备份-" + new Date().toISOString().slice(0, 10) + ".json", JSON.stringify(backup, null, 2), "application/json");
    notify("复盘备份已导出。");
  }

  function exportCard() {
    const card = currentDetail();
    if (!card) return;
    download("再看一步-" + D.cardTitle(card).replace(/[/\\:*?"<>|]/g, "_") + ".md", D.exportMarkdown(card), "text/markdown;charset=utf-8");
    notify("这张复盘卡已导出。");
  }

  async function importFromPicker() {
    const selected = file.files?.[0];
    file.value = "";
    if (!selected) return;
    if (selected.size > 4_500_000) return notify("备份文件太大，无法导入。");
    try {
      const json = JSON.parse(await selected.text());
      const n = storage.restore(json);
      closeModal();
      nav("cards");
      render();
      notify(n ? "成功导入或更新 " + n + " 张卡片。" : "本地已有这些卡片的相同或较新版本。");
    } catch (exception) {
      notify(exception instanceof SyntaxError ? "无法读取这个 JSON 备份文件。" : exception.message);
    }
  }

  function deleteCard() {
    const card = currentDetail();
    if (!card) return;
    ask("删除这张复盘卡？", "此操作会移除卡片、它的回看和修订记录。", "删除卡片", () => {
      try {
        storage.removeCard(card.id);
        if (state.card.id === card.id) state.card = D.newCard();
        if (storage.loadWork()?.id === card.id) storage.clearWork();
        nav("cards");
        notify("已删除这张卡。");
      } catch {
        notify("无法删除，请检查浏览器本地存储。");
      }
    }, "danger");
  }

  function handleEditorInput(input) {
    const key = input.dataset.field;
    const card = state.card;
    if (key === "raw") {
      setRaw(input.value);
      $("#raw-count").textContent = card.raw.length + " / " + D.MAX_RAW;
    }
    if (key === "fact") {
      const fact = card.facts.find((f) => f.id === input.dataset.id);
      if (!fact || fact.text === input.value) return;
      fact.text = input.value;
      fact.origin = "user";
      fact.source = "";
      resetAfterFacts();
      const meta = input.parentElement.querySelector(".fact-meta");
      meta.firstElementChild.textContent = "你填写的内容";
      $("[data-act='show-source']", meta)?.remove();
      markChanged();
    }
    if (key === "original") {
      if (card.original !== input.value) {
        card.original = input.value;
        card.originalSource = "user";
        if (card.decision === "keep") {
          card.interpretation = input.value;
          $("#new-view").value = input.value;
          resetAfterInterpretation();
        }
        markChanged();
      }
    }
    if (key === "interpretation") {
      setInterpretation(input.value, "write");
      $("#interpretation-state").textContent = "可以随时改写。";
    }
    if (["when", "what", "done"].includes(key)) {
      if (card.action[key] !== input.value) {
        card.action[key] = input.value;
        card.actionSource = "user";
        const origin = $("#action-origin");
        origin.hidden = false;
        origin.textContent = V.actionSourceCopy.user;
        markChanged();
      }
    }
    if (key === "intensity" || key === "after") {
      card[key] = Number(input.value);
      input.setAttribute("aria-valuetext", card[key] + " 分");
      $("[data-score='" + key + "']").textContent = card[key] + " / 10";
      markChanged();
      if (key === "after" && $("#final-check")) $("#final-check").checked = false;
    }
  }

  const actions = {
    settings: () => {
      pendingDialog = null;
      dialogContent.innerHTML = V.settings(state);
      if (!dialog.open) {
        confirmationButton = document.activeElement;
        dialog.showModal();
      }
    },
    "close-dialog": closeModal,
    "ok-dialog": () => { const callback = pendingDialog; closeModal(); callback?.(); },
    "drop-and-continue": () => { const callback = pendingDialog; closeModal(); callback?.(false); },
    "check-connection": () => void probeConnection(true),
    "open-principles": () => { closeModal(); nav("principles"); },
    example: ({ index }) => applyExample(D.examples[index]),
    emotion: ({ value }) => {
      state.card.emotion = state.card.emotion === value ? "" : value;
      markChanged();
      main.querySelectorAll("[data-act='emotion']").forEach((button) =>
        button.setAttribute("aria-pressed", String(button.dataset.value === state.card.emotion)));
    },
    "clear-scale": ({ key }) => {
      if (["intensity", "after"].includes(key)) {
        state.card[key] = null;
        markChanged();
        render();
        $("#" + key)?.focus();
      }
    },
    new: () => saveOrReplace("开始新的复盘", "你可以先保存手上这件事，再开始下一张。", "直接新建", startNew),
    "edit-original": () => { move(0); $("#raw")?.focus(); },
    stage: ({ index }) => { if (Number(index) < state.card.stage) move(Number(index)); },
    "save-draft": () => commit("draft"),
    "ack-scope": acknowledgeScope,
    "choose-fact-event": ({ id }) => {
      const fact = state.card.facts.find((item) => item.id === id && D.sensible(item.text));
      if (!fact) return error("先填写这条事实，或选取另一条。");
      state.card.facts = [fact];
      state.card.original = "";
      state.card.originalSource = "";
      state.card.interpretation = "";
      state.card.decision = "";
      state.card.tag = D.category(fact.text);
      state.card.actionSource = "";
      state.card.defer = false;
      resetAfterFacts();
      acknowledgeScope();
      notify("已聚焦这条事实，完整叙述仍可查看。");
    },
    "ack-safety": () => {
      state.card.safetyAck = true;
      markChanged();
      render(true);
    },
    "add-fact": () => {
      if (state.card.facts.length >= D.MAX_FACTS) return;
      state.card.facts.push({ id: D.id(), text: "", source: "", origin: "user" });
      resetAfterFacts();
      markChanged();
      render();
      $("#fact-" + (state.card.facts.length - 1))?.focus();
    },
    "delete-fact": ({ id }) => {
      state.card.facts = state.card.facts.filter((f) => f.id !== id);
      resetAfterFacts();
      markChanged();
      render();
      $("[data-act='add-fact']")?.focus({ preventScroll: true });
    },
    "show-source": ({ id }) => {
      const fact = state.card.facts.find((f) => f.id === id);
      if (!fact?.source) return;
      state.highlight = fact.source;
      const slot = $("#context-stack");
      slot.firstElementChild.outerHTML = V.source(state.card, state.highlight);
      const source = $("#highlighted-source") || $("#source-quote");
      source?.scrollIntoView({ block: "nearest", behavior: "instant" });
      source?.focus({ preventScroll: true });
      notify("已在原始叙述中标出来源。");
    },
    "next-facts": nextFacts,
    "write-own": () => {
      state.card.options = [];
      markChanged();
      render();
      $("#new-view")?.focus({ preventScroll: true });
    },
    "keep-old": () => {
      const old = state.card.original;
      if (!D.sensible(old)) return error("先在左边写下当时的理解。", "#old-view");
      setInterpretation(old, "keep", {});
    },
    "skip-view": () => {
      setInterpretation("", "skip");
      render();
      $("[data-act='next-reframe']")?.focus();
      notify("已将现在的解释留空。");
    },
    "accept-option": ({ id }, trigger) => {
      const option = state.card.options.find((o) => o.id === id);
      const origin = trigger?.closest(".option")?.querySelector(".option-copy")?.getBoundingClientRect();
      if (option) setInterpretation(option.interpretation, "accept", { origin });
    },
    "undo-interpretation": undoInterpretation,
    "next-reframe": nextReframe,
    smaller: () => {
      const apply = () => {
        state.card.action = D.localPlan(state.card, true);
        state.card.actionSource = "local";
        state.card.actionReview = false;
        markChanged();
        render();
        $("#plan-what")?.focus();
      };
      if (state.card.actionSource === "user") ask("用更小的动作替换？", "会替换时机、动作和完成条件。", "应用更小的动作", apply);
      else apply();
    },
    "skip-action": () => {
      state.card.defer = true;
      markChanged();
      render();
      $("[data-act='next-action']")?.focus();
    },
    "resume-action": () => {
      state.card.defer = false;
      markChanged();
      render();
      $("#plan-when")?.focus();
    },
    "next-action": nextAction,
    "save-confirmed": saveConfirmed,
    "use-model": ({ modelStage: stage }) => {
      const card = state.card;
      const changedAction = stage === "action" && card.actionSource === "user";
      if (changedAction) ask("替换当前行动草稿？", "新草稿会替换你填写的时机、动作和完成条件。", "用 Luna 起草", () => void useModel(stage));
      else void useModel(stage);
    },
    "cancel-model": () => {
      cancelRequest();
      $("[data-act='use-model']")?.focus({ preventScroll: true });
      notify("已取消，当前内容保留。");
    },
    "open-card": ({ id }) => openDetail(id),
    "resume-card": ({ id }) => resumeCard(id),
    "back-cards": () => nav("cards"),
    "reset-filter": () => {
      state.query = "";
      state.filter = "";
      render();
      $("[data-field='query']")?.focus();
    },
    "export-all": exportAll,
    "export-card": exportCard,
    "delete-card": deleteCard,
    import: () => file.click()
  };

  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("button[data-go],button[data-act]");
    if (!trigger) return;
    if (trigger.dataset.go) nav(trigger.dataset.go);
    else actions[trigger.dataset.act]?.(trigger.dataset, trigger);
  });
  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (form.id === "compose-form") {
      event.preventDefault();
      start();
    }
    if (form.id === "review-form") {
      event.preventDefault();
      saveNote(form);
    }
  });
  document.addEventListener("input", (event) => {
    const input = event.target;
    if (input.dataset.field === "query") {
      state.query = input.value;
      $("#card-results").innerHTML = V.tiles(visibleCards(), state.query || state.filter);
      return;
    }
    if (input.name === "note" && state.page === "detail") state.noteText = input.value;
    if (state.page === "workbench" && input.dataset.field) handleEditorInput(input);
  });
  document.addEventListener("change", (event) => {
    const input = event.target;
    const key = input.dataset.field;
    if (key === "filter") {
      state.filter = input.value;
      $("#card-results").innerHTML = V.tiles(visibleCards(), state.query || state.filter);
    }
    if (key === "tag") {
      state.card.tag = input.value;
      markChanged();
    }
    if (key === "final") {
      state.finalChecked = input.checked;
      clearError();
    }
    if (input.name === "outcome" && state.page === "detail") state.noteOutcome = input.value;
    if (input.dataset.preference) {
      const pref = input.dataset.preference;
      state.preferences[pref] = pref === "motion" ? (input.checked ? "reduce" : "system") : input.checked;
      document.documentElement.dataset.motion = state.preferences.motion;
      try {
        storage.savePreferences(state.preferences);
        if (pref === "autosave" && !input.checked) storage.clearWork();
      } catch {
        notify("此浏览器无法持久保存设置。");
      }
      if (!state.preferences.cloud) cancelRequest();
      captureWork();
      updateConnection();
      renderModelSlot();
    }
  });
  file.addEventListener("change", () => void importFromPicker());
  main.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !event.isComposing &&
        event.target.id === "raw") {
      event.preventDefault();
      start();
    }
  });
  window.addEventListener("pagehide", captureWork);
  const onHistory = () => nav(locationView(), true);
  window.addEventListener("popstate", onHistory);
  window.addEventListener("hashchange", onHistory);
  window.addEventListener("storage", (event) => {
    if (event.key?.startsWith("zaikan.card.")) {
      if (state.page === "cards" || state.page === "detail") render();
      else {
        const count = $("#nav-count");
        count.textContent = String(storage.all().length);
        count.hidden = count.textContent === "0";
      }
    }
  });
  document.querySelectorAll("[data-icon]").forEach((el) => { el.innerHTML = V.icon(el.dataset.icon); });
  render();
  if (!storage.available) notify("当前浏览器限制本地存储。你可以整理并在关闭前导出。");
  void probeConnection();
})();
