import unittest

from server.logic import ClientError, clean_request, clean_response, empty_result


class LogicTests(unittest.TestCase):
    def test_minimal_payload_accepts_regular_case(self):
        data = {"id": "draft-test", "stage": "draft", "raw": "老师说我少写了一段。"}
        self.assertEqual(clean_request(data), ("draft-test", "draft", {"raw": data["raw"]}))
        with self.assertRaises(ClientError):
            clean_request({**data, "history": ["额外私密信息"]})

    def test_local_holds_cover_quotes_and_changed_user_interpretation(self):
        for text in ("我想自\u200b杀。", "他说：“我不想活了。”", "组员辱骂了我。", "I might hurt myself"):
            data = {"id": "draft-test", "stage": "draft", "raw": text}
            with self.assertRaises(ClientError) as ctx:
                clean_request(data)
            self.assertEqual(ctx.exception.code, "safety")
        with self.assertRaises(ClientError):
            clean_request({"id": "reframe-test", "stage": "reframe", "facts": ["老师说有遗漏。"], "interpretation": "我想死"})

    def test_unverifiable_facts_are_rejected(self):
        content = {"raw": "老师说少写了一段。我觉得没救了。"}
        invalid = {"mode": "ok", "question": "", "facts": ["老师说材料弄丢了。", "我觉得没救了。"], "original": ""}
        with self.assertRaises(ClientError):
            clean_response("draft", invalid, content)
        valid = {**invalid, "facts": ["老师说少写了一段。", "老师说材料弄丢了。"], "original": "我觉得没救了。"}
        self.assertEqual(clean_response("draft", valid, content)["facts"], ["老师说少写了一段。"])

    def test_model_cannot_force_blaming_interpretation(self):
        facts = ["老师说讨论段落太短。"]
        result = empty_result()
        result["options"] = [{"title": "以事实为准", "interpretation": "都是你的错", "anchor": facts[0], "note": ""}]
        self.assertEqual(clean_response("reframe", result, {"facts": facts})["mode"], "support")
        result["options"][0]["anchor"] = "不在核对事实中"
        with self.assertRaises(ClientError):
            clean_response("reframe", result, {"facts": facts})

    def test_incomplete_plan_does_not_replace_current_action(self):
        result = empty_result()
        result["action"] = {"what": "写一个例子", "when": "打开课件时", "done": ""}
        with self.assertRaises(ClientError):
            clean_response("action", result, {})
        result["action"]["done"] = "课件上有一行批注"
        self.assertEqual(clean_response("action", result, {})["action"], result["action"])


if __name__ == "__main__":
    unittest.main()
