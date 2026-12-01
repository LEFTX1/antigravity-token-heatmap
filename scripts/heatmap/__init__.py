"""Antigravity Token Heatmap telemetry package."""

from __future__ import annotations

from . import constants
from .aggregator import collect_heatmap_data, get_single_session_detail
from .live_sessions import collect_live_sessions, get_single_session_curve
from .metadata import (
    classify_conv_archetype,
    clean_ai_reply_text,
    clean_user_prompt_body,
    compile_user_wildcard,
)
from .parser import parse_transcript
from .storage import _MEM_CACHE, get_data_dir, load_ui_prefs, save_ui_prefs
from .updater import apply_plugin_update, check_plugin_update

APP_DATA_ROOTS = constants.APP_DATA_ROOTS

__all__ = [
    "APP_DATA_ROOTS",
    "_MEM_CACHE",
    "apply_plugin_update",
    "check_plugin_update",
    "classify_conv_archetype",
    "clean_ai_reply_text",
    "clean_user_prompt_body",
    "collect_heatmap_data",
    "collect_live_sessions",
    "compile_user_wildcard",
    "get_data_dir",
    "get_single_session_curve",
    "get_single_session_detail",
    "load_ui_prefs",
    "parse_transcript",
    "save_ui_prefs",
]
