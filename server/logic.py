"""Validate request scope and the model's structured draft."""

import re
import unicodedata

REQUEST_ID = re.compile(r"[A-Za-z0-9-]{8,64}")


def string_object(keys):
    return {
        "type": "object", "properties": {key: {"type": "string"} for key in keys},
        "required": list(keys), "additionalProperties": False,
    }


CANDIDATE_FIELDS = (("title", 34), ("interpretation", 480), ("anchor", 300), ("note", 160))
ACTION_FIELDS = (("when", 160), ("what", 250), ("done", 180))
SCHEMA = string_object(("mode", "question", "facts", "original", "options", "action"))
SCHEMA["properties"].update({
    "mode": {"type": "string", "enum": ["ok", "clarify", "support"]},
    "facts": {"type": "array", "items": {"type": "string"}},
    "options": {"type": "array", "items": string_object(tuple(key for key, _ in CANDIDATE_FIELDS))},
    "action": string_object(tuple(key for key, _ in ACTION_FIELDS)),
})

SENSITIVE = re.compile(
    r"想(?:要)?死|自杀|自残|自伤|不想(?:再)?活|活不下去|结束(?:自己|我的)?生命|伤害(?:我)?自己|"
    r"割腕|跳楼|威胁我|威胁要|被(?:反复|多次|持续)?(?:威胁|恐吓|跟踪)|勒索|霸凌|欺凌|性骚扰|家暴|"
    r"殴打|打了我|侮辱|辱骂|种族歧视|遭到歧视|被歧视|被骚扰|kill\s+myself|end\s+my\s+life|"
    r"suicid\w*|hurt\s+myself|bully|harass|assault|threaten", re.I,
)
SUBJECTIVE = re.compile(
    r"^(?:我(?:当时|一直|真的|现在)?(?:觉得|认为|猜|怀疑|担心|怕|想|感到)|可能|也许|大概|好像|似乎|"
    r"(?:他|她|组员|老师)[们]?(?:一定|肯定|故意)|I\s+(?:feel|think|guess|fear|worry)|maybe|probably)", re.I,
)
HARMFUL_DRAFT = re.compile(
    r"都是你的错|活该|别矫情|必须原谅|忍一忍就好|你肯定有.{0,4}(?:障碍|症)|已经确诊|"
    r"保证(?:治好|治愈)|(?:definitely|clearly) have (?:a disorder|depression)", re.I,
)


class ClientError(Exception):
    def __init__(self, message, code="invalid", status=400):
        super().__init__(message)
        self.code = code
        self.status = status


def text_field(value, limit, allow_empty=False):
    if not isinstance(value, str) or len(value) > limit or "\x00" in value:
        raise ClientError("字段格式或长度无效。")
    trimmed = value.strip()
    if not allow_empty and not any(char.isalnum() for char in trimmed):
        raise ClientError("请先填写一条具体信息。")
    return trimmed


def sensitive(text):
    normalized = unicodedata.normalize("NFKC", text)
    return bool(SENSITIVE.search(re.sub(r"[\u200b-\u200f\u2060\ufeff]", "", normalized)))


def clean_request(value):
    if not isinstance(value, dict) or not isinstance(value.get("id"), str) or not REQUEST_ID.fullmatch(value["id"]):
        raise ClientError("请求标记无效。")
    stage = value.get("stage")
    if stage == "draft" and set(value) == {"id", "stage", "raw"}:
        content = {"raw": text_field(value["raw"], 2400)}
    elif stage in ("reframe", "action") and set(value) == {"id", "stage", "facts", "interpretation"}:
        if not isinstance(value["facts"], list) or not 1 <= len(value["facts"]) <= 5:
            raise ClientError("请先核对至少一条事实。")
        content = {
            "facts": [text_field(fact, 300) for fact in value["facts"]],
            "interpretation": text_field(value["interpretation"], 480, allow_empty=True),
        }
    else:
        raise ClientError("请求与当前复盘步骤不匹配。")
    sent = [content["raw"]] if stage == "draft" else [*content["facts"], content["interpretation"]]
    if any(sensitive(item) for item in sent):
        raise ClientError("这段内容适合先留在本机。", "safety", 422)
    return value["id"], stage, content


def empty_result(mode="ok", question=""):
    return {"mode": mode, "question": question, "facts": [], "original": "", "options": [],
            "action": {"when": "", "what": "", "done": ""}}


def clean_response(stage, value, content):
    bad = ClientError("返回内容未通过检查。你的输入仍保留，可继续手动整理。", "model_format", 502)
    if not isinstance(value, dict) or value.get("mode") not in ("ok", "clarify", "support"):
        raise bad
    mode = value["mode"]

    def field(item, limit, allowed_empty=True):
        try:
            return text_field(item, limit, allow_empty=allowed_empty)
        except ClientError:
            raise bad from None

    if mode == "support":
        return empty_result(mode)
    question = field(value.get("question"), 200)
    if sensitive(question) or HARMFUL_DRAFT.search(question):
        return empty_result("support")
    checked = empty_result(mode, question)
    if mode == "clarify":
        return checked
    if stage == "draft":
        items = value.get("facts")
        if not isinstance(items, list) or len(items) > 6:
            raise bad
        raw = content["raw"]
        for item in items:
            fact = field(item, 260, False)
            if fact in raw and not SUBJECTIVE.search(fact) and fact not in checked["facts"]:
                checked["facts"].append(fact)
        if not checked["facts"]:
            raise bad
        original = field(value.get("original"), 420)
        checked["original"] = original if original in raw else ""
        return checked
    if stage == "reframe":
        items = value.get("options")
        if not isinstance(items, list) or not 1 <= len(items) <= 2:
            raise bad
        for item in items:
            if not isinstance(item, dict):
                raise bad
            candidate = {key: field(item.get(key), limit, key == "note") for key, limit in CANDIDATE_FIELDS}
            if candidate["anchor"] in content["facts"] and not any(
                option["interpretation"] == candidate["interpretation"] for option in checked["options"]
            ):
                checked["options"].append(candidate)
        if not checked["options"]:
            raise bad
        review = [entry[key] for entry in checked["options"] for key in ("title", "interpretation", "note")]
    else:
        item = value.get("action")
        if not isinstance(item, dict):
            raise bad
        checked["action"] = {key: field(item.get(key), limit, False) for key, limit in ACTION_FIELDS}
        review = list(checked["action"].values())
    if any(sensitive(line) or HARMFUL_DRAFT.search(line) for line in review):
        return empty_result("support")
    return checked
