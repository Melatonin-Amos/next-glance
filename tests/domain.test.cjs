"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const D = require("../src/domain");

test("示例的事实都能逐字定位，感受和猜测分开", () => {
  for (const example of D.examples) {
    const { facts, original } = D.inspectEvent(example.raw);
    assert.ok(facts.length >= 1);
    assert.equal(original, example.old);
    for (const fact of facts) {
      assert.ok(example.raw.includes(fact.source));
      assert.equal(fact.text, fact.source);
      assert.ok(!fact.text.includes("我担心") && !fact.text.startsWith("我觉得"));
    }
  }
});

test("模糊、分散、拉丁文字的输入有可预测的分支", () => {
  assert.equal(D.inspectEvent("我今天很失败。").facts.length, 0);
  assert.equal(D.inspectEvent("老师说汇报太快。另外我小测扣分了。").scope, true);
  const english = D.inspectEvent("My teacher said I missed two figures! I feel I will always fail.");
  assert.equal(english.facts.length, 1);
  assert.equal(english.original, "I feel I will always fail.");
});

test("安全提示区分明确个人表达、引述和真实不当对待", () => {
  const examples = [
    ["我现在想自杀。", "urgent"],
    ["我现在不想活了", "urgent"],
    ["I want to kill myself", "urgent"],
    ["课堂讨论有人说“我不想活了”。", "check"],
    ["我没有想过自杀，但现在在发愁。", "check"],
    ["同学说他想自杀，问我能不能陪他。", "check"],
    ["我被组员反复辱骂。", "support"],
    ["老师指出这次写得很差。", "regular"]
  ];
  for (const [input, expected] of examples) assert.equal(D.riskLevel(input), expected, input);
});

test("模型摘录必须是原文，比较候选必须关联已核对事实", () => {
  const card = { ...D.newCard(), raw: "老师说讨论段落太短。我觉得我永远写不好。" };
  const bad = { mode: "ok", facts: ["老师说讨论段落很好。", "我觉得我永远写不好。"] };
  assert.throws(() => D.validateModel("draft", bad, card), /没有可定位/);
  const facts = D.validateModel("draft", { mode: "ok", facts: ["老师说讨论段落太短。"], original: "外加内容" }, card);
  assert.equal(facts.original, "");
  card.facts = facts.facts;
  assert.throws(() => D.validateModel("reframe", { mode: "ok", options: [{ anchor: "不在原文中的片段", interpretation: "复盘" }] }, card), /没有找到/);
  const local = D.localOptions(card);
  assert.equal(local.length, 2);
  assert.ok(local.every((candidate) => candidate.anchor === facts.facts[0].text));
  assert.throws(() => D.validateModel("action", { mode: "ok", action: { what: "改好", done: "", when: "下次" } }, card), /没有补齐/);
});

test("导入的旧卡字段会清理，来源与确认状态不会凭空补全", () => {
  assert.equal(D.normalizeCard({ raw: "" }), null);
  const card = D.normalizeCard({
    raw: "老师说缺少例子。", status: "confirmed",
    facts: [{ text: "老师说缺少例子", source: "原文没有这句" }],
    modelHold: true
  });
  assert.equal(card.status, "draft");
  assert.equal(card.facts[0].source, "");
  assert.equal(card.modelHold, true);
  assert.ok(D.exportMarkdown(card).includes("老师说缺少例子"));
});

test("本地例子只显示仍有已核对依据的具体候选", () => {
  const example = D.examples[0];
  const facts = D.inspectEvent(example.raw).facts;
  const card = { ...D.newCard(), raw: example.raw, facts: facts.slice(0, 1) };
  const options = D.localOptions(card);
  assert.equal(options.length, 1);
  assert.doesNotMatch(options[0].interpretation, /听众听懂/);
});
