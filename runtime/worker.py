"""Run a declared Python action inside the selected plugin environment."""
import importlib
import json
import sys
from pathlib import Path


class UI:
    def __init__(self, request):
        self.values = request["values"]
        self.selected = request.get("selected", {})
        self.row = request.get("row")
        self.state = request.get("state", {})
        self.event = request.get("event")

    @staticmethod
    def send(kind, value):
        print("@@gjx " + json.dumps(dict(kind=kind, value=value), ensure_ascii=False,
                                    allow_nan=False), flush=True)

    def set(self, name, value):
        self.send("set", [name, value])

    def choices(self, name, items):
        self.send("choices", [name,items])

    def progress(self, value):
        self.send("progress", value)

    def rows(self, name, rows, mode="replace"):
        self.send("rows", [name, rows, mode])

    def notice(self, text):
        self.send("notice", str(text))


def main():
    request = json.load(sys.stdin)
    sys.path.insert(0, str(Path.cwd()))
    module, func = request["handler"].split(":")
    ui = UI(request)
    getattr(importlib.import_module(module),func)(ui)
    ui.send("state", ui.state)


if __name__ == "__main__":
    main()
