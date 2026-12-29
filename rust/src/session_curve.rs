use crate::curve_analytics::{
    annotate_surges_and_turns, compute_compaction_eta, compute_trailing_rate,
    downsample_curve_points, CurveEvent, CurveTurn,
};
use crate::live_state::{normalize_max_context_tokens, now_epoch};
use crate::metadata::{
    calc_model_usd, canonical_model, clean_user_prompt_body, clean_user_prompt_snippet,
    parse_iso_epoch, round_dp,
};
use crate::storage::{mem_cache, mtime_f64, val_to_i64};
use memchr::{memchr_iter, memmem};
use regex::Regex;
use serde::de::{self, Deserializer, IgnoredAny, MapAccess, SeqAccess, Visitor};
use serde::Deserialize;
use serde_json::{json, Value};
use std::borrow::Cow;
use std::collections::{HashMap, HashSet};
use std::fmt;
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

struct CurveFinders {
    input_tokens: memmem::Finder<'static>,
    output_tokens: memmem::Finder<'static>,
    cache_read: memmem::Finder<'static>,
    user_input: memmem::Finder<'static>,
    user_explicit: memmem::Finder<'static>,
    checkpoint: memmem::Finder<'static>,
    model: memmem::Finder<'static>,
    created_at: memmem::Finder<'static>,
    step_index: memmem::Finder<'static>,
    tool_calls: memmem::Finder<'static>,
    thinking: memmem::Finder<'static>,
    error: memmem::Finder<'static>,
}

fn curve_finders() -> &'static CurveFinders {
    static F: OnceLock<CurveFinders> = OnceLock::new();
    F.get_or_init(|| CurveFinders {
        input_tokens: memmem::Finder::new(b"\"input_tokens\""),
        output_tokens: memmem::Finder::new(b"\"output_tokens\""),
        cache_read: memmem::Finder::new(b"\"cache_read_tokens\""),
        user_input: memmem::Finder::new(b"\"USER_INPUT\""),
        user_explicit: memmem::Finder::new(b"\"USER_EXPLICIT\""),
        checkpoint: memmem::Finder::new(b"\"CHECKPOINT\""),
        model: memmem::Finder::new(b"\"model\""),
        created_at: memmem::Finder::new(b"\"created_at\""),
        step_index: memmem::Finder::new(b"\"step_index\""),
        tool_calls: memmem::Finder::new(b"\"tool_calls\""),
        thinking: memmem::Finder::new(b"\"thinking\""),
        error: memmem::Finder::new(b"\"error\""),
    })
}

#[derive(Default)]
struct CurveLenientStr<'a>(Option<Cow<'a, str>>);
impl<'de: 'a, 'a> Deserialize<'de> for CurveLenientStr<'a> {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = CurveLenientStr<'de>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result { write!(f, "opt str") }
            fn visit_borrowed_str<E: de::Error>(self, v: &'de str) -> Result<Self::Value, E> { Ok(CurveLenientStr(Some(Cow::Borrowed(v)))) }
            fn visit_str<E: de::Error>(self, v: &str) -> Result<Self::Value, E> { Ok(CurveLenientStr(Some(Cow::Owned(v.to_string())))) }
            fn visit_string<E: de::Error>(self, v: String) -> Result<Self::Value, E> { Ok(CurveLenientStr(Some(Cow::Owned(v)))) }
            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> { Ok(CurveLenientStr(None)) }
            fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> { Ok(CurveLenientStr(None)) }
            fn visit_bool<E: de::Error>(self, _: bool) -> Result<Self::Value, E> { Ok(CurveLenientStr(None)) }
            fn visit_i64<E: de::Error>(self, _: i64) -> Result<Self::Value, E> { Ok(CurveLenientStr(None)) }
            fn visit_u64<E: de::Error>(self, _: u64) -> Result<Self::Value, E> { Ok(CurveLenientStr(None)) }
            fn visit_f64<E: de::Error>(self, _: f64) -> Result<Self::Value, E> { Ok(CurveLenientStr(None)) }
            fn visit_seq<A: SeqAccess<'de>>(self, mut s: A) -> Result<Self::Value, A::Error> { while s.next_element::<IgnoredAny>()?.is_some() {} Ok(CurveLenientStr(None)) }
            fn visit_map<A: MapAccess<'de>>(self, mut m: A) -> Result<Self::Value, A::Error> { while m.next_entry::<IgnoredAny, IgnoredAny>()?.is_some() {} Ok(CurveLenientStr(None)) }
        }
        d.deserialize_any(V)
    }
}

#[derive(Default, Clone, Copy)]
struct CurveOptI64(Option<i64>);
impl<'de> Deserialize<'de> for CurveOptI64 {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = CurveOptI64;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result { write!(f, "opt i64") }
            fn visit_i64<E: de::Error>(self, v: i64) -> Result<Self::Value, E> { Ok(CurveOptI64(Some(v))) }
            fn visit_u64<E: de::Error>(self, v: u64) -> Result<Self::Value, E> { Ok(CurveOptI64(Some(v as i64))) }
            fn visit_f64<E: de::Error>(self, v: f64) -> Result<Self::Value, E> { Ok(CurveOptI64(Some(v as i64))) }
            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> { Ok(CurveOptI64(None)) }
            fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> { Ok(CurveOptI64(None)) }
            fn visit_bool<E: de::Error>(self, _: bool) -> Result<Self::Value, E> { Ok(CurveOptI64(None)) }
            fn visit_str<E: de::Error>(self, _: &str) -> Result<Self::Value, E> { Ok(CurveOptI64(None)) }
            fn visit_seq<A: SeqAccess<'de>>(self, mut s: A) -> Result<Self::Value, A::Error> { while s.next_element::<IgnoredAny>()?.is_some() {} Ok(CurveOptI64(None)) }
            fn visit_map<A: MapAccess<'de>>(self, mut m: A) -> Result<Self::Value, A::Error> { while m.next_entry::<IgnoredAny, IgnoredAny>()?.is_some() {} Ok(CurveOptI64(None)) }
        }
        d.deserialize_any(V)
    }
}

#[derive(Default, Clone, Copy)]
struct CurveTruthy(bool);
impl<'de> Deserialize<'de> for CurveTruthy {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = CurveTruthy;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result { write!(f, "truthy") }
            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> { Ok(CurveTruthy(false)) }
            fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> { Ok(CurveTruthy(false)) }
            fn visit_bool<E: de::Error>(self, v: bool) -> Result<Self::Value, E> { Ok(CurveTruthy(v)) }
            fn visit_i64<E: de::Error>(self, v: i64) -> Result<Self::Value, E> { Ok(CurveTruthy(v != 0)) }
            fn visit_u64<E: de::Error>(self, v: u64) -> Result<Self::Value, E> { Ok(CurveTruthy(v != 0)) }
            fn visit_f64<E: de::Error>(self, v: f64) -> Result<Self::Value, E> { Ok(CurveTruthy(v != 0.0)) }
            fn visit_str<E: de::Error>(self, v: &str) -> Result<Self::Value, E> { Ok(CurveTruthy(!v.trim().is_empty())) }
            fn visit_seq<A: SeqAccess<'de>>(self, mut s: A) -> Result<Self::Value, A::Error> {
                let mut any = false;
                while s.next_element::<IgnoredAny>()?.is_some() { any = true; }
                Ok(CurveTruthy(any))
            }
            fn visit_map<A: MapAccess<'de>>(self, mut m: A) -> Result<Self::Value, A::Error> {
                let mut any = false;
                while m.next_entry::<IgnoredAny, IgnoredAny>()?.is_some() { any = true; }
                Ok(CurveTruthy(any))
            }
        }
        d.deserialize_any(V)
    }
}

#[derive(Default)]
struct CurveToolInnerName(Option<String>);
impl<'de> Deserialize<'de> for CurveToolInnerName {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = CurveToolInnerName;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result { write!(f, "tool inner") }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                let mut nm = None;
                while let Some(k) = map.next_key::<Cow<'de, str>>()? {
                    if k.as_ref() == "name" {
                        nm = map.next_value::<CurveLenientStr<'de>>()?.0.map(|c| c.into_owned());
                    } else {
                        let _ = map.next_value::<IgnoredAny>()?;
                    }
                }
                Ok(CurveToolInnerName(nm))
            }
            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> { Ok(CurveToolInnerName(None)) }
            fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> { Ok(CurveToolInnerName(None)) }
            fn visit_bool<E: de::Error>(self, _: bool) -> Result<Self::Value, E> { Ok(CurveToolInnerName(None)) }
            fn visit_i64<E: de::Error>(self, _: i64) -> Result<Self::Value, E> { Ok(CurveToolInnerName(None)) }
            fn visit_u64<E: de::Error>(self, _: u64) -> Result<Self::Value, E> { Ok(CurveToolInnerName(None)) }
            fn visit_f64<E: de::Error>(self, _: f64) -> Result<Self::Value, E> { Ok(CurveToolInnerName(None)) }
            fn visit_str<E: de::Error>(self, _: &str) -> Result<Self::Value, E> { Ok(CurveToolInnerName(None)) }
            fn visit_seq<A: SeqAccess<'de>>(self, mut s: A) -> Result<Self::Value, A::Error> { while s.next_element::<IgnoredAny>()?.is_some() {} Ok(CurveToolInnerName(None)) }
        }
        d.deserialize_any(V)
    }
}

#[derive(Default)]
struct CurveToolItemName(Option<String>);
impl<'de> Deserialize<'de> for CurveToolItemName {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = CurveToolItemName;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result { write!(f, "tool item") }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                let mut nm: Option<String> = None;
                let mut inner_nm: Option<String> = None;
                while let Some(k) = map.next_key::<Cow<'de, str>>()? {
                    match k.as_ref() {
                        "name" => nm = map.next_value::<CurveLenientStr<'de>>()?.0.map(|c| c.into_owned()),
                        "tool" => inner_nm = map.next_value::<CurveToolInnerName>()?.0,
                        _ => { let _ = map.next_value::<IgnoredAny>()?; }
                    }
                }
                let out = nm.filter(|s| !s.is_empty()).or_else(|| inner_nm.filter(|s| !s.is_empty()));
                Ok(CurveToolItemName(out))
            }
            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> { Ok(CurveToolItemName(None)) }
            fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> { Ok(CurveToolItemName(None)) }
            fn visit_bool<E: de::Error>(self, _: bool) -> Result<Self::Value, E> { Ok(CurveToolItemName(None)) }
            fn visit_i64<E: de::Error>(self, _: i64) -> Result<Self::Value, E> { Ok(CurveToolItemName(None)) }
            fn visit_u64<E: de::Error>(self, _: u64) -> Result<Self::Value, E> { Ok(CurveToolItemName(None)) }
            fn visit_f64<E: de::Error>(self, _: f64) -> Result<Self::Value, E> { Ok(CurveToolItemName(None)) }
            fn visit_str<E: de::Error>(self, _: &str) -> Result<Self::Value, E> { Ok(CurveToolItemName(None)) }
            fn visit_seq<A: SeqAccess<'de>>(self, mut s: A) -> Result<Self::Value, A::Error> { while s.next_element::<IgnoredAny>()?.is_some() {} Ok(CurveToolItemName(None)) }
        }
        d.deserialize_any(V)
    }
}

#[derive(Default)]
struct CurveToolNames(Vec<String>);
impl<'de> Deserialize<'de> for CurveToolNames {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = CurveToolNames;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result { write!(f, "tool_calls") }
            fn visit_seq<A: SeqAccess<'de>>(self, mut s: A) -> Result<Self::Value, A::Error> {
                let mut v = Vec::new();
                while let Some(item) = s.next_element::<CurveToolItemName>()? {
                    if let Some(nm) = item.0 {
                        if v.len() < 8 {
                            v.push(nm);
                        }
                    }
                }
                Ok(CurveToolNames(v))
            }
            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> { Ok(CurveToolNames(Vec::new())) }
            fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> { Ok(CurveToolNames(Vec::new())) }
            fn visit_bool<E: de::Error>(self, _: bool) -> Result<Self::Value, E> { Ok(CurveToolNames(Vec::new())) }
            fn visit_i64<E: de::Error>(self, _: i64) -> Result<Self::Value, E> { Ok(CurveToolNames(Vec::new())) }
            fn visit_u64<E: de::Error>(self, _: u64) -> Result<Self::Value, E> { Ok(CurveToolNames(Vec::new())) }
            fn visit_f64<E: de::Error>(self, _: f64) -> Result<Self::Value, E> { Ok(CurveToolNames(Vec::new())) }
            fn visit_str<E: de::Error>(self, _: &str) -> Result<Self::Value, E> { Ok(CurveToolNames(Vec::new())) }
            fn visit_map<A: MapAccess<'de>>(self, mut m: A) -> Result<Self::Value, A::Error> { while m.next_entry::<IgnoredAny, IgnoredAny>()?.is_some() {} Ok(CurveToolNames(Vec::new())) }
        }
        d.deserialize_any(V)
    }
}

#[derive(Default)]
struct RawCurveLine<'a> {
    created_at: Option<Cow<'a, str>>,
    step_index: Option<i64>,
    model: Option<Cow<'a, str>>,
    typ: Option<Cow<'a, str>>,
    source: Option<Cow<'a, str>>,
    status: Option<Cow<'a, str>>,
    content: Option<Cow<'a, str>>,
    input_tokens: i64,
    cache_read_tokens: i64,
    output_tokens: i64,
    has_thinking: bool,
    has_error: bool,
    tool_names: Vec<String>,
}

impl<'de: 'a, 'a> Deserialize<'de> for RawCurveLine<'a> {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = RawCurveLine<'de>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result { write!(f, "curve line") }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                let mut out = RawCurveLine::default();
                while let Some(key) = map.next_key::<Cow<'de, str>>()? {
                    match key.as_ref() {
                        "created_at" => out.created_at = map.next_value::<CurveLenientStr<'de>>()?.0,
                        "step_index" => out.step_index = map.next_value::<CurveOptI64>()?.0,
                        "model" => out.model = map.next_value::<CurveLenientStr<'de>>()?.0,
                        "type" => out.typ = map.next_value::<CurveLenientStr<'de>>()?.0,
                        "source" => out.source = map.next_value::<CurveLenientStr<'de>>()?.0,
                        "status" => out.status = map.next_value::<CurveLenientStr<'de>>()?.0,
                        "content" => out.content = map.next_value::<CurveLenientStr<'de>>()?.0,
                        "input_tokens" => out.input_tokens = map.next_value::<CurveOptI64>()?.0.unwrap_or(0),
                        "cache_read_tokens" => out.cache_read_tokens = map.next_value::<CurveOptI64>()?.0.unwrap_or(0),
                        "output_tokens" => out.output_tokens = map.next_value::<CurveOptI64>()?.0.unwrap_or(0),
                        "thinking" => out.has_thinking = map.next_value::<CurveTruthy>()?.0,
                        "error" => out.has_error = map.next_value::<CurveTruthy>()?.0,
                        "tool_calls" => out.tool_names = map.next_value::<CurveToolNames>()?.0,
                        _ => {
                            let _ = map.next_value::<IgnoredAny>()?;
                        }
                    }
                }
                Ok(out)
            }
        }
        d.deserialize_map(V)
    }
}

fn classify_tool_activity(tool: &str) -> &'static str {
    let t = tool.trim().to_ascii_lowercase();
    if matches!(
        t.as_str(),
        "invoke_subagent"
            | "send_message"
            | "manage_subagents"
            | "swarm"
            | "post_message"
            | "read_board"
            | "swarm_wait"
            | "run_workflow"
            | "define_subagent"
    ) {
        return "subagent";
    }
    if matches!(
        t.as_str(),
        "edit_file"
            | "write_file"
            | "write_to_file"
            | "replace_file_content"
            | "multi_replace_file_content"
    ) {
        return "code";
    }
    if matches!(
        t.as_str(),
        "search_web" | "read_url_content" | "webview_browser" | "search_marketplace" | "browser_navigate"
    ) {
        return "search";
    }
    if matches!(
        t.as_str(),
        "run_command" | "command_status" | "manage_task" | "schedule" | "call_mcp_tool"
    ) {
        return "terminal";
    }
    if matches!(
        t.as_str(),
        "read_file" | "view_file" | "view_file_outline" | "find_by_name" | "grep_search" | "list_dir"
    ) {
        return "read";
    }
    if t.contains("search") || t.contains("web") || t.contains("browser") {
        return "search";
    }
    if t.contains("edit") || t.contains("write") || t.contains("replace") {
        return "code";
    }
    if t.contains("read") || t.contains("view") || t.contains("list") || t.contains("find") || t.contains("grep") {
        return "read";
    }
    if t.contains("subagent") || t.contains("agent") || t.contains("swarm") {
        return "subagent";
    }
    "terminal"
}

fn classify_step_activity(
    tool_names: &[String],
    has_thinking: bool,
    has_error: bool,
    is_ckpt: bool,
    in_t: i64,
    out_t: i64,
) -> (&'static str, String) {
    if is_ckpt {
        return ("compact", String::new());
    }
    if has_error {
        return ("error", tool_names.first().cloned().unwrap_or_default());
    }
    if !tool_names.is_empty() {
        // Prioritize visually dramatic actions if multiple tools are called in one step.
        let mut best_act: &'static str = "terminal";
        let mut best_rank: u8 = 0;
        let mut best_tool = tool_names[0].clone();
        for nm in tool_names {
            let act = classify_tool_activity(nm);
            let rank = match act {
                "subagent" => 5,
                "code" => 4,
                "search" => 3,
                "terminal" => 2,
                "read" => 1,
                _ => 1,
            };
            if rank > best_rank {
                best_rank = rank;
                best_act = act;
                best_tool = nm.clone();
            }
        }
        return (best_act, best_tool);
    }
    if in_t >= 25_000 {
        return ("truck", String::new());
    }
    if has_thinking {
        return ("think", String::new());
    }
    if out_t >= 400 {
        return ("produce", String::new());
    }
    ("work", String::new())
}

const MAX_RAW_CACHE_FILES: usize = 512;

#[derive(Clone, Debug)]
pub struct RawCurveFile {
    pub offset: u64,
    pub size: u64,
    pub mtime: f64,
    pub birth_ts: f64,
    pub first_prompt: String,
    pub last_model: String,
    pub last_model_raw: String,
    pub prev_step_model: String,
    pub last_step_idx: i64,
    pub last_ts: f64,
    pub last_model_ts: f64,
    pub prev_active_dt: f64,
    pub active_sec: f64,
    pub cum_in: i64,
    pub cum_ca: i64,
    pub cum_out: i64,
    pub cum_usd: f64,
    pub cum_wo_usd: f64,
    pub peak_ctx: i64,
    pub ctx_birth: i64,
    pub prev_ctx: i64,
    pub checkpoints: i64,
    pub user_prompts: i64,
    pub cur_turn_id: i64,
    pub calls: i64,
    pub pending_ckpt: bool,
    pub pending_ckpt_ctx: i64,
    pub pending_prompt: String,
    pub pending_act: String,
    pub last_activity: String,
    pub last_tool: String,
    pub recent_acts: Vec<String>,
    pub recent_error_streak: i64,
    pub total_errors: i64,
    pub recent_compacted: bool,
    pub recent_heavy_input: bool,
    pub turns: HashMap<i64, CurveTurn>,
    pub events: Vec<CurveEvent>,
}

impl RawCurveFile {
    fn new() -> Self {
        Self {
            offset: 0,
            size: 0,
            mtime: 0.0,
            birth_ts: 0.0,
            first_prompt: String::new(),
            last_model: "orchestrator-neon".to_string(),
            last_model_raw: String::new(),
            prev_step_model: String::new(),
            last_step_idx: -1,
            last_ts: 0.0,
            last_model_ts: 0.0,
            prev_active_dt: 0.0,
            active_sec: 0.0,
            cum_in: 0,
            cum_ca: 0,
            cum_out: 0,
            cum_usd: 0.0,
            cum_wo_usd: 0.0,
            peak_ctx: 0,
            ctx_birth: 0,
            prev_ctx: 0,
            checkpoints: 0,
            user_prompts: 0,
            cur_turn_id: 0,
            calls: 0,
            pending_ckpt: false,
            pending_ckpt_ctx: 0,
            pending_prompt: String::new(),
            pending_act: String::new(),
            last_activity: String::new(),
            last_tool: String::new(),
            recent_acts: Vec::new(),
            recent_error_streak: 0,
            total_errors: 0,
            recent_compacted: false,
            recent_heavy_input: false,
            turns: HashMap::new(),
            events: Vec::new(),
        }
    }

    fn push_recent_act(&mut self, act: &str) {
        if act.is_empty() {
            return;
        }
        self.last_activity = act.to_string();
        if self.recent_acts.len() >= 8 {
            self.recent_acts.remove(0);
        }
        self.recent_acts.push(act.to_string());
    }
}

pub fn conv_id_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^[A-Za-z0-9_-]{6,64}$").unwrap())
}

pub fn find_transcript_path_with_roots(conv_id: &str, roots: &[PathBuf]) -> Option<PathBuf> {
    let cid = conv_id.trim();
    if cid.is_empty() || !conv_id_re().is_match(cid) {
        return None;
    }
    for root in roots {
        let cand = root
            .join("brain")
            .join(cid)
            .join(".system_generated")
            .join("logs")
            .join("transcript.jsonl");
        if cand.is_file() {
            return Some(cand);
        }
    }
    None
}

fn parse_iso_fast(ts_s: &str, fallback: f64) -> f64 {
    if ts_s.is_empty() {
        return fallback;
    }
    let v = parse_iso_epoch(Some(ts_s));
    if v > 0.0 {
        v
    } else {
        fallback
    }
}

pub fn parse_raw_curve_file(fp: &Path) -> Option<RawCurveFile> {
    let st = fs::metadata(fp).ok()?;
    let st_size = st.len();
    let st_mtime = mtime_f64(&st);

    let cached_hit = if let Ok(mut g) = mem_cache().lock() {
        if let Some(entry) = g.raw_curve_files.get(fp).cloned() {
            if entry.size == st_size && (entry.mtime - st_mtime).abs() < 1e-9 {
                g.raw_curve_lru.retain(|p| p != fp);
                g.raw_curve_lru.push(fp.to_path_buf());
                return Some(entry);
            }
            Some(entry)
        } else {
            None
        }
    } else {
        None
    };

    let mut entry = match cached_hit {
        Some(e) if st_size >= e.offset => e,
        _ => RawCurveFile::new(),
    };

    let start_off = entry.offset;
    let mut chunk = Vec::new();
    {
        let mut f = File::open(fp).ok()?;
        if start_off > 0 {
            f.seek(SeekFrom::Start(start_off)).ok()?;
        }
        f.read_to_end(&mut chunk).ok()?;
    }

    if !chunk.is_empty() {
        let last_nl = chunk.iter().rposition(|&b| b == b'\n');
        let (complete_bytes, consumed) = if let Some(pos) = last_nl {
            (&chunk[..=pos], pos + 1)
        } else if serde_json::from_slice::<Value>(&chunk).is_ok() {
            (&chunk[..], chunk.len())
        } else {
            (&chunk[..0], 0usize)
        };

        if consumed > 0 {
            let cf = curve_finders();
            let mut pos = 0usize;
            let mut utf8_tmp = String::new();
            let mut process_slice = |raw_line: &[u8]| {
                let mut a = 0usize;
                let mut b = raw_line.len();
                while a < b && raw_line[a].is_ascii_whitespace() {
                    a += 1;
                }
                while b > a && raw_line[b - 1].is_ascii_whitespace() {
                    b -= 1;
                }
                if a >= b {
                    return;
                }
                let slice = &raw_line[a..b];
                if cf.input_tokens.find(slice).is_none()
                    && cf.output_tokens.find(slice).is_none()
                    && cf.cache_read.find(slice).is_none()
                    && cf.user_input.find(slice).is_none()
                    && cf.user_explicit.find(slice).is_none()
                    && cf.checkpoint.find(slice).is_none()
                    && cf.model.find(slice).is_none()
                    && cf.created_at.find(slice).is_none()
                    && cf.step_index.find(slice).is_none()
                    && cf.tool_calls.find(slice).is_none()
                    && cf.thinking.find(slice).is_none()
                    && cf.error.find(slice).is_none()
                {
                    return;
                }
                let line_str: &str = match std::str::from_utf8(slice) {
                    Ok(s) => s,
                    Err(_) => {
                        utf8_tmp.clear();
                        utf8_tmp.push_str(&String::from_utf8_lossy(slice));
                        &utf8_tmp
                    }
                };
                let Ok(d) = serde_json::from_str::<RawCurveLine<'_>>(line_str) else {
                    return;
                };
                let created_s = d.created_at.as_deref().unwrap_or("");
                let ev_ts = parse_iso_fast(created_s, st_mtime);
                if entry.birth_ts <= 0.0 && ev_ts > 0.0 {
                    entry.birth_ts = ev_ts;
                }
                if ev_ts > entry.last_ts {
                    entry.last_ts = ev_ts;
                }

                let step_idx = d.step_index.unwrap_or(entry.last_step_idx + 1);
                if step_idx > entry.last_step_idx {
                    entry.last_step_idx = step_idx;
                }

                if let Some(m) = d.model.as_deref().filter(|s| !s.is_empty()) {
                    entry.last_model_raw = m.to_string();
                    let (canon_m, _, _) = canonical_model(m);
                    entry.last_model = canon_m;
                }

                let typ = d.typ.as_deref().unwrap_or("");
                let src = d.source.as_deref().unwrap_or("");

                if typ == "CHECKPOINT" {
                    entry.checkpoints += 1;
                    entry.pending_ckpt = true;
                    entry.pending_ckpt_ctx = entry.prev_ctx;
                    entry.recent_compacted = true;
                    entry.push_recent_act("compact");
                    return;
                }

                let line_err = d.has_error || d.status.as_deref() == Some("ERROR");
                if line_err {
                    entry.total_errors += 1;
                    entry.recent_error_streak += 1;
                } else if !d.tool_names.is_empty() || d.output_tokens > 0 {
                    entry.recent_error_streak = 0;
                }

                if src == "USER_EXPLICIT" || typ == "USER_INPUT" {
                    let txt = d.content.as_deref().unwrap_or("").trim();
                    let body = clean_user_prompt_body(txt);
                    let snip = clean_user_prompt_snippet(txt);
                    if !body.is_empty() {
                        entry.user_prompts += 1;
                        entry.prev_active_dt = ev_ts;
                        let tid = entry.user_prompts;
                        entry.cur_turn_id = tid;
                        let body120: String = body.chars().take(120).collect();
                        entry.turns.insert(
                            tid,
                            CurveTurn {
                                t: ev_ts,
                                start_step: step_idx,
                                end_step: step_idx,
                                prompt: body120,
                                fresh: 0,
                                out: 0,
                                usd: 0.0,
                                steps: 0,
                                active_sec: 0.0,
                                last_t: ev_ts,
                            },
                        );
                    }
                    if !snip.is_empty() && entry.first_prompt.is_empty() {
                        entry.first_prompt = snip.clone();
                    }
                    if !snip.is_empty() {
                        entry.pending_prompt = snip.chars().take(32).collect();
                    }
                    return;
                }

                let in_t = d.input_tokens;
                let ca_t = d.cache_read_tokens;
                let ou_t = d.output_tokens;
                if in_t == 0 && ca_t == 0 && ou_t == 0 {
                    if line_err || !d.tool_names.is_empty() || d.has_thinking {
                        let (act_s, tool_s) = classify_step_activity(
                            &d.tool_names,
                            d.has_thinking,
                            line_err,
                            false,
                            0,
                            0,
                        );
                        if !tool_s.is_empty() {
                            entry.last_tool = tool_s;
                        }
                        entry.pending_act = act_s.to_string();
                        entry.push_recent_act(act_s);
                    }
                    return;
                }

                let mut step_gap = 0.0f64;
                if entry.prev_active_dt > 0.0 {
                    let gap = ev_ts - entry.prev_active_dt;
                    if gap > 0.0 && gap <= 360.0 {
                        entry.active_sec += gap;
                        step_gap = gap;
                    }
                } else if entry.last_model_ts > 0.0 {
                    let gap = ev_ts - entry.last_model_ts;
                    if gap > 0.0 && gap <= 360.0 {
                        entry.active_sec += gap;
                        step_gap = gap;
                    }
                }
                entry.prev_active_dt = ev_ts;
                entry.last_model_ts = ev_ts;

                let model_in = d
                    .model
                    .as_deref()
                    .filter(|s| !s.is_empty())
                    .unwrap_or(entry.last_model_raw.as_str());
                let (canon_id, _, _) = canonical_model(model_in);
                let is_model_switch =
                    !entry.prev_step_model.is_empty() && entry.prev_step_model != canon_id;
                entry.prev_step_model = canon_id.clone();
                entry.last_model = canon_id.clone();

                let (wo_u, act_u, _) = calc_model_usd(&canon_id, in_t, ca_t, ou_t);
                entry.calls += 1;
                entry.cum_in += in_t;
                entry.cum_ca += ca_t;
                entry.cum_out += ou_t;
                entry.cum_usd += act_u;
                entry.cum_wo_usd += wo_u;

                let ctx_sz = in_t + ca_t;
                if entry.calls == 1 && ctx_sz > 0 {
                    entry.ctx_birth = ctx_sz;
                }
                if ctx_sz > entry.peak_ctx {
                    entry.peak_ctx = ctx_sz;
                }

                let reclaimed = if entry.pending_ckpt && entry.pending_ckpt_ctx > ctx_sz {
                    entry.pending_ckpt_ctx - ctx_sz
                } else {
                    0
                };
                entry.prev_ctx = ctx_sz;

                let is_cache_miss = entry.calls > 1 && ca_t == 0 && in_t >= 25_000;

                let cur_tid = entry.cur_turn_id;
                let fp_fallback = if entry.first_prompt.is_empty() {
                    "对话初始化启动".to_string()
                } else {
                    entry.first_prompt.clone()
                };
                let tr = entry.turns.entry(cur_tid).or_insert_with(|| CurveTurn {
                    t: ev_ts,
                    start_step: step_idx,
                    end_step: step_idx,
                    prompt: fp_fallback,
                    fresh: 0,
                    out: 0,
                    usd: 0.0,
                    steps: 0,
                    active_sec: 0.0,
                    last_t: ev_ts,
                });
                tr.fresh += in_t + ou_t;
                tr.out += ou_t;
                tr.usd += act_u;
                tr.steps += 1;
                tr.end_step = step_idx;
                if step_gap > 0.0 {
                    tr.active_sec += step_gap;
                }
                tr.last_t = ev_ts;

                let note = if entry.pending_ckpt {
                    "压缩重建".to_string()
                } else if is_cache_miss {
                    "缓存失效重算".to_string()
                } else if is_model_switch {
                    format!("切换至 {canon_id}")
                } else if !entry.pending_prompt.is_empty() {
                    entry.pending_prompt.clone()
                } else {
                    String::new()
                };

                let (mut step_act, tool_s) = classify_step_activity(
                    &d.tool_names,
                    d.has_thinking,
                    line_err,
                    entry.pending_ckpt,
                    in_t,
                    ou_t,
                );
                let step_act_str = if step_act == "work" && !entry.pending_act.is_empty() {
                    let s = entry.pending_act.clone();
                    step_act = "";
                    s
                } else {
                    step_act.to_string()
                };
                if !tool_s.is_empty() {
                    entry.last_tool = tool_s;
                }
                entry.push_recent_act(&step_act_str);
                entry.pending_act.clear();
                entry.recent_compacted = entry.pending_ckpt
                    || entry.events.last().is_some_and(|e| e.ckpt);
                entry.recent_heavy_input = in_t >= 25_000
                    || entry.events.last().is_some_and(|e| e.in_t >= 25_000);
                let _ = step_act;

                entry.events.push(CurveEvent {
                    s: step_idx,
                    t: ev_ts,
                    in_t,
                    ca_t,
                    out_t: ou_t,
                    ctx: ctx_sz,
                    usd: act_u,
                    m: canon_id,
                    tid: cur_tid,
                    ckpt: entry.pending_ckpt,
                    rec: reclaimed,
                    miss: is_cache_miss,
                    msw: is_model_switch,
                    act: step_act_str,
                    note,
                });
                entry.pending_ckpt = false;
                entry.pending_ckpt_ctx = 0;
                entry.pending_prompt.clear();
            };
            for nl in memchr_iter(b'\n', complete_bytes) {
                process_slice(&complete_bytes[pos..nl]);
                pos = nl + 1;
            }
            if pos < complete_bytes.len() {
                process_slice(&complete_bytes[pos..]);
            }
            entry.offset = start_off + consumed as u64;
        }
    }

    entry.size = st_size;
    entry.mtime = st_mtime;

    if let Ok(mut g) = mem_cache().lock() {
        g.raw_curve_lru.retain(|p| p != fp);
        if g.raw_curve_files.len() >= MAX_RAW_CACHE_FILES && !g.raw_curve_lru.is_empty() {
            let oldest = g.raw_curve_lru.remove(0);
            g.raw_curve_files.remove(&oldest);
        }
        g.raw_curve_lru.push(fp.to_path_buf());
        g.raw_curve_files.insert(fp.to_path_buf(), entry.clone());
    }
    Some(entry)
}

#[allow(clippy::too_many_arguments)]
pub fn build_session_curve_with_roots(
    roots: &[PathBuf],
    conv_id: &str,
    child_ids: &[String],
    include_subagents: bool,
    live_snapshot: Option<&Value>,
    created_ts_hint: f64,
    now_ts: Option<f64>,
    start_step: Option<i64>,
    end_step: Option<i64>,
) -> Option<Value> {
    let now = now_ts.unwrap_or_else(now_epoch);
    let fp = find_transcript_path_with_roots(conv_id, roots);
    let live_ctx_snap = live_snapshot
        .and_then(|s| s.get("ctxUsed"))
        .and_then(|v| v.as_i64())
        .unwrap_or(0);
    let live_max_snap = live_snapshot
        .and_then(|s| s.get("ctxMax"))
        .and_then(val_to_i64)
        .unwrap_or(0);
    let live_step_snap = live_snapshot
        .and_then(|s| {
            s.get("ctxStepIndex")
                .and_then(val_to_i64)
                .filter(|&n| n > 0)
                .or_else(|| s.get("stepCount").and_then(val_to_i64))
        })
        .unwrap_or(0);

    // Fast exact-state curve result cache: eliminates rebuilding & serializing thousands of JSON points
    // when clicking/re-visiting an unchanged conversation (25ms -> <0.2ms, >100x faster!).
    let (main_mt, main_sz) = fp
        .as_deref()
        .and_then(|p| fs::metadata(p).ok())
        .map(|m| (mtime_f64(&m), m.len()))
        .unwrap_or((0.0, 0));
    let child_fps: Vec<PathBuf> = if include_subagents {
        child_ids
            .iter()
            .filter_map(|cid| find_transcript_path_with_roots(cid, roots))
            .collect()
    } else {
        Vec::new()
    };
    let mut sub_sz_sum: u64 = 0;
    let mut sub_mt_max: f64 = 0.0;
    for cfp in &child_fps {
        if let Ok(m) = fs::metadata(cfp) {
            sub_sz_sum = sub_sz_sum.wrapping_add(m.len());
            sub_mt_max = sub_mt_max.max(mtime_f64(&m));
        }
    }
    let can_cache_curve = live_ctx_snap == 0 && start_step.is_none() && end_step.is_none();
    let curve_cache_key = if can_cache_curve {
        format!(
            "{conv_id}|{main_mt:.3}|{main_sz}|{}|{sub_mt_max:.3}|{sub_sz_sum}|{include_subagents}|{live_max_snap}|{live_step_snap}",
            child_fps.len()
        )
    } else {
        String::new()
    };
    if can_cache_curve {
        if let Ok(g) = mem_cache().lock() {
            if let Some(hit) = g.curve_result_cache.get(&curve_cache_key) {
                return Some(hit.clone());
            }
        }
    }

    let raw_main = fp.as_deref().and_then(parse_raw_curve_file);
    if raw_main.is_none() && live_ctx_snap <= 0 {
        return None;
    }

    let events: Vec<CurveEvent> = raw_main
        .as_ref()
        .map(|r| r.events.clone())
        .unwrap_or_default();
    let turns: HashMap<i64, CurveTurn> = raw_main
        .as_ref()
        .map(|r| r.turns.clone())
        .unwrap_or_default();
    let mut sub_events: Vec<CurveEvent> = Vec::new();
    if include_subagents && !child_fps.is_empty() {
        if child_fps.len() >= 3 {
            let n_threads = std::thread::available_parallelism()
                .map(|n| n.get())
                .unwrap_or(6)
                .min(child_fps.len())
                .min(8);
            let next_i = std::sync::atomic::AtomicUsize::new(0);
            let collected: std::sync::Mutex<Vec<CurveEvent>> = std::sync::Mutex::new(Vec::new());
            std::thread::scope(|s| {
                for _ in 0..n_threads {
                    s.spawn(|| {
                        let mut local = Vec::new();
                        loop {
                            let j = next_i.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                            if j >= child_fps.len() {
                                break;
                            }
                            if let Some(ch_raw) = parse_raw_curve_file(&child_fps[j]) {
                                local.extend(ch_raw.events);
                            }
                        }
                        if !local.is_empty() {
                            if let Ok(mut g) = collected.lock() {
                                g.extend(local);
                            }
                        }
                    });
                }
            });
            sub_events = collected.into_inner().unwrap_or_default();
        } else {
            for ch_fp in &child_fps {
                if let Some(ch_raw) = parse_raw_curve_file(ch_fp) {
                    sub_events.extend(ch_raw.events);
                }
            }
        }
        sub_events.sort_by(|a, b| a.t.partial_cmp(&b.t).unwrap_or(std::cmp::Ordering::Equal));
    }

    let mut birth_ts = raw_main.as_ref().map(|r| r.birth_ts).unwrap_or(0.0);
    if birth_ts <= 0.0 {
        birth_ts = if created_ts_hint > 0.0 {
            created_ts_hint
        } else if !events.is_empty() {
            events[0].t - 1.0
        } else {
            now
        };
    }

    let last_model = raw_main
        .as_ref()
        .map(|r| r.last_model.clone())
        .unwrap_or_else(|| "orchestrator-neon".to_string());
    let first_model = events
        .first()
        .map(|e| e.m.clone())
        .unwrap_or_else(|| last_model.clone());

    let mut full_pts: Vec<Value> = vec![json!({
        "s": 0,
        "t": round_dp(birth_ts, 2),
        "k": "B",
        "in": 0,
        "ca": 0,
        "out": 0,
        "ctx": 0,
        "cf": 0,
        "mf": 0,
        "co": 0,
        "ct": 0,
        "cu": 0.0,
        "mu": 0.0,
        "r": 0,
        "m": first_model,
        "tid": 0,
        "ckpt": false,
        "rec": 0,
        "miss": false,
        "msw": false,
        "act": "birth",
        "note": "对话诞生 · 初始线",
    })];

    let mut main_fresh = 0i64;
    let mut main_out = 0i64;
    let mut main_tot = 0i64;
    let mut main_usd = 0.0f64;
    let mut sub_fresh = 0i64;
    let mut sub_out = 0i64;
    let mut sub_tot = 0i64;
    let mut sub_usd = 0.0f64;
    let mut sub_idx = 0usize;

    for (idx_m, ev) in events.iter().enumerate() {
        let ev_t = ev.t;
        while sub_idx < sub_events.len() && sub_events[sub_idx].t <= ev_t {
            let se = &sub_events[sub_idx];
            sub_fresh += se.in_t + se.out_t;
            sub_out += se.out_t;
            sub_tot += se.in_t + se.ca_t + se.out_t;
            sub_usd += se.usd;
            sub_idx += 1;
        }
        main_fresh += ev.in_t + ev.out_t;
        main_out += ev.out_t;
        main_tot += ev.in_t + ev.ca_t + ev.out_t;
        main_usd += ev.usd;

        let w_start = idx_m.saturating_sub(2);
        let w_evs = &events[w_start..=idx_m];
        let w_fresh: i64 = w_evs.iter().map(|x| x.in_t + x.out_t).sum();
        let w_span = (ev_t - w_evs[0].t).max(15.0);
        let step_rate = (w_fresh as f64 / (w_span / 60.0)).round() as i64;

        full_pts.push(json!({
            "s": ev.s,
            "t": round_dp(ev_t, 2),
            "k": "M",
            "in": ev.in_t,
            "ca": ev.ca_t,
            "out": ev.out_t,
            "ctx": ev.ctx,
            "cf": main_fresh + sub_fresh,
            "mf": main_fresh,
            "co": main_out + sub_out,
            "ct": main_tot + sub_tot,
            "cu": round_dp(main_usd + sub_usd, 3),
            "mu": round_dp(main_usd, 3),
            "r": step_rate,
            "m": ev.m,
            "tid": ev.tid,
            "ckpt": ev.ckpt,
            "rec": ev.rec,
            "miss": ev.miss,
            "msw": ev.msw,
            "act": ev.act,
            "note": ev.note,
        }));
    }

    if sub_idx < sub_events.len() {
        let tail_sub = &sub_events[sub_idx..];
        for se in tail_sub {
            sub_fresh += se.in_t + se.out_t;
            sub_out += se.out_t;
            sub_tot += se.in_t + se.ca_t + se.out_t;
            sub_usd += se.usd;
        }
        let last_pt = full_pts.last().unwrap().clone();
        let last_ev_ctx = last_pt.get("ctx").and_then(|v| v.as_i64()).unwrap_or(0);
        let last_s = last_pt.get("s").and_then(|v| v.as_i64()).unwrap_or(0);
        let last_r = last_pt.get("r").and_then(|v| v.as_i64()).unwrap_or(0);
        let last_tid = last_pt.get("tid").and_then(|v| v.as_i64()).unwrap_or(0);
        let tail_in: i64 = tail_sub.iter().map(|x| x.in_t).sum();
        let tail_out: i64 = tail_sub.iter().map(|x| x.out_t).sum();
        full_pts.push(json!({
            "s": last_s + 1,
            "t": round_dp(tail_sub.last().unwrap().t, 2),
            "k": "S",
            "in": tail_in,
            "ca": 0,
            "out": tail_out,
            "ctx": last_ev_ctx,
            "cf": main_fresh + sub_fresh,
            "mf": main_fresh,
            "co": main_out + sub_out,
            "ct": main_tot + sub_tot,
            "cu": round_dp(main_usd + sub_usd, 3),
            "mu": round_dp(main_usd, 3),
            "r": last_r,
            "m": last_model,
            "tid": last_tid,
            "ckpt": false,
            "rec": 0,
            "miss": false,
            "msw": false,
            "act": "subagent",
            "note": format!("子代理归集 ({} 步)", tail_sub.len()),
        }));
    }

    let (live_rate, avg_rate) = compute_trailing_rate(&events, now);
    let mut latest_ctx = events.last().map(|e| e.ctx).unwrap_or(0);
    let mut peak_ctx = raw_main.as_ref().map(|r| r.peak_ctx).unwrap_or(0);
    let mut ctx_birth = raw_main.as_ref().map(|r| r.ctx_birth).unwrap_or(0);

    let live_ctx = live_ctx_snap;
    let live_max = live_snapshot
        .and_then(|s| s.get("ctxMax"))
        .and_then(val_to_i64)
        .unwrap_or(0);
    let live_step = live_snapshot
        .and_then(|s| {
            s.get("ctxStepIndex")
                .and_then(val_to_i64)
                .filter(|&n| n > 0)
                .or_else(|| s.get("stepCount").and_then(val_to_i64))
        })
        .unwrap_or(0);
    let last_disk_step = raw_main.as_ref().map(|r| r.last_step_idx).unwrap_or(-1);

    let has_live_tip =
        live_ctx > 0 && (events.is_empty() || live_step > last_disk_step || live_ctx > latest_ctx + 64);
    if has_live_tip {
        let delta_in = (live_ctx - latest_ctx).max(0);
        if ctx_birth <= 0 {
            ctx_birth = live_ctx;
        }
        if live_ctx > peak_ctx {
            peak_ctx = live_ctx;
        }
        latest_ctx = live_ctx;
        let last_pt = full_pts.last().unwrap().clone();
        let last_s = last_pt.get("s").and_then(|v| v.as_i64()).unwrap_or(0);
        let last_ctx = last_pt.get("ctx").and_then(|v| v.as_i64()).unwrap_or(0);
        let cur_tid = raw_main.as_ref().map(|r| r.cur_turn_id).unwrap_or(0);
        full_pts.push(json!({
            "s": live_step.max(last_s + 1),
            "t": round_dp(now, 2),
            "k": "L",
            "in": delta_in,
            "ca": live_ctx.min(last_ctx),
            "out": 0,
            "ctx": live_ctx,
            "cf": main_fresh + sub_fresh + delta_in,
            "mf": main_fresh + delta_in,
            "co": main_out + sub_out,
            "ct": main_tot + sub_tot + live_ctx,
            "cu": round_dp(main_usd + sub_usd, 3),
            "mu": round_dp(main_usd, 3),
            "r": if live_rate != 0 { live_rate } else { avg_rate },
            "m": last_model,
            "tid": cur_tid,
            "ckpt": false,
            "rec": 0,
            "miss": false,
            "msw": false,
            "act": raw_main.as_ref().map(|r| r.last_activity.as_str()).filter(|s| !s.is_empty()).unwrap_or("work"),
            "note": "实时推演中",
        }));
    }

    let (top_prompts, prompts_map) = annotate_surges_and_turns(&mut full_pts, &turns, main_fresh);

    let mut sliced = full_pts.clone();
    let mut is_zoom_slice = false;
    if start_step.is_some() || end_step.is_some() {
        let s_lo = start_step.unwrap_or(-1);
        let s_hi = end_step.unwrap_or(1_000_000_000);
        let idx_hits: Vec<usize> = full_pts
            .iter()
            .enumerate()
            .filter(|(_, p)| {
                let s = p.get("s").and_then(|v| v.as_i64()).unwrap_or(0);
                s >= s_lo && s <= s_hi
            })
            .map(|(i, _)| i)
            .collect();
        if !idx_hits.is_empty() {
            let i0 = idx_hits[0].saturating_sub(1);
            let i1 = (idx_hits[idx_hits.len() - 1] + 2).min(full_pts.len());
            sliced = full_pts[i0..i1].to_vec();
            is_zoom_slice = sliced.len() < full_pts.len();
        }
    }

    let ctx_max = normalize_max_context_tokens(live_max, &last_model, peak_ctx);
    let compressed = downsample_curve_points(&sliced, 180);

    let mut used_tids: HashSet<String> = compressed
        .iter()
        .map(|p| p.get("tid").and_then(|v| v.as_i64()).unwrap_or(0).to_string())
        .collect();
    for tp in &top_prompts {
        used_tids.insert(
            tp.get("id")
                .and_then(|v| v.as_i64())
                .unwrap_or(0)
                .to_string(),
        );
    }
    let mut trimmed_prompts = serde_json::Map::new();
    for (k, v) in prompts_map {
        if used_tids.contains(&k) {
            trimmed_prompts.insert(k, v);
        }
    }

    let peak_rate = full_pts
        .iter()
        .filter_map(|p| p.get("r").and_then(|v| v.as_i64()))
        .max()
        .unwrap_or(0);
    let last_ts = full_pts
        .last()
        .and_then(|p| p.get("t").and_then(|v| v.as_f64()))
        .unwrap_or(birth_ts);
    let cum_in = raw_main.as_ref().map(|r| r.cum_in).unwrap_or(0);
    let cum_ca = raw_main.as_ref().map(|r| r.cum_ca).unwrap_or(0);
    let cum_usd = raw_main.as_ref().map(|r| r.cum_usd).unwrap_or(0.0);
    let cum_wo_usd = raw_main.as_ref().map(|r| r.cum_wo_usd).unwrap_or(0.0);
    let prompt_tot = cum_in + cum_ca;
    let cache_hit = if prompt_tot > 0 {
        round_dp((cum_ca as f64 / prompt_tot as f64) * 100.0, 1)
    } else {
        0.0
    };
    let eta_compaction = compute_compaction_eta(&events, latest_ctx, ctx_max, now);
    let token_groups = live_snapshot
        .and_then(|s| s.get("tokenGroups"))
        .cloned()
        .unwrap_or_else(|| json!([]));

    let result = json!({
        "id": conv_id,
        "birthTs": round_dp(birth_ts, 2),
        "lastTs": round_dp(last_ts, 2),
        "elapsedSec": (last_ts - birth_ts).max(0.0).round() as i64,
        "activeSec": raw_main.as_ref().map(|r| r.active_sec).unwrap_or(0.0).round() as i64,
        "totalRawPoints": full_pts.len(),
        "downsampled": compressed.len() < sliced.len(),
        "isZoomSlice": is_zoom_slice,
        "hasSubagents": sub_fresh > 0,
        "subFresh": sub_fresh,
        "mainFresh": main_fresh,
        "totalFresh": main_fresh + sub_fresh,
        "cacheHitRate": cache_hit,
        "savedUsd": round_dp((cum_wo_usd - cum_usd).max(0.0), 2),
        "ctxBirth": ctx_birth,
        "ctxCurrent": latest_ctx,
        "ctxPeak": peak_ctx,
        "ctxMax": ctx_max,
        "ctxPct": if latest_ctx > 0 { round_dp((latest_ctx as f64 / ctx_max.max(1) as f64) * 100.0, 1) } else { 0.0 },
        "ctxExpansion": if ctx_birth > 0 && latest_ctx > 0 { round_dp(latest_ctx as f64 / ctx_birth as f64, 1) } else { 1.0 },
        "etaCompactionMin": eta_compaction,
        "liveRatePerMin": live_rate,
        "avgRatePerMin": avg_rate,
        "peakRatePerMin": peak_rate,
        "checkpoints": raw_main.as_ref().map(|r| r.checkpoints).unwrap_or(0),
        "calls": raw_main.as_ref().map(|r| r.calls).unwrap_or(0),
        "tokenGroups": token_groups,
        "topPrompts": top_prompts,
        "promptsMap": Value::Object(trimmed_prompts),
        "points": compressed,
    });
    if can_cache_curve {
        if let Ok(mut g) = mem_cache().lock() {
            if g.curve_result_cache.len() >= 64 && !g.curve_result_lru.is_empty() {
                let old_k = g.curve_result_lru.remove(0);
                g.curve_result_cache.remove(&old_k);
            }
            g.curve_result_lru.push(curve_cache_key.clone());
            g.curve_result_cache.insert(curve_cache_key, result.clone());
        }
    }
    Some(result)
}
