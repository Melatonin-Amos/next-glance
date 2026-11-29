/* One storage entry per card avoids replacing unrelated cards across browser tabs. */
(function () {
  "use strict";
  const D = window.RethinkDomain;
  const prefix = "zaikan.card.v1.";
  const draftKey = "zaikan.working.v1";
  const prefKey = "zaikan.preferences.v1";
  let available = true;
  let storage;
  try {
    storage = window.localStorage;
    const probe = "zaikan.probe." + D.id();
    storage.setItem(probe, "1");
    storage.removeItem(probe);
  } catch {
    available = false;
  }
  const memory = new Map();
  const read = (key) => {
    try {
      return JSON.parse((available ? storage.getItem(key) : memory.get(key)) || "null");
    } catch {
      return null;
    }
  };
  const put = (key, value) => {
    const serialized = JSON.stringify(value);
    if (available) storage.setItem(key, serialized);
    else memory.set(key, serialized);
  };
  const remove = (key) => available ? storage.removeItem(key) : memory.delete(key);
  const keys = () => available ? Array.from({ length: storage.length }, (_, i) => storage.key(i)) : [...memory.keys()];
  const all = () => keys().filter((key) => key?.startsWith(prefix)).map((key) => D.normalizeCard(read(key))).filter(Boolean)
    .sort((a, b) => b.updated - a.updated);
  const get = (id) => D.normalizeCard(read(prefix + id));

  function save(card, { skipConflict = false, keepSnapshot = true } = {}) {
    const previous = get(card.id);
    if (!previous && all().length >= D.MAX_CARDS) throw new Error("这份浏览器记录已达到 120 张。请先备份并删除不再需要的卡片。");
    if (previous && !skipConflict && previous.updated !== card.updated) throw new Error("另一处已更新这张卡。可以用「另存一张」保存当前版本。");
    const normalized = D.normalizeCard(card);
    if (!normalized) throw new Error("这张卡还没有可以保存的事件。");
    if (previous && keepSnapshot) {
      const original = D.snapshot(previous);
      const latest = D.snapshot(card);
      const equivalent = (v) => JSON.stringify([v.status, v.facts, v.interpretation, v.action, v.defer]);
      if (equivalent(original) !== equivalent(latest)) normalized.revisions = [original, ...normalized.revisions].slice(0, 12);
    }
    normalized.updated = Math.max(Date.now(), (previous?.updated || 0) + 1);
    put(prefix + normalized.id, normalized);
    return normalized;
  }

  function backup() {
    const cards = all();
    const working = D.normalizeCard(read(draftKey));
    if (working) {
      const i = cards.findIndex((item) => item.id === working.id);
      if (i < 0) cards.unshift(working);
      else if (JSON.stringify(cards[i]) !== JSON.stringify(working) && cards[i].version !== working.version) {
        cards.unshift({ ...working, id: D.id(), status: "draft", updated: Date.now() });
      }
    }
    return { format: "zaikan-v1", exported: new Date().toISOString(), cards };
  }

  function restore(bundle) {
    if (!bundle || bundle.format !== "zaikan-v1" || !Array.isArray(bundle.cards) || bundle.cards.length > D.MAX_CARDS + 1) {
      throw new Error("请选择由「再看一步」导出的 JSON 备份。");
    }
    const restored = bundle.cards.map(D.normalizeCard);
    if (restored.some((card) => !card)) throw new Error("备份含有无法读取的卡片。没有导入任何内容。");
    const saves = new Map();
    for (const card of restored) {
      const sameCard = saves.get(card.id) || get(card.id);
      if (!sameCard || card.updated > sameCard.updated) saves.set(card.id, card);
    }
    const existing = all().length;
    const additions = [...saves.keys()].filter((id) => !get(id)).length;
    if (existing + additions > D.MAX_CARDS) throw new Error("导入后将超过 120 张。请先清理一部分现有卡片。");
    const written = [];
    try {
      for (const card of saves.values()) {
        const key = prefix + card.id;
        const previous = read(key);
        put(key, card);
        written.push([key, previous]);
      }
    } catch {
      for (const [key, previous] of written.reverse()) {
        if (previous === null) remove(key);
        else put(key, previous);
      }
      throw new Error("浏览器空间不足，备份未导入。");
    }
    return saves.size;
  }

  window.RethinkStore = {
    available, all, get, save, backup, restore, removeCard: (id) => remove(prefix + id),
    loadWork: () => D.normalizeCard(read(draftKey)), keepWork: (card) => put(draftKey, card),
    clearWork: () => remove(draftKey), loadPreferences: () => D.preferences(read(prefKey)),
    savePreferences: (preferences) => put(prefKey, preferences)
  };
})();
