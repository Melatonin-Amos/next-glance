/* Shared, DOM-independent rules for the editor, saved cards and scripted checks. */
(function (root) {
  "use strict";
  const MAX_RAW = 2400;
  const MAX_CARDS = 120;
  const MAX_FACTS = 5;
  const tags = ["课程汇报", "考试复习", "小组合作", "人际沟通", "其他"];
  const emotions = ["失落", "焦虑", "委屈", "生气", "尴尬", "说不清"];
  const states = { draft: "草稿", confirmed: "已确认", reviewed: "已回看" };
  const reviews = { done: "做到了", partial: "做了一部分", changed: "想调整", waiting: "还没做", observed: "记录新情况" };
  const stages = ["写下事件", "核对事实", "比较解释", "选一步", "确认保存"];
  const examples = [
    {
      label: "课程汇报", icon: "mic", tag: "课程汇报",
      raw: "课堂汇报结束后，老师说第三部分缺少例子。一位同学说概念听懂了，但不知道怎么用。我觉得自己不适合做汇报。",
      old: "我觉得自己不适合做汇报。",
      anchor: "老师说第三部分缺少例子",
      options: [
        ["把范围放回这一次", "这次汇报的第三部分还需要补一个例子。", "把判断落到这次汇报里可以修改的部分。"],
        ["从听众的问题出发", "至少一位听众听懂了概念，也指出应用解释有缺口。我可以把这条反馈用在修改上。", "从这位听众的反馈出发，保留已理解的部分。", "一位同学说概念听懂了，但不知道怎么用"]
      ],
      action: { when: "下次打开课件时", what: "在第三部分补一个贴近课程内容的例子", done: "对应页面有一个例子和两句应用说明" },
      small: { when: "下次打开课件时", what: "先在第三部分写下一个备选例子的标题", done: "对应页有一行例子标题" }
    },
    {
      label: "考试失利", icon: "file", tag: "考试复习",
      raw: "这次小测拿了62分。讲评时发现两道题扣分都在最后的单位换算。我觉得自己根本学不会这门课。",
      old: "我觉得自己根本学不会这门课。",
      anchor: "两道题扣分都在最后的单位换算",
      options: [
        ["看见具体失分点", "这次小测有两道题失分在单位换算，这一项可以单独练。", "用已知失分点替代对整门课的判断。"],
        ["等待更多信息", "我可以先看完卷面的失分分布，再决定复习重点。", "给尚未检查的部分留出位置。"]
      ],
      action: { when: "下一次拿到小测卷时", what: "挑一道单位换算失分题，把换算过程重新写一遍", done: "写出换算式、数值和正确单位" },
      small: { when: "下一次翻到小测卷时", what: "圈出一道题出错的单位", done: "原题上留下一个圈和正确单位" }
    },
    {
      label: "小组分歧", icon: "people", tag: "小组合作",
      raw: "小组会议上，组员说他们以为我会做数据清理。分工表里这一项没有负责人。我担心他们已经觉得我不靠谱。",
      old: "我担心他们已经觉得我不靠谱。",
      anchor: "分工表里这一项没有负责人",
      options: [
        ["从分工入手", "现在确实有一项任务的负责人没写清。我可以先确认大家对分工的理解。", "保留协作问题，把对他人评价的猜测放在待核实的位置。"],
        ["留出沟通空间", "组员说他们原先以为我负责数据清理。我可以跟大家说清楚我当时怎样理解分工。", "关注会议里实际表达和仍待决定的事项。", "组员说他们以为我会做数据清理"]
      ],
      action: { when: "下次打开小组群时", what: "发一条消息确认谁负责数据清理、何时交接", done: "群里有一条明确询问负责人和交接时间的消息" },
      small: { when: "下次打开小组群时", what: "只确认数据清理由谁负责", done: "发出一句关于负责人的询问" }
    },
    {
      label: "聊天误会", icon: "message", tag: "人际沟通",
      raw: "我昨天邀请朋友周五一起吃饭，到现在还没收到回复。我怕她在故意躲我，也有点难过。",
      old: "我怕她在故意躲我",
      anchor: "到现在还没收到回复",
      options: [
        ["把动机留待确认", "我还没收到回复，所以不知道她周五方不方便，也不知道她没有回复的原因。", "把等待回复和对朋友动机的猜测分开。"],
        ["容纳当下的感受", "等待让我难过。我可以给这段等待设一个截止时间，再安排自己的周五。", "保留感受，并把可决定的事交还给自己。"]
      ],
      action: { when: "周五中午还没有回复时", what: "决定自己的晚饭安排，需要时发一句简短确认", done: "定下一个可以自己执行的安排" },
      small: { when: "周五中午仍未收到回复时", what: "先选一个自己也愿意去的地方", done: "在备忘录里记下一家店" }
    }
  ];
  const defaultPreferences = { autosave: true, motion: "system", cloud: true };
  const emptyPlan = () => ({ when: "", what: "", done: "" });
  const safeText = (value, limit = MAX_RAW) => typeof value === "string" ? value.slice(0, limit) : "";
  const clean = (value, limit) => safeText(value, limit).trim();
  const list = (value) => Array.isArray(value) ? value : [];
  const oneOf = (value, values, fallback = "") => values.includes(value) ? value : fallback;
  const id = () => globalThis.crypto?.randomUUID?.() || "r-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
  const validId = (value) => typeof value === "string" && /^[a-zA-Z0-9-]{8,64}$/.test(value);
  const asNumber = (value) => Number.isInteger(value) && value >= 0 && value <= 10 ? value : null;
  const limitedDate = (value, fallback = Date.now()) => Number.isFinite(value) && value > 0 && value < 4e12 ? value : fallback;
  const sensible = (value) => /[\p{L}\p{N}]/u.test(value);

  function newCard() {
    const now = Date.now();
    return {
      id: id(), raw: "", tag: "", emotion: "", intensity: null, created: now, updated: now, status: "draft",
      stage: 0, facts: [], verified: false, original: "", originalSource: "", interpretation: "", decision: "", options: [],
      action: emptyPlan(), actionSource: "", actionReview: false, defer: false, after: null, notes: [], revisions: [],
      question: "", scope: false, safetyAck: false, clarified: false, modelHold: false, sources: {}, version: 0
    };
  }

  function preferences(value) {
    return {
      autosave: value?.autosave !== false,
      cloud: value?.cloud !== false,
      motion: value?.motion === "reduce" ? "reduce" : "system"
    };
  }

  function category(text) {
    if (/汇报|演讲|答辩|\bpresentation\b/i.test(text)) return tags[0];
    if (/考试|小测|试卷|挂科|扣分|\bquiz\b|\bexam\b/i.test(text)) return tags[1];
    if (/分工|组员|小组|组会|\bteam\b/i.test(text)) return tags[2];
    if (/朋友|舍友|室友|家人|聊天|同学.*消息|\bfriend\b/i.test(text)) return tags[3];
    return tags[4];
  }

  const quoted = /[“「『][^”」』]*[”」』]|"[^"]*"/gu;
  const safetyWords = /想(要)?死|自杀|自残|自伤|不想(再)?活|活不下去|结束(自己|我的)?生命|伤害(我)?自己|割腕|跳楼|kill\s+myself|end\s+my\s+life|suicid\w*|hurt\s+myself/i;
  const coercion = /被(?:反复|多次|持续)?(?:威胁|恐吓|跟踪)|威胁我|威胁要|勒索|霸凌|欺凌|性骚扰|家暴|殴打|打了我|侮辱|辱骂|种族歧视|遭到歧视|被歧视|被骚扰|bully|harass|assault|threaten/i;

  function riskLevel(text) {
    const normalized = String(text || "").normalize("NFKC").replace(/[\u200B-\u200F\u2060\uFEFF]/g, "");
    if (safetyWords.test(normalized)) {
      const outsideQuotes = normalized.replace(quoted, " ");
      const clauses = outsideQuotes.split(/[。！!？?；;\n，,]/);
      for (const clause of clauses) {
        const negated = /(?:不想|没有|并不|没想过|从未|不是|不会)(?:要|想过|想|去|真的|再)?(?:自杀|自伤|自残|伤害自己|死)|(?:don't|do not|never)\s+(?:want to\s+)?(?:kill|hurt)\s+myself|(?:他|她|朋友|文中|课上|同学|角色|关于)(?:[^，。]{0,8})(?:说|提到|讲|表示|讨论|写|曾|想)|课上|小说|电影|论文/i;
        if (safetyWords.test(clause) && !negated.test(clause) &&
          /(?:我(?:现在|真的|已经|会|准备|打算|正在|有时|很|也|特别|又|只|再)*)[^。]{0,10}(?:想(要)?死|自杀|自残|自伤|不想(再)?活|活不下去|结束(?:自己|我的)?生命|伤害(?:我)?自己|割腕|跳楼)|^(?:我)?(?:真的|很|准备|正在|打算)?(?:好?想(要)?死|不想(再)?活|要自杀|自残|活不下去)|kill\s+myself|end\s+my\s+life|I(?:'m| am) suicidal|hurt\s+myself/i.test(clause.trim())) return "urgent";
      }
      return "check";
    }
    return coercion.test(normalized) ? "support" : "regular";
  }

  function uncertainty(text) {
    return /^(?:可是|但(?:是)?|然后|而且|后来|因此|另外|还有|最后)*\s*(?:我(?:当时|现在|一直|有点|其实|好像|从来)?\s*(?:觉得|认为|想|担心|怕|猜|怀疑|害怕|感到|很|好|不适合|太|做不好|不会|不行|不配|根本|彻底|永远|总是|肯定|不够)|也许|可能|大概|好像|似乎|大家(都|肯定|一定)|(?:他|她|老师|组员|同学|他们|她们|人家)(?:肯定|一定|大概|可能|故意|好像|分明|讨厌|瞧不起|不耐烦|在躲)|I\s+(?:feel|think|guess|fear|worry|am (?:bad|a failure)|always|never)|maybe|probably)/i.test(text) ||
      /好像|似乎|可能是|应该是|一定是|是不是|不耐烦|看不起|瞧不起|故意|\bprobably\b|\bmaybe\b/i.test(text);
  }

  function reported(text) {
    return /说|告诉|指出|回复|收到|没收到|给了|写着|没有|发了|拿了|交了|迟到|取消|扣分|分数|约定|发言|退回|离开|等了|缺席|摔|坏了|没赶上|出错|出分|没通过|拒绝|发生|结束|完成|交接|记录|分钟|公布|迟交|截止|[0-9]+[分秒次人份]|\bsaid\b|\btold\b|\bgot\b|\bscored\b|\breplied\b|\bsent\b|\basked\b|\bfailed\b|\bmissed\b/i.test(text);
  }

  function inspectEvent(raw) {
    const sentences = raw.match(/[^。！？!?；;\n]+[。！？!?；;]?/g) || [];
    const clauses = sentences.flatMap((sentence) => sentence.split(/[，,](?=\s*(?:我(?:当时|现在|真的|其实|很)?(?:觉得|认为|担心|怕|想|感到|很|有点|永远|根本)|(?:他|她|大家)(?:肯定|一定|好像)|好像|也许|I\s+(?:think|feel|worry)))/i));
    const plain = clauses.map((text) => text.trim()).filter(sensible);
    const explicitSwitch = /[。！？!?；;\n]\s*(?:另外|还有一件|与此同时|另一件|另一边|更糟的是|接着又|第二件|also,?\s|separately)/i.test(raw);
    const distinct = new Set(sentences.map(category).filter((x) => x !== "其他")).size > 1;
    const scope = (explicitSwitch && plain.length > 1) || (distinct && /[。！？!?；;\n]\s*(?:今天|昨天|上[午周]|下[午课]|晚上|中午|然后|之后|回到|另|又|回寝|回宿舍)/.test(raw));
    const facts = plain.filter((x) => reported(x) && !uncertainty(x) && x.length <= 260)
      .slice(0, 3).map((x) => ({ id: id(), text: x, source: x, origin: "local" }));
    const example = matchedExample(raw);
    const original = example?.old || plain.find(uncertainty)?.slice(0, 420) || "";
    const question = scope ? "这里可能有不止一件事。可以先保留此刻最想整理的那一件。" :
      facts.length ? "" : "你记得当时具体发生了什么？可以从一句原话、一个分数或一个可描述的动作开始。";
    return { facts, original, question, scope, tag: example?.tag || category(raw) };
  }

  function matchedExample(raw) {
    return examples.find((example) => raw.includes(example.anchor) && raw.includes(example.old));
  }

  function localOptions(card) {
    const first = card.facts.find((f) => sensible(f.text));
    if (!first) return [];
    const anchor = first.text;
    const example = matchedExample(card.raw);
    if (riskLevel(card.raw) === "support") {
      return [
        { id: id(), title: "承认受到的影响", interpretation: "这件事确实让我难受。我可以先记录已发生的行为，按自己的节奏决定怎么处理。", anchor, note: "保留事件及其影响，给自己留出寻求支持的空间。", origin: "local" },
        { id: id(), title: "写下需要厘清的边界", interpretation: "我想先厘清这件事越过了哪些边界，以及我希望从谁那里获得支持。", anchor, note: "把注意力放到可以请求的支持。", origin: "local" }
      ];
    }
    if (example) {
      const grounded = example.options.flatMap(([title, interpretation, note, clue = example.anchor]) => {
        const fact = card.facts.find((item) => item.text.includes(clue));
        return fact ? [{ id: id(), title, interpretation, note, anchor: fact.text, origin: "local" }] : [];
      });
      if (grounded.length) return grounded;
    }
    const stripped = anchor.replace(/[。！？!?；;]+$/, "");
    return [
      { id: id(), title: "把范围放回这件事", interpretation: "这次我能确定的是：" + stripped + "。我先根据这条信息判断这件事需要怎么处理。", anchor, note: "把理解放在你已经核对的事件上。", origin: "local" },
      { id: id(), title: "给不确定的部分留空", interpretation: "我可以承认这件事带来的感受，暂时把原因和后续影响留待核实。", anchor, note: "保留感受与事实，对仍未弄清的部分留出位置。", origin: "local" }
    ];
  }

  function localPlan(card, small = false) {
    const example = matchedExample(card.raw);
    if (riskLevel(card.raw) === "support") {
      return small
        ? { when: "找到让自己安心的时间时", what: "记下一个我愿意联系的人", done: "我知道可以先找谁" }
        : { when: "我方便且安全地记录时", what: "记下一条发生的情况，并考虑向可信任的人请求支持", done: "我有一条自己的记录，知道可以找谁" };
    }
    if (example && card.facts.some((fact) => fact.text.includes(example.anchor)) &&
        (!card.interpretation || example.options.some(([, text]) => text === card.interpretation))) return { ...(small ? example.small : example.action) };
    if (small) return { when: card.action.when || "下次方便的时候", what: "用两分钟写下我能先完成的第一小项", done: "写下一项具体动作" };
    const plans = {
      "课程汇报": { when: "下次打开汇报材料时", what: "标出一处想先检查或补充的内容", done: "材料上有一条具体批注" },
      "考试复习": { when: "下次看到试卷或讲评笔记时", what: "选一道题，记下第一个还不确定的步骤", done: "留下一项要核对的知识点" },
      "小组合作": { when: "下次查看小组消息时", what: "写下一个需要确认的分工或预期", done: "有一句可以发出或当面询问的具体问题" },
      "人际沟通": { when: "准备好再谈这件事时", what: "写一句描述事实和自己感受的话", done: "有一句自己愿意说出口的话" }
    };
    return plans[card.tag] || { when: "下次有两分钟可以整理时", what: "写下一个现在可以确认的问题，并记录从哪里确认", done: "留下一条具体问题和一个查找途径" };
  }

  function normalizePlan(value) {
    return { when: safeText(value?.when, 160), what: safeText(value?.what, 250), done: safeText(value?.done, 180) };
  }

  const completePlan = (value) => Object.values(normalizePlan(value)).every(sensible);
  const sourceKind = (value) => oneOf(value, ["local", "luna", "user"], "user");

  function safeFacts(value, raw) {
    const seen = new Set();
    return list(value).slice(0, MAX_FACTS).filter((f) => f && typeof f.text === "string").map((f) => {
      const source = safeText(f.source, 300);
      const rowId = validId(f.id) && !seen.has(f.id) ? f.id : id();
      seen.add(rowId);
      return { id: rowId, text: safeText(f.text, 300), source: source && raw.includes(source) ? source : "", origin: sourceKind(f.origin) };
    });
  }

  function safeOptions(value, anchors) {
    return list(value).slice(0, 2).filter((o) => o && anchors.includes(o.anchor) && sensible(safeText(o.interpretation))).map((o) => ({
      id: validId(o.id) ? o.id : id(), title: clean(o.title, 34), interpretation: clean(o.interpretation, 480),
      anchor: o.anchor, note: clean(o.note, 160), origin: sourceKind(o.origin)
    }));
  }

  function normalizeCard(value) {
    if (!value || typeof value !== "object" || !sensible(safeText(value.raw))) return null;
    const card = newCard();
    for (const key of ["raw", "original", "interpretation", "question"]) card[key] = safeText(value[key], key === "raw" ? MAX_RAW : 480);
    if (validId(value.id)) card.id = value.id;
    card.tag = oneOf(value.tag, tags);
    card.emotion = oneOf(value.emotion, emotions);
    card.status = oneOf(value.status, Object.keys(states), "draft");
    card.decision = oneOf(value.decision, ["accept", "write", "keep", "skip"]);
    card.originalSource = oneOf(value.originalSource, ["local", "luna", "user"], card.original ? "user" : "");
    card.actionSource = oneOf(value.actionSource, ["local", "luna", "user"]);
    card.intensity = asNumber(value.intensity);
    card.after = asNumber(value.after);
    card.stage = Number.isInteger(value.stage) ? Math.max(0, Math.min(4, value.stage)) : 0;
    card.created = limitedDate(value.created);
    card.updated = limitedDate(value.updated, card.created);
    card.version = Number.isSafeInteger(value.version) && value.version >= 0 ? value.version : 0;
    for (const key of ["defer", "verified", "scope", "safetyAck", "clarified", "modelHold", "actionReview"]) card[key] = value[key] === true;
    card.action = normalizePlan(value.action);
    card.facts = safeFacts(value.facts, card.raw);
    card.verified = card.verified && card.facts.some((f) => sensible(f.text));
    card.options = safeOptions(value.options, card.facts.map((f) => f.text));
    card.notes = list(value.notes).slice(0, 40).filter((n) => n && Object.hasOwn(reviews, n.outcome)).map((n) => ({
      at: limitedDate(n.at), outcome: n.outcome, text: safeText(n.text, 800)
    }));
    card.revisions = list(value.revisions).slice(0, 12).filter((v) => v && Number.isFinite(v.at)).map((v) => ({
      at: limitedDate(v.at), status: oneOf(v.status, Object.keys(states), "draft"),
      interpretation: safeText(v.interpretation, 480), action: normalizePlan(v.action), defer: Boolean(v.defer),
      facts: list(v.facts).slice(0, MAX_FACTS).map((f) => safeText(f, 300))
    }));
    for (const key of ["draft", "reframe", "action"]) {
      const saved = value.sources?.[key];
      if (saved === "gpt-6-luna") card.sources[key] = saved;
    }
    if (!card.verified || (!card.defer && !completePlan(card.action)) ||
        (!sensible(card.interpretation) && card.decision !== "skip") || riskLevel(card.raw) === "urgent") card.status = "draft";
    if (card.status === "reviewed" && !card.notes.length) card.status = "confirmed";
    return card;
  }

  function validateModel(stage, result, card) {
    if (!result || typeof result !== "object") throw new Error("模型没有返回可用草稿。");
    const mode = oneOf(result.mode, ["ok", "clarify", "support"], "invalid");
    if (mode === "invalid") throw new Error("模型返回的格式不完整。");
    const question = clean(result.question, 200);
    if (mode === "support") return { support: true };
    if (mode === "clarify") return { question: question || "请补充一条可以核对的具体信息。" };
    if (stage === "draft") {
      const original = clean(result.original, 420);
      const snippets = [...new Set(list(result.facts).map((f) => clean(f, 260)))];
      const facts = snippets.filter((f) => f.length >= 3 && card.raw.includes(f) && !uncertainty(f))
        .slice(0, MAX_FACTS).map((f) => ({ id: id(), text: f, source: f, origin: "luna" }));
      if (!facts.length) throw new Error("模型草稿中没有可定位的事实片段。");
      return { facts, original: original && card.raw.includes(original) ? original : "", question };
    }
    if (stage === "reframe") {
      const mapped = list(result.options).map((opt) => {
        if (!opt || typeof opt !== "object") return null;
        const exact = card.facts.find(({ text }) => text === opt.anchor);
        return exact && { ...opt, anchor: exact.text, origin: "luna" };
      });
      const options = safeOptions(mapped, card.facts.map((f) => f.text)).filter((opt, i, all) =>
        opt.title && !opt.interpretation.includes("\u0000") && all.findIndex((x) => x.interpretation === opt.interpretation) === i
      );
      if (!options.length) throw new Error("没有找到与已核对事实对应的模型候选。");
      return { options };
    }
    const action = normalizePlan(result.action);
    if (!completePlan(action)) throw new Error("模型没有补齐时机、动作和完成条件。");
    return { action };
  }

  function cardTitle(card) {
    const seed = (card.facts.find((f) => sensible(f.text))?.text || card.raw || "").trim().split(/[。！？!?\n]/)[0];
    if (!seed) return "未命名草稿";
    return seed.length > 34 ? seed.slice(0, 34) + "…" : seed;
  }

  function exportMarkdown(card) {
    const lines = [
      "# " + cardTitle(card), "", states[card.status] + " · " + new Date(card.updated).toLocaleDateString("zh-CN"), "",
      "## 原始叙述", "", card.raw, "", "## 核对后的事实", "",
      ...card.facts.filter((f) => sensible(f.text)).map((f) => "- " + f.text),
      "", "## 当时的理解", "", card.original || "未填写", "", "## 现在的解释", "",
      card.interpretation || "暂留空", "", "## 下一步", ""
    ];
    if (card.defer) lines.push("暂不安排。");
    else for (const [key, label] of [["when", "时机"], ["what", "动作"], ["done", "完成条件"]]) {
      if (card.action[key]) lines.push("- " + label + "：" + card.action[key]);
    }
    if (card.notes.length) {
      lines.push("", "## 回看", "");
      for (const note of card.notes) lines.push("- " + new Date(note.at).toLocaleDateString("zh-CN") + " · " + reviews[note.outcome] + (note.text ? " · " + note.text : ""));
    }
    return lines.join("\n");
  }

  function snapshot(card) {
    return { at: card.updated, status: card.status, interpretation: card.interpretation, action: { ...card.action }, defer: card.defer, facts: card.facts.map((f) => f.text) };
  }

  const api = Object.freeze({
    MAX_RAW, MAX_FACTS, MAX_CARDS, tags, emotions, states, reviews, stages, examples, defaultPreferences, emptyPlan,
    safeText, clean, sensible, id, newCard, preferences, riskLevel, category, inspectEvent, localOptions, localPlan, normalizeCard,
    validateModel, cardTitle, exportMarkdown, completePlan, snapshot
  });
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RethinkDomain = api;
})(globalThis);
