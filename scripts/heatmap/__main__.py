"""CLI entry point for inspecting heatmap telemetry (`python -m heatmap [--brief] [--window 0|7|30]`)."""

from __future__ import annotations

import json
import sys

from .aggregator import collect_heatmap_data


def main() -> None:
    wd = 0
    if "--window" in sys.argv:
        try:
            wd = int(sys.argv[sys.argv.index("--window") + 1])
        except Exception:
            wd = 0
    res = collect_heatmap_data(window_days=wd)
    if "--brief" in sys.argv:
        raw_sz = len(json.dumps(res, ensure_ascii=False).encode("utf-8"))
        brief = {
            "windowDays": res.get("windowDays"),
            "payloadBytes": raw_sz,
            "summary": res.get("summary"),
            "projects": res.get("projects"),
            "archetypes": res.get("archetypes"),
            "autonomy": res.get("autonomy"),
            "promptPhrases": res.get("promptPhrases"),
            "aiPhrases": res.get("aiPhrases"),
            "convDetailsCount": len(res.get("convDetails") or {}),
            "convIndexCount": len(res.get("convIndex") or []),
        }
        print(json.dumps(brief, ensure_ascii=False, indent=2))
    else:
        print(json.dumps({k: v for k, v in res.items() if k != "days"}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
