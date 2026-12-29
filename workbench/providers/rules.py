import json


def call_api(prompt,options,context):
    return {"output":json.dumps({"kind":"deterministic","variant":options["config"]["variant"]})}
