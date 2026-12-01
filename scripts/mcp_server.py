import argparse
import base64
import importlib
import os
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime

try:
    from mcp import types
    from mcp.server.fastmcp import FastMCP
except ImportError:
    subprocess.check_call(
        [sys.executable, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", "mcp>=1.2.0"]
    )
    importlib.invalidate_caches()
    from mcp import types
    from mcp.server.fastmcp import FastMCP

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PLUGIN_ROOT = os.path.dirname(SCRIPT_DIR)
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import heatmap as heatmap_stats  # noqa: E402
from heatmap import updater as hm_updater  # noqa: E402

UI_HTML_PATH = os.path.join(PLUGIN_ROOT, "ui", "app.html")
_UI_REV = int(os.path.getmtime(UI_HTML_PATH)) if os.path.exists(UI_HTML_PATH) else 1
APP_URI = f"ui://token-heatmap/app-v{_UI_REV}.html"
SERVER_VERSION = str(hm_updater.BOOT_VERSION or hm_updater.read_local_manifest(PLUGIN_ROOT).get("version") or "").strip()

PANE_META = {
    "ui": {"resourceUri": APP_URI},
    "com.google.antigravity/ui": {
        "entrypoints": [
            {"type": "aux_pane", "title": "Token 热力图"},
            {"type": "global", "title": "Token 热力图"},
        ]
    },
}
APP_ONLY_META = {"ui": {"visibility": ["app"]}}

DATA_DIR = heatmap_stats.get_data_dir()
mcp = FastMCP("token-heatmap")


def _fmt_summary(data: dict) -> str:
    s = data.get("summary") or {}
    t = data.get("tools") or {}
    lev = data.get("leverage") or {}
    peak = data.get("peakDay") or {}
    chrono = data.get("chronotype") or {}
    peak_txt = f"{peak.get('date')} ({peak.get('fresh', 0):,} 新消耗)" if peak else "暂无"
    return (
        f"Token 战绩墙：累计活跃 {s.get('activeDays', 0)} 天（当前连击 {s.get('currentStreak', 0)} 天 / 最长 {s.get('longestStreak', 0)} 天），"
        f"共 {s.get('totalCalls', 0):,} 次交互；生成输出 {s.get('totalOutput', 0):,} Tokens，"
        f"总吞吐 {s.get('totalProcessed', 0):,} Tokens（缓存命中 {s.get('cacheHitRate', 0)}% · 源码写入 {t.get('writes', 0):,} 次 · 编辑命中 {lev.get('editHitRate', 100)}%）。"
        f"最肝一天：{peak_txt}；作息类型：{chrono.get('title', '')}。"
    )


@mcp.resource(
    APP_URI,
    name="Token 热力图与战绩墙",
    description="GitHub 风格年度 Token 贡献热力图、连续打卡成就、24 小时作息指纹与可导出纪念海报。",
    mime_type="text/html;profile=mcp-app",
    meta={"ui": {"prefersBorder": False}},
)
def heatmap_app_html() -> str:
    with open(UI_HTML_PATH, "r", encoding="utf-8") as f:
        return f.read()


@mcp.tool(
    name="open_token_heatmap",
    title="打开 Token 热力图与战绩墙",
    description="展示 GitHub 风格历史 Token 贡献热力图、连续打卡成就、24 小时作息指纹及纪念战报导出。",
    meta=PANE_META,
)
def open_token_heatmap() -> types.CallToolResult:
    data = heatmap_stats.collect_heatmap_data(DATA_DIR)
    if SERVER_VERSION:
        data["server_version"] = SERVER_VERSION
    return types.CallToolResult(
        content=[types.TextContent(type="text", text=_fmt_summary(data))],
        structuredContent=data,
    )


@mcp.tool(
    name="get_heatmap_data",
    title="获取热力图最新统计数据",
    description="供前端刷新热力图与时间窗筛选统计。",
    meta=APP_ONLY_META,
)
def get_heatmap_data(window_days: int = 0) -> types.CallToolResult:
    data = heatmap_stats.collect_heatmap_data(DATA_DIR, window_days=window_days)
    if SERVER_VERSION:
        data["server_version"] = SERVER_VERSION
    return types.CallToolResult(
        content=[types.TextContent(type="text", text=_fmt_summary(data))],
        structuredContent=data,
    )


@mcp.tool(
    name="get_session_detail",
    title="按需加载单场对话完整解剖数据",
    description="供前端 Command-K 或榜单按需查询任意历史对话详细构成。",
    meta=APP_ONLY_META,
)
def get_session_detail(conv_id: str) -> types.CallToolResult:
    detail = heatmap_stats.get_single_session_detail(DATA_DIR, conv_id=conv_id)
    if not detail:
        return types.CallToolResult(
            content=[types.TextContent(type="text", text="未找到对应对话明细")],
            isError=True,
        )
    return types.CallToolResult(
        content=[types.TextContent(type="text", text=f"已加载：{detail.get('title', conv_id)}")],
        structuredContent=detail,
    )


@mcp.tool(
    name="get_live_sessions",
    title="实时获取运行中对话与 Token 生命曲线",
    description="供前端实时轮询运行中对话列表、多维排序及选中对话的诞生至当前 Token 消耗曲线。",
    meta=APP_ONLY_META,
)
def get_live_sessions(
    scope: str = "running",
    sort_by: str = "fresh",
    sort_dir: str = "desc",
    include_subagents: bool = True,
    selected_id: str = "",
    query: str = "",
    pin_running: bool = True,
) -> types.CallToolResult:
    payload = heatmap_stats.collect_live_sessions(
        DATA_DIR,
        scope=scope,
        sort_by=sort_by,
        sort_dir=sort_dir,
        include_subagents=include_subagents,
        selected_id=selected_id,
        query=query,
        pin_running=pin_running,
    )
    cnt = (payload.get("counts") or {}).get("running", 0)
    return types.CallToolResult(
        content=[types.TextContent(type="text", text=f"实时会话：运行中 {cnt} 场")],
        structuredContent=payload,
    )


@mcp.tool(
    name="get_session_curve",
    title="按需加载单场对话完整诞生曲线",
    description="供前端实时绘制任意对话从诞生之初开始的 Token 消耗曲线与上下文水位曲线（支持步进窗口放大）。",
    meta=APP_ONLY_META,
)
def get_session_curve(
    conv_id: str,
    include_subagents: bool = True,
    start_step: int = None,
    end_step: int = None,
) -> types.CallToolResult:
    curve = heatmap_stats.get_single_session_curve(
        conv_id=conv_id,
        include_subagents=include_subagents,
        start_step=start_step,
        end_step=end_step,
    )
    if not curve:
        return types.CallToolResult(
            content=[types.TextContent(type="text", text="未找到对应对话曲线")],
            isError=True,
        )
    return types.CallToolResult(
        content=[types.TextContent(type="text", text=f"已加载曲线：{curve.get('title', conv_id)}")],
        structuredContent=curve,
    )


@mcp.tool(
    name="save_ui_prefs",
    title="保存热力图视觉、主题、模块折叠与自定义词偏好",
    description="持久化前端滑块颗粒度、夜间/日间主题、模块收起展开状态、置顶勋章及自定义常用指令通配符，跨会话及更新永久记忆。",
    meta=APP_ONLY_META,
)
def save_ui_prefs(
    granularity: int = None,
    theme_mode: str = None,
    custom_phrases: list[str] = None,
    custom_ai_phrases: list[str] = None,
    collapsed_sections: list[str] = None,
    pinned_badges: list[str] = None,
) -> types.CallToolResult:
    prefs = heatmap_stats.save_ui_prefs(
        DATA_DIR,
        granularity=granularity,
        theme_mode=theme_mode,
        custom_phrases=custom_phrases,
        custom_ai_phrases=custom_ai_phrases,
        collapsed_sections=collapsed_sections,
        pinned_badges=pinned_badges,
    )
    return types.CallToolResult(
        content=[types.TextContent(type="text", text=f"已保存偏好：granularity={prefs['granularity']} theme={prefs['themeMode']}")],
        structuredContent=prefs,
    )


@mcp.tool(
    name="save_poster_png",
    title="保存纪念海报 PNG 到系统图片文件夹",
    description="将前端绘制的高清战绩纪念海报保存至用户图片文件夹。",
    meta=APP_ONLY_META,
)
def save_poster_png(data_url: str) -> types.CallToolResult:
    prefix = "data:image/png;base64,"
    if not data_url or not data_url.startswith(prefix):
        return types.CallToolResult(
            isError=True,
            content=[types.TextContent(type="text", text="无效的 PNG 图片数据")],
        )
    b64_part = data_url[len(prefix) :]
    if len(b64_part) > 10 * 1024 * 1024:
        return types.CallToolResult(
            isError=True,
            content=[types.TextContent(type="text", text="图片体积超出限制")],
        )
    raw = base64.b64decode(b64_part)
    pics_dir = os.path.join(os.path.expanduser("~"), "Pictures", "Antigravity-Heatmaps")
    os.makedirs(pics_dir, exist_ok=True)
    fname = f"antigravity-heatmap-{datetime.now().strftime('%Y%m%d-%H%M%S')}.png"
    out_path = os.path.join(pics_dir, fname)
    with open(out_path, "wb") as f:
        f.write(raw)
    return types.CallToolResult(
        content=[types.TextContent(type="text", text=f"已保存到：{out_path}")],
        structuredContent={"savedPath": out_path, "bytes": len(raw)},
    )


@mcp.tool(
    name="copy_poster_clipboard",
    title="复制纪念海报 PNG 到系统剪贴板",
    description="将前端绘制的高清战绩纪念海报直接写入系统剪贴板，支持微信/QQ/飞书等直接粘贴。",
    meta=APP_ONLY_META,
)
def copy_poster_clipboard(data_url: str) -> types.CallToolResult:
    prefix = "data:image/png;base64,"
    if not data_url or not data_url.startswith(prefix):
        return types.CallToolResult(
            isError=True,
            content=[types.TextContent(type="text", text="无效的 PNG 图片数据")],
        )
    b64_part = data_url[len(prefix) :]
    if len(b64_part) > 12 * 1024 * 1024:
        return types.CallToolResult(
            isError=True,
            content=[types.TextContent(type="text", text="图片体积超出限制")],
        )
    raw = base64.b64decode(b64_part)
    tmp_path = None
    try:
        fd, tmp_path = tempfile.mkstemp(prefix="agy_poster_", suffix=".png")
        with os.fdopen(fd, "wb") as f:
            f.write(raw)

        if sys.platform == "win32":
            ps_script = (
                "Add-Type -AssemblyName System.Windows.Forms, System.Drawing; "
                "$bytes = [System.IO.File]::ReadAllBytes($env:AGY_CLIP_PNG); "
                "$ms = New-Object System.IO.MemoryStream(,$bytes); "
                "$img = [System.Drawing.Image]::FromStream($ms); "
                "$bmp = New-Object System.Drawing.Bitmap($img); "
                "[System.Windows.Forms.Clipboard]::SetImage($bmp); "
                "$img.Dispose(); $ms.Dispose();"
            )
            env = os.environ.copy()
            env["AGY_CLIP_PNG"] = tmp_path
            proc = subprocess.run(
                ["powershell", "-NoProfile", "-STA", "-Command", ps_script],
                env=env,
                capture_output=True,
                text=True,
                timeout=10,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            if proc.returncode != 0:
                err_msg = (proc.stderr or proc.stdout or "Clipboard failed").strip()
                return types.CallToolResult(
                    isError=True,
                    content=[types.TextContent(type="text", text=f"写入剪贴板失败：{err_msg}")],
                )
        elif sys.platform == "darwin":
            safe_p = tmp_path.replace('"', '\\"')
            proc = subprocess.run(
                ["osascript", "-e", f'set the clipboard to (read (POSIX file "{safe_p}") as «class PNGf»)'],
                capture_output=True,
                text=True,
                timeout=10,
            )
            if proc.returncode != 0:
                return types.CallToolResult(
                    isError=True,
                    content=[types.TextContent(type="text", text=f"写入 macOS 剪贴板失败：{proc.stderr.strip()}")],
                )
        elif shutil.which("wl-copy"):
            with open(tmp_path, "rb") as img_f:
                proc = subprocess.run(["wl-copy", "--type", "image/png"], stdin=img_f, capture_output=True, timeout=10)
            if proc.returncode != 0:
                return types.CallToolResult(
                    isError=True,
                    content=[types.TextContent(type="text", text="写入 Wayland 剪贴板失败，请使用「保存到图片目录」")],
                )
        elif shutil.which("xclip"):
            proc = subprocess.run(
                ["xclip", "-selection", "clipboard", "-t", "image/png", "-i", tmp_path],
                capture_output=True,
                text=True,
                timeout=10,
            )
            if proc.returncode != 0:
                return types.CallToolResult(
                    isError=True,
                    content=[types.TextContent(type="text", text="写入 X11 剪贴板失败，请使用「保存到图片目录」")],
                )
        else:
            return types.CallToolResult(
                isError=True,
                content=[types.TextContent(type="text", text="当前系统请使用浏览器快捷键或下载保存")],
            )
        return types.CallToolResult(
            content=[types.TextContent(type="text", text="已复制高清海报到系统剪贴板，可直接 Ctrl+V 粘贴")],
            structuredContent={"copied": True, "bytes": len(raw)},
        )
    except Exception as exc:
        return types.CallToolResult(
            isError=True,
            content=[types.TextContent(type="text", text=f"复制失败：{exc}")],
        )
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass


@mcp.tool(
    name="check_plugin_update",
    title="检查插件版本更新",
    description="检查 GitHub 仓库是否存在新版本，用于界面展示 NEW 徽标与更新摘要。",
    meta=APP_ONLY_META,
)
def check_plugin_update(force: bool = False) -> types.CallToolResult:
    info = heatmap_stats.check_plugin_update(DATA_DIR, force=bool(force))
    txt = (
        f"发现新版 v{info.get('latest_version')}（当前 v{info.get('current_version')}）"
        if info.get("has_update")
        else f"当前版本 v{info.get('current_version')}"
    )
    return types.CallToolResult(
        content=[types.TextContent(type="text", text=txt)],
        structuredContent=info,
    )


@mcp.tool(
    name="apply_plugin_update",
    title="一键安装插件更新",
    description="从 GitHub 拉取最新版本并安全更新本地插件文件（严格保留 data/ 缓存与偏好）。",
    meta=APP_ONLY_META,
)
def apply_plugin_update() -> types.CallToolResult:
    res = heatmap_stats.apply_plugin_update(DATA_DIR)
    return types.CallToolResult(
        isError=not bool(res.get("ok")),
        content=[types.TextContent(type="text", text=str(res.get("message") or res.get("error") or ""))],
        structuredContent=res,
    )


def main():
    global DATA_DIR
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("--data_dir", default=None)
    args, _ = parser.parse_known_args()
    DATA_DIR = heatmap_stats.get_data_dir(args.data_dir)
    mcp.run(transport="stdio")


if __name__ == "__main__":
    main()
