"""Local telemetry disk cache, in-memory memoization, and UI preferences persistence."""

from __future__ import annotations

import json
import os
import re
from typing import Any

from .constants import CACHE_FILENAME, CACHE_VERSION, PLUGIN_ROOT

_MEM_CACHE: dict[str, Any] = {}


def get_data_dir(explicit_dir: str | None = None) -> str:
    """Resolve and ensure the local plugin data directory exists."""
    data_dir = explicit_dir or os.environ.get("PLUGIN_DATA") or os.path.join(PLUGIN_ROOT, "data")
    os.makedirs(data_dir, exist_ok=True)
    return data_dir


def load_disk_cache(data_dir: str | None = None) -> dict[str, Any]:
    """Load parsed transcript cache from disk if available."""
    cache_path = os.path.join(get_data_dir(data_dir), CACHE_FILENAME)
    if os.path.exists(cache_path):
        try:
            with open(cache_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict):
                return data
        except Exception:
            pass
    return {}


def save_disk_cache(data_dir: str | None, cache: dict[str, Any]) -> None:
    """Atomically persist the current cache and purge obsolete cache versions."""
    dd = get_data_dir(data_dir)
    cache_path = os.path.join(dd, CACHE_FILENAME)
    tmp_path = f"{cache_path}.{os.getpid()}.tmp"
    try:
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(cache, f, ensure_ascii=False)
        os.replace(tmp_path, cache_path)
        for old_v in range(2, CACHE_VERSION):
            old_p = os.path.join(dd, f"transcript_cache_v{old_v}.json")
            if os.path.exists(old_p):
                try:
                    os.remove(old_p)
                except OSError:
                    pass
    except Exception:
        pass


def normalize_custom_phrases(items: Any) -> list[str]:
    """Sanitize user-defined wildcard rules (non-empty, <=24 chars, max 12 unique items)."""
    if not isinstance(items, (list, tuple)):
        return []
    out: list[str] = []
    seen: set[str] = set()
    for raw in items:
        s = str(raw or "").strip()
        if not s or len(s) > 24:
            continue
        low = s.lower()
        if low in seen:
            continue
        seen.add(low)
        out.append(s)
        if len(out) >= 12:
            break
    return out


_ID_TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{1,48}$")


def normalize_id_list(items: Any, max_items: int = 32) -> list[str]:
    """Sanitize a list of UI section or badge IDs."""
    if not isinstance(items, (list, tuple)):
        return []
    out: list[str] = []
    seen: set[str] = set()
    for raw in items:
        s = str(raw or "").strip()
        if not s or not _ID_TOKEN_RE.fullmatch(s) or s in seen:
            continue
        seen.add(s)
        out.append(s)
        if len(out) >= max_items:
            break
    return out


def load_ui_prefs(data_dir: str | None = None) -> dict[str, Any]:
    """Load persisted slider granularity, theme mode, wildcards, collapsed sections, and pinned badges."""
    p = os.path.join(get_data_dir(data_dir), "prefs.json")
    try:
        with open(p, "r", encoding="utf-8") as f:
            raw = json.load(f)
        if isinstance(raw, dict):
            g = raw.get("granularity", 50)
            tm = raw.get("themeMode", "auto")
            if tm not in ("auto", "dark", "light"):
                tm = "auto"
            cp = normalize_custom_phrases(raw.get("customPhrases"))
            ca = normalize_custom_phrases(raw.get("customAiPhrases"))
            cs = normalize_id_list(raw.get("collapsedSections"), 32)
            pb = normalize_id_list(raw.get("pinnedBadges"), 3)
            return {
                "granularity": max(0, min(100, int(g))),
                "themeMode": tm,
                "customPhrases": cp,
                "customAiPhrases": ca,
                "collapsedSections": cs,
                "pinnedBadges": pb,
                "saved": True,
            }
    except Exception:
        pass
    return {
        "granularity": 50,
        "themeMode": "auto",
        "customPhrases": [],
        "customAiPhrases": [],
        "collapsedSections": [],
        "pinnedBadges": [],
        "saved": False,
    }


def save_ui_prefs(
    data_dir: str | None = None,
    granularity: int | None = None,
    theme_mode: str | None = None,
    custom_phrases: list[str] | None = None,
    custom_ai_phrases: list[str] | None = None,
    collapsed_sections: list[str] | None = None,
    pinned_badges: list[str] | None = None,
) -> dict[str, Any]:
    """Atomically save UI preferences and invalidate memoized window payloads."""
    cur = load_ui_prefs(data_dir)
    if granularity is not None:
        cur["granularity"] = max(0, min(100, int(granularity)))
    if theme_mode in ("auto", "dark", "light"):
        cur["themeMode"] = theme_mode
    if custom_phrases is not None:
        cur["customPhrases"] = normalize_custom_phrases(custom_phrases)
    if custom_ai_phrases is not None:
        cur["customAiPhrases"] = normalize_custom_phrases(custom_ai_phrases)
    if collapsed_sections is not None:
        cur["collapsedSections"] = normalize_id_list(collapsed_sections, 32)
    if pinned_badges is not None:
        cur["pinnedBadges"] = normalize_id_list(pinned_badges, 3)
    cur["saved"] = True

    p = os.path.join(get_data_dir(data_dir), "prefs.json")
    tmp = f"{p}.{os.getpid()}.tmp"
    try:
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(
                {
                    "granularity": cur["granularity"],
                    "themeMode": cur["themeMode"],
                    "customPhrases": cur["customPhrases"],
                    "customAiPhrases": cur["customAiPhrases"],
                    "collapsedSections": cur["collapsedSections"],
                    "pinnedBadges": cur["pinnedBadges"],
                },
                f,
                ensure_ascii=False,
            )
        os.replace(tmp, p)
    except Exception:
        pass
    _MEM_CACHE.pop("results", None)
    return cur
