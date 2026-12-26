use crate::constants::{
    default_ai_phrase_rules, is_file_tool, is_read_tool, CACHE_VERSION,
};
use crate::metadata::{
    classify_error_kind_str, clean_ai_reply_text, clean_user_prompt_body,
    clean_user_prompt_snippet, extract_file_info_str, iso_week_from_ymd, normalize_cmd_bin,
    parse_iso_fast_local, round_dp,
};
use crate::storage::mtime_f64;
use ahash::{AHashMap, AHashSet};
use memchr::memmem;
use serde::de::{self, Deserializer, IgnoredAny, MapAccess, SeqAccess, Visitor};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet};
use std::fmt;
use std::fs::{self, File};
use std::io::{BufRead, BufReader};
use std::path::Path;
use std::sync::OnceLock;

/// RFC 1321 MD5 returning lowercase hex digest truncated to 12 chars.
pub fn md5_hex12(data: &[u8]) -> String {
    const K: [u32; 64] = [
        0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
        0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
        0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
        0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
        0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
        0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
        0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
        0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391,
    ];
    const S: [u32; 64] = [
        7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
        5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
        4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
        6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
    ];

    let mut msg = Vec::with_capacity(data.len() + 72);
    msg.extend_from_slice(data);
    let bit_len = (data.len() as u64).wrapping_mul(8);
    msg.push(0x80);
    while (msg.len() % 64) != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bit_len.to_le_bytes());

    let mut a0: u32 = 0x67452301;
    let mut b0: u32 = 0xefcdab89;
    let mut c0: u32 = 0x98badcfe;
    let mut d0: u32 = 0x10325476;

    for chunk in msg.chunks_exact(64) {
        let mut m = [0u32; 16];
        for (i, w) in m.iter_mut().enumerate() {
            let b = i * 4;
            *w = u32::from_le_bytes([chunk[b], chunk[b + 1], chunk[b + 2], chunk[b + 3]]);
        }
        let (mut a, mut b, mut c, mut d) = (a0, b0, c0, d0);
        for i in 0..64 {
            let (f, g) = match i {
                0..=15 => ((b & c) | ((!b) & d), i),
                16..=31 => ((d & b) | ((!d) & c), (5 * i + 1) % 16),
                32..=47 => (b ^ c ^ d, (3 * i + 5) % 16),
                _ => (c ^ (b | (!d)), (7 * i) % 16),
            };
            let temp = d;
            d = c;
            c = b;
            let sum = a.wrapping_add(f).wrapping_add(K[i]).wrapping_add(m[g]);
            b = b.wrapping_add(sum.rotate_left(S[i]));
            a = temp;
        }
        a0 = a0.wrapping_add(a);
        b0 = b0.wrapping_add(b);
        c0 = c0.wrapping_add(c);
        d0 = d0.wrapping_add(d);
    }

    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = [0u8; 12];
    let mut idx = 0usize;
    for w in [a0, b0] {
        for byte in w.to_le_bytes() {
            if idx + 2 <= 12 {
                out[idx] = HEX[(byte >> 4) as usize];
                out[idx + 1] = HEX[(byte & 0x0f) as usize];
                idx += 2;
            }
        }
    }
    String::from_utf8(out.to_vec()).unwrap_or_default()
}

pub fn json_int(v: Option<&Value>) -> i64 {
    let Some(v) = v else {
        return 0;
    };
    if let Some(i) = v.as_i64() {
        return i;
    }
    if let Some(f) = v.as_f64() {
        return f as i64;
    }
    0
}

// ---------- Compact Typed Transcript Summary & Binary Codec ----------

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct PromptEff {
    #[serde(default)]
    pub short: (i64, f64, i64),
    #[serde(default)]
    pub detailed: (i64, f64, i64),
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct ErrorCats {
    #[serde(default)]
    pub api_net: i64,
    #[serde(default)]
    pub edit_match: i64,
    #[serde(default)]
    pub file_missing: i64,
    #[serde(default)]
    pub state_arg: i64,
}

/// `[reads, writes, ext, basename, folder_ctx]` (optional 6th `sample_p` kept if present in legacy JSON).
#[derive(Clone, Debug, Default)]
pub struct FileRwRow {
    pub reads: i64,
    pub writes: i64,
    pub ext: String,
    pub basename: String,
    pub folder_ctx: String,
    pub sample_path: String,
}

impl Serialize for FileRwRow {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeSeq;
        let len = if self.sample_path.is_empty() { 5 } else { 6 };
        let mut seq = serializer.serialize_seq(Some(len))?;
        seq.serialize_element(&self.reads)?;
        seq.serialize_element(&self.writes)?;
        seq.serialize_element(&self.ext)?;
        seq.serialize_element(&self.basename)?;
        seq.serialize_element(&self.folder_ctx)?;
        if !self.sample_path.is_empty() {
            seq.serialize_element(&self.sample_path)?;
        }
        seq.end()
    }
}

impl<'de> Deserialize<'de> for FileRwRow {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = FileRwRow;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                write!(f, "file_rw array")
            }
            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Self::Value, A::Error> {
                let mut row = FileRwRow::default();
                if let Some(v) = seq.next_element::<Value>()? {
                    row.reads = json_int(Some(&v));
                }
                if let Some(v) = seq.next_element::<Value>()? {
                    row.writes = json_int(Some(&v));
                }
                if let Some(v) = seq.next_element::<Option<String>>()? {
                    row.ext = v.unwrap_or_default();
                }
                if let Some(v) = seq.next_element::<Option<String>>()? {
                    row.basename = v.unwrap_or_default();
                }
                if let Some(v) = seq.next_element::<Option<String>>()? {
                    row.folder_ctx = v.unwrap_or_default();
                }
                if let Some(v) = seq.next_element::<Option<String>>()? {
                    row.sample_path = v.unwrap_or_default();
                }
                while seq.next_element::<IgnoredAny>()?.is_some() {}
                Ok(row)
            }
        }
        deserializer.deserialize_seq(V)
    }
}

fn de_punchcard<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Vec<[i64; 3]>, D::Error> {
    let val = Value::deserialize(deserializer)?;
    let mut out = Vec::new();
    if let Value::Array(pc) = val {
        if pc.len() == 7 && pc[0].as_array().is_some_and(|a| a.len() == 24) {
            for (wd, row_v) in pc.iter().enumerate() {
                if let Some(row) = row_v.as_array() {
                    for (hr, cell) in row.iter().enumerate().take(24) {
                        let c = json_int(Some(cell));
                        if c > 0 {
                            out.push([wd as i64, hr as i64, c]);
                        }
                    }
                }
            }
        } else {
            for item in pc {
                if let Some(arr) = item.as_array() {
                    if arr.len() == 3 {
                        out.push([
                            json_int(arr.first()),
                            json_int(arr.get(1)),
                            json_int(arr.get(2)),
                        ]);
                    }
                }
            }
        }
    }
    Ok(out)
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct ParsedTranscript {
    #[serde(default)]
    pub v9: i64,
    #[serde(default)]
    pub mtime: f64,
    #[serde(default)]
    pub size: u64,
    #[serde(default)]
    pub daily: BTreeMap<String, [i64; 4]>,
    #[serde(default)]
    pub daily_ops: BTreeMap<String, [i64; 2]>,
    #[serde(default)]
    pub first_day: String,
    #[serde(default)]
    pub last_day: String,
    #[serde(default)]
    pub first_prompt: String,
    #[serde(default)]
    pub run_durations: Vec<f64>,
    #[serde(default)]
    pub prompt_eff: PromptEff,
    #[serde(default)]
    pub prompt_events: Vec<(String, f64, i64)>,
    #[serde(default)]
    pub ai_stats: [i64; 5],
    #[serde(default)]
    pub ai_rules: AHashMap<String, [i64; 2]>,
    #[serde(default)]
    pub multi_tool_steps: i64,
    #[serde(default)]
    pub max_parallel_tools: i64,
    #[serde(default)]
    pub hourly: [i64; 24],
    #[serde(default)]
    pub hourly_fresh: [i64; 24],
    #[serde(default, deserialize_with = "de_punchcard")]
    pub punchcard: Vec<[i64; 3]>,
    #[serde(default)]
    pub weekly_models: AHashMap<String, AHashMap<String, i64>>,
    #[serde(default)]
    pub daily_models: AHashMap<String, AHashMap<String, i64>>,
    #[serde(default)]
    pub daily_hourly: AHashMap<String, [[i64; 4]; 24]>,
    #[serde(default)]
    pub models: AHashMap<String, [i64; 4]>,
    #[serde(default)]
    pub tools: AHashMap<String, i64>,
    #[serde(default)]
    pub mcp_servers: AHashMap<String, i64>,
    #[serde(default)]
    pub mcp_tools: AHashMap<String, i64>,
    #[serde(default)]
    pub cmd_bins: AHashMap<String, i64>,
    #[serde(default)]
    pub file_exts: AHashMap<String, i64>,
    // Per extension: allocated output, write calls, writes missing usage.
    // A separate, optional disk index keeps the v11 transcript format unchanged.
    #[serde(default)]
    pub language_growth: Option<AHashMap<String, [i64; 3]>>,
    #[serde(default)]
    pub file_rw: AHashMap<String, FileRwRow>,
    #[serde(default)]
    pub unique_files: Vec<String>,
    #[serde(default)]
    pub thinking_calls: i64,
    #[serde(default)]
    pub thinking_chars: i64,
    #[serde(default)]
    pub user_prompts: i64,
    #[serde(default)]
    pub user_chars: i64,
    #[serde(default)]
    pub error_events: i64,
    #[serde(default)]
    pub error_cats: ErrorCats,
    #[serde(default)]
    pub checkpoints: i64,
    #[serde(default)]
    pub max_ctx: i64,
    #[serde(default)]
    pub longest_flow_sec: i64,
    #[serde(default)]
    pub total_flow_sec: i64,
    #[serde(default)]
    pub human_flow_sec: i64,
    #[serde(default)]
    pub cache_creation_tokens: i64,
    #[serde(default)]
    pub daily_ext_ops: AHashMap<String, [i64; 2]>,
    #[serde(default)]
    pub max_single_out: i64,
    #[serde(default)]
    pub max_single_in: i64,
    #[serde(default)]
    pub conv_calls: i64,
    #[serde(default)]
    pub weekend_calls: i64,
    #[serde(default)]
    pub media_events: i64,
}

impl ParsedTranscript {
    #[inline]
    pub fn matches_stat(&self, st_mtime: f64, st_size: u64) -> bool {
        self.v9 == CACHE_VERSION && self.size == st_size && (self.mtime - st_mtime).abs() < 1e-3
    }
}

// ---------- Ultra-Fast Zero-Dependency Binary Cache Codec ----------

const BIN_MAGIC: &[u8; 4] = b"THB9";
const BIN_VERSION: u32 = 4;

struct BinWriter(Vec<u8>);

impl BinWriter {
    #[inline]
    fn u32(&mut self, v: u32) {
        self.0.extend_from_slice(&v.to_le_bytes());
    }
    #[inline]
    fn u64(&mut self, v: u64) {
        self.0.extend_from_slice(&v.to_le_bytes());
    }
    #[inline]
    fn i64(&mut self, v: i64) {
        self.0.extend_from_slice(&v.to_le_bytes());
    }
    #[inline]
    fn f64(&mut self, v: f64) {
        self.0.extend_from_slice(&v.to_le_bytes());
    }
    #[inline]
    fn str(&mut self, s: &str) {
        let b = s.as_bytes();
        self.u32(b.len() as u32);
        self.0.extend_from_slice(b);
    }
    fn map_str_i64(&mut self, m: &AHashMap<String, i64>) {
        self.u32(m.len() as u32);
        for (k, &v) in m {
            self.str(k);
            self.i64(v);
        }
    }
    fn write_parsed(&mut self, p: &ParsedTranscript) {
        self.i64(p.v9);
        self.f64(p.mtime);
        self.u64(p.size);

        self.u32(p.daily.len() as u32);
        for (k, v) in &p.daily {
            self.str(k);
            for &x in v {
                self.i64(x);
            }
        }
        self.u32(p.daily_ops.len() as u32);
        for (k, v) in &p.daily_ops {
            self.str(k);
            self.i64(v[0]);
            self.i64(v[1]);
        }

        self.str(&p.first_day);
        self.str(&p.last_day);
        self.str(&p.first_prompt);

        self.u32(p.run_durations.len() as u32);
        for &d in &p.run_durations {
            self.f64(d);
        }

        self.i64(p.prompt_eff.short.0);
        self.f64(p.prompt_eff.short.1);
        self.i64(p.prompt_eff.short.2);
        self.i64(p.prompt_eff.detailed.0);
        self.f64(p.prompt_eff.detailed.1);
        self.i64(p.prompt_eff.detailed.2);

        self.u32(p.prompt_events.len() as u32);
        for (h, m, t) in &p.prompt_events {
            self.str(h);
            self.f64(*m);
            self.i64(*t);
        }

        for &x in &p.ai_stats {
            self.i64(x);
        }
        self.u32(p.ai_rules.len() as u32);
        for (k, v) in &p.ai_rules {
            self.str(k);
            self.i64(v[0]);
            self.i64(v[1]);
        }

        self.i64(p.multi_tool_steps);
        self.i64(p.max_parallel_tools);
        for &x in &p.hourly {
            self.i64(x);
        }
        for &x in &p.hourly_fresh {
            self.i64(x);
        }

        self.u32(p.punchcard.len() as u32);
        for item in &p.punchcard {
            self.i64(item[0]);
            self.i64(item[1]);
            self.i64(item[2]);
        }

        self.u32(p.weekly_models.len() as u32);
        for (wk, wm) in &p.weekly_models {
            self.str(wk);
            self.map_str_i64(wm);
        }

        self.u32(p.models.len() as u32);
        for (k, v) in &p.models {
            self.str(k);
            for &x in v {
                self.i64(x);
            }
        }

        self.map_str_i64(&p.tools);
        self.map_str_i64(&p.mcp_servers);
        self.map_str_i64(&p.mcp_tools);
        self.map_str_i64(&p.cmd_bins);
        self.map_str_i64(&p.file_exts);

        self.u32(p.file_rw.len() as u32);
        for (k, r) in &p.file_rw {
            self.str(k);
            self.i64(r.reads);
            self.i64(r.writes);
            self.str(&r.ext);
            self.str(&r.basename);
            self.str(&r.folder_ctx);
            self.str(&r.sample_path);
        }

        self.u32(p.unique_files.len() as u32);
        for u in &p.unique_files {
            self.str(u);
        }

        self.i64(p.thinking_calls);
        self.i64(p.thinking_chars);
        self.i64(p.user_prompts);
        self.i64(p.user_chars);
        self.i64(p.error_events);
        self.i64(p.error_cats.api_net);
        self.i64(p.error_cats.edit_match);
        self.i64(p.error_cats.file_missing);
        self.i64(p.error_cats.state_arg);
        self.i64(p.checkpoints);
        self.i64(p.max_ctx);
        self.i64(p.longest_flow_sec);
        self.i64(p.total_flow_sec);
        self.i64(p.max_single_out);
        self.i64(p.max_single_in);
        self.i64(p.conv_calls);
        self.i64(p.weekend_calls);
        self.i64(p.media_events);
        self.u32(p.daily_models.len() as u32);
        for (dk, dm) in &p.daily_models {
            self.str(dk);
            self.map_str_i64(dm);
        }
        self.u32(p.daily_hourly.len() as u32);
        for (dk, hrs) in &p.daily_hourly {
            self.str(dk);
            let non_zero: u8 = hrs
                .iter()
                .filter(|h| h[0] != 0 || h[1] != 0 || h[2] != 0 || h[3] != 0)
                .count() as u8;
            self.0.push(non_zero);
            for (hr, h) in hrs.iter().enumerate() {
                if h[0] != 0 || h[1] != 0 || h[2] != 0 || h[3] != 0 {
                    self.0.push(hr as u8);
                    self.i64(h[0]);
                    self.i64(h[1]);
                    self.i64(h[2]);
                    self.i64(h[3]);
                }
            }
        }
        self.i64(p.human_flow_sec);
        self.i64(p.cache_creation_tokens);
        self.u32(p.daily_ext_ops.len() as u32);
        for (dk, eo) in &p.daily_ext_ops {
            self.str(dk);
            self.i64(eo[0]);
            self.i64(eo[1]);
        }
    }
}

struct BinReader<'a> {
    buf: &'a [u8],
    pos: usize,
}

impl<'a> BinReader<'a> {
    #[inline]
    fn take(&mut self, n: usize) -> Option<&'a [u8]> {
        let end = self.pos.checked_add(n)?;
        if end > self.buf.len() {
            return None;
        }
        let s = &self.buf[self.pos..end];
        self.pos = end;
        Some(s)
    }
    #[inline]
    fn u32(&mut self) -> Option<u32> {
        let b = self.take(4)?;
        Some(u32::from_le_bytes([b[0], b[1], b[2], b[3]]))
    }
    #[inline]
    fn u64(&mut self) -> Option<u64> {
        let b = self.take(8)?;
        Some(u64::from_le_bytes([
            b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7],
        ]))
    }
    #[inline]
    fn i64(&mut self) -> Option<i64> {
        let b = self.take(8)?;
        Some(i64::from_le_bytes([
            b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7],
        ]))
    }
    #[inline]
    fn f64(&mut self) -> Option<f64> {
        let b = self.take(8)?;
        Some(f64::from_le_bytes([
            b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7],
        ]))
    }
    #[inline]
    fn str(&mut self) -> Option<String> {
        let len = self.u32()? as usize;
        let b = self.take(len)?;
        std::str::from_utf8(b).ok().map(String::from)
    }
    fn map_str_i64(&mut self) -> Option<AHashMap<String, i64>> {
        let n = self.u32()? as usize;
        if n > 1_000_000 {
            return None;
        }
        let mut m = AHashMap::with_capacity(n);
        for _ in 0..n {
            let k = self.str()?;
            let v = self.i64()?;
            m.insert(k, v);
        }
        Some(m)
    }
    fn read_parsed(&mut self, bin_ver: u32) -> Option<ParsedTranscript> {
        let mut p = ParsedTranscript::default();
        p.v9 = self.i64()?;
        p.mtime = self.f64()?;
        p.size = self.u64()?;

        let dn = self.u32()? as usize;
        for _ in 0..dn {
            let k = self.str()?;
            let arr = [self.i64()?, self.i64()?, self.i64()?, self.i64()?];
            p.daily.insert(k, arr);
        }
        let don = self.u32()? as usize;
        for _ in 0..don {
            let k = self.str()?;
            let arr = [self.i64()?, self.i64()?];
            p.daily_ops.insert(k, arr);
        }

        p.first_day = self.str()?;
        p.last_day = self.str()?;
        p.first_prompt = self.str()?;

        let rdn = self.u32()? as usize;
        p.run_durations = Vec::with_capacity(rdn.min(4096));
        for _ in 0..rdn {
            p.run_durations.push(self.f64()?);
        }

        p.prompt_eff = PromptEff {
            short: (self.i64()?, self.f64()?, self.i64()?),
            detailed: (self.i64()?, self.f64()?, self.i64()?),
        };

        let pen = self.u32()? as usize;
        p.prompt_events = Vec::with_capacity(pen.min(256));
        for _ in 0..pen {
            p.prompt_events.push((self.str()?, self.f64()?, self.i64()?));
        }

        for x in &mut p.ai_stats {
            *x = self.i64()?;
        }
        let arn = self.u32()? as usize;
        p.ai_rules = AHashMap::with_capacity(arn);
        for _ in 0..arn {
            let k = self.str()?;
            p.ai_rules.insert(k, [self.i64()?, self.i64()?]);
        }

        p.multi_tool_steps = self.i64()?;
        p.max_parallel_tools = self.i64()?;
        for x in &mut p.hourly {
            *x = self.i64()?;
        }
        for x in &mut p.hourly_fresh {
            *x = self.i64()?;
        }

        let pcn = self.u32()? as usize;
        p.punchcard = Vec::with_capacity(pcn.min(168));
        for _ in 0..pcn {
            p.punchcard.push([self.i64()?, self.i64()?, self.i64()?]);
        }

        let wmn = self.u32()? as usize;
        p.weekly_models = AHashMap::with_capacity(wmn);
        for _ in 0..wmn {
            let wk = self.str()?;
            let wm = self.map_str_i64()?;
            p.weekly_models.insert(wk, wm);
        }

        let mn = self.u32()? as usize;
        p.models = AHashMap::with_capacity(mn);
        for _ in 0..mn {
            let k = self.str()?;
            p.models
                .insert(k, [self.i64()?, self.i64()?, self.i64()?, self.i64()?]);
        }

        p.tools = self.map_str_i64()?;
        p.mcp_servers = self.map_str_i64()?;
        p.mcp_tools = self.map_str_i64()?;
        p.cmd_bins = self.map_str_i64()?;
        p.file_exts = self.map_str_i64()?;

        let frwn = self.u32()? as usize;
        p.file_rw = AHashMap::with_capacity(frwn);
        for _ in 0..frwn {
            let k = self.str()?;
            let row = FileRwRow {
                reads: self.i64()?,
                writes: self.i64()?,
                ext: self.str()?,
                basename: self.str()?,
                folder_ctx: self.str()?,
                sample_path: self.str()?,
            };
            p.file_rw.insert(k, row);
        }

        let ufn = self.u32()? as usize;
        p.unique_files = Vec::with_capacity(ufn.min(4096));
        for _ in 0..ufn {
            p.unique_files.push(self.str()?);
        }

        p.thinking_calls = self.i64()?;
        p.thinking_chars = self.i64()?;
        p.user_prompts = self.i64()?;
        p.user_chars = self.i64()?;
        p.error_events = self.i64()?;
        p.error_cats = ErrorCats {
            api_net: self.i64()?,
            edit_match: self.i64()?,
            file_missing: self.i64()?,
            state_arg: self.i64()?,
        };
        p.checkpoints = self.i64()?;
        p.max_ctx = self.i64()?;
        p.longest_flow_sec = self.i64()?;
        p.total_flow_sec = self.i64()?;
        p.max_single_out = self.i64()?;
        p.max_single_in = self.i64()?;
        p.conv_calls = self.i64()?;
        p.weekend_calls = self.i64()?;
        p.media_events = self.i64()?;
        if bin_ver >= 2 {
            let dmn = self.u32()? as usize;
            p.daily_models = AHashMap::with_capacity(dmn);
            for _ in 0..dmn {
                let dk = self.str()?;
                let dm = self.map_str_i64()?;
                p.daily_models.insert(dk, dm);
            }
        }
        if bin_ver >= 3 {
            let dhn = self.u32()? as usize;
            p.daily_hourly = AHashMap::with_capacity(dhn);
            for _ in 0..dhn {
                let dk = self.str()?;
                let cnt = self.take(1)?[0] as usize;
                let mut hrs = [[0i64; 4]; 24];
                for _ in 0..cnt {
                    let hr = self.take(1)?[0] as usize;
                    let c = self.i64()?;
                    let inp = self.i64()?;
                    let ca = self.i64()?;
                    let out = self.i64()?;
                    if hr < 24 {
                        hrs[hr] = [c, inp, ca, out];
                    }
                }
                p.daily_hourly.insert(dk, hrs);
            }
        }
        if bin_ver >= 4 {
            p.human_flow_sec = self.i64()?;
            p.cache_creation_tokens = self.i64()?;
            let eon = self.u32()? as usize;
            p.daily_ext_ops = AHashMap::with_capacity(eon);
            for _ in 0..eon {
                let dk = self.str()?;
                let wr = self.i64()?;
                let sc = self.i64()?;
                p.daily_ext_ops.insert(dk, [wr, sc]);
            }
        }
        Some(p)
    }
}

pub fn encode_cache_bin(map: &AHashMap<String, std::sync::Arc<ParsedTranscript>>) -> Vec<u8> {
    let mut w = BinWriter(Vec::with_capacity(map.len() * 1536 + 16));
    w.0.extend_from_slice(BIN_MAGIC);
    w.u32(BIN_VERSION);
    w.u32(map.len() as u32);
    for (k, v) in map {
        w.str(k);
        w.write_parsed(v);
    }
    w.0
}

pub fn decode_cache_bin(bytes: &[u8]) -> Option<AHashMap<String, std::sync::Arc<ParsedTranscript>>> {
    if bytes.len() < 12 || &bytes[..4] != BIN_MAGIC {
        return None;
    }
    let mut r = BinReader { buf: bytes, pos: 4 };
    let bin_ver = r.u32()?;
    if bin_ver != 1 && bin_ver != 2 && bin_ver != 3 && bin_ver != BIN_VERSION {
        return None;
    }
    let count = r.u32()? as usize;
    if count > 200_000 {
        return None;
    }
    let mut out = AHashMap::with_capacity(count);
    for _ in 0..count {
        let k = r.str()?;
        let p = r.read_parsed(bin_ver)?;
        out.insert(k, std::sync::Arc::new(p));
    }
    if r.pos != bytes.len() {
        return None;
    }
    Some(out)
}

// ---------- SIMD Byte Pre-Filter & Zero-Copy Streaming Line Deserializer ----------

struct LineFinders {
    planner: memmem::Finder<'static>,
    tool_calls: memmem::Finder<'static>,
    input_tokens: memmem::Finder<'static>,
    output_tokens: memmem::Finder<'static>,
    user_input: memmem::Finder<'static>,
    user_explicit: memmem::Finder<'static>,
    checkpoint: memmem::Finder<'static>,
    error: memmem::Finder<'static>,
    media: memmem::Finder<'static>,
}

fn line_finders() -> &'static LineFinders {
    static F: OnceLock<LineFinders> = OnceLock::new();
    F.get_or_init(|| LineFinders {
        planner: memmem::Finder::new(b"\"PLANNER_RESPONSE\""),
        tool_calls: memmem::Finder::new(b"\"tool_calls\""),
        input_tokens: memmem::Finder::new(b"\"input_tokens\""),
        output_tokens: memmem::Finder::new(b"\"output_tokens\""),
        user_input: memmem::Finder::new(b"\"USER_INPUT\""),
        user_explicit: memmem::Finder::new(b"\"USER_EXPLICIT\""),
        checkpoint: memmem::Finder::new(b"\"CHECKPOINT\""),
        error: memmem::Finder::new(b"\"error\""),
        media: memmem::Finder::new(b"\"media\""),
    })
}

#[inline]
fn line_is_interesting(b: &[u8]) -> bool {
    let f = line_finders();
    f.planner.find(b).is_some()
        || f.tool_calls.find(b).is_some()
        || f.input_tokens.find(b).is_some()
        || f.output_tokens.find(b).is_some()
        || f.user_input.find(b).is_some()
        || f.user_explicit.find(b).is_some()
        || f.checkpoint.find(b).is_some()
        || f.error.find(b).is_some()
        || f.media.find(b).is_some()
}

#[derive(Default)]
struct LenientStr<'a>(Option<Cow<'a, str>>);

impl<'de: 'a, 'a> Deserialize<'de> for LenientStr<'a> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = LenientStr<'de>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                write!(f, "optional string")
            }
            fn visit_borrowed_str<E: de::Error>(self, v: &'de str) -> Result<Self::Value, E> {
                Ok(LenientStr(Some(Cow::Borrowed(v))))
            }
            fn visit_str<E: de::Error>(self, v: &str) -> Result<Self::Value, E> {
                Ok(LenientStr(Some(Cow::Owned(v.to_string()))))
            }
            fn visit_string<E: de::Error>(self, v: String) -> Result<Self::Value, E> {
                Ok(LenientStr(Some(Cow::Owned(v))))
            }
            fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(LenientStr(None))
            }
            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(LenientStr(None))
            }
            fn visit_bool<E: de::Error>(self, _: bool) -> Result<Self::Value, E> {
                Ok(LenientStr(None))
            }
            fn visit_i64<E: de::Error>(self, _: i64) -> Result<Self::Value, E> {
                Ok(LenientStr(None))
            }
            fn visit_u64<E: de::Error>(self, _: u64) -> Result<Self::Value, E> {
                Ok(LenientStr(None))
            }
            fn visit_f64<E: de::Error>(self, _: f64) -> Result<Self::Value, E> {
                Ok(LenientStr(None))
            }
            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Self::Value, A::Error> {
                while seq.next_element::<IgnoredAny>()?.is_some() {}
                Ok(LenientStr(None))
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                while map.next_entry::<IgnoredAny, IgnoredAny>()?.is_some() {}
                Ok(LenientStr(None))
            }
        }
        deserializer.deserialize_any(V)
    }
}

#[derive(Default, Clone, Copy)]
struct LenientI64(i64);

impl<'de> Deserialize<'de> for LenientI64 {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = LenientI64;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                write!(f, "lenient int")
            }
            fn visit_i64<E: de::Error>(self, v: i64) -> Result<Self::Value, E> {
                Ok(LenientI64(v))
            }
            fn visit_u64<E: de::Error>(self, v: u64) -> Result<Self::Value, E> {
                Ok(LenientI64(v as i64))
            }
            fn visit_f64<E: de::Error>(self, v: f64) -> Result<Self::Value, E> {
                Ok(LenientI64(v as i64))
            }
            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(LenientI64(0))
            }
            fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(LenientI64(0))
            }
            fn visit_bool<E: de::Error>(self, _: bool) -> Result<Self::Value, E> {
                Ok(LenientI64(0))
            }
            fn visit_str<E: de::Error>(self, _: &str) -> Result<Self::Value, E> {
                Ok(LenientI64(0))
            }
            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Self::Value, A::Error> {
                while seq.next_element::<IgnoredAny>()?.is_some() {}
                Ok(LenientI64(0))
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                while map.next_entry::<IgnoredAny, IgnoredAny>()?.is_some() {}
                Ok(LenientI64(0))
            }
        }
        deserializer.deserialize_any(V)
    }
}

/// Counts characters in `thinking` directly during JSON streaming without retaining the string.
#[derive(Default, Clone, Copy)]
struct ThinkingLen(Option<i64>);

impl<'de> Deserialize<'de> for ThinkingLen {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = ThinkingLen;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                write!(f, "thinking value")
            }
            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(ThinkingLen(None))
            }
            fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(ThinkingLen(None))
            }
            fn visit_bool<E: de::Error>(self, v: bool) -> Result<Self::Value, E> {
                Ok(if v { ThinkingLen(Some(4)) } else { ThinkingLen(None) })
            }
            fn visit_i64<E: de::Error>(self, v: i64) -> Result<Self::Value, E> {
                Ok(if v != 0 { ThinkingLen(Some(v.to_string().len() as i64)) } else { ThinkingLen(None) })
            }
            fn visit_u64<E: de::Error>(self, v: u64) -> Result<Self::Value, E> {
                Ok(if v != 0 { ThinkingLen(Some(v.to_string().len() as i64)) } else { ThinkingLen(None) })
            }
            fn visit_f64<E: de::Error>(self, v: f64) -> Result<Self::Value, E> {
                Ok(if v != 0.0 { ThinkingLen(Some(v.to_string().len() as i64)) } else { ThinkingLen(None) })
            }
            fn visit_str<E: de::Error>(self, v: &str) -> Result<Self::Value, E> {
                if v.is_empty() {
                    Ok(ThinkingLen(None))
                } else {
                    Ok(ThinkingLen(Some(v.chars().count() as i64)))
                }
            }
            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Self::Value, A::Error> {
                let mut arr = Vec::new();
                while let Some(el) = seq.next_element::<Value>()? {
                    arr.push(el);
                }
                if arr.is_empty() {
                    Ok(ThinkingLen(None))
                } else {
                    Ok(ThinkingLen(Some(Value::Array(arr).to_string().chars().count() as i64)))
                }
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                let mut m = serde_json::Map::new();
                while let Some((k, v)) = map.next_entry::<String, Value>()? {
                    m.insert(k, v);
                }
                if m.is_empty() {
                    Ok(ThinkingLen(None))
                } else {
                    Ok(ThinkingLen(Some(Value::Object(m).to_string().chars().count() as i64)))
                }
            }
        }
        deserializer.deserialize_any(V)
    }
}

/// Checks `error` truthiness & classifies error kind without storing huge payloads.
#[derive(Default, Clone, Copy)]
struct ErrorHint {
    truthy: bool,
    kind: &'static str,
}

impl<'de> Deserialize<'de> for ErrorHint {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = ErrorHint;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                write!(f, "error value")
            }
            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(ErrorHint { truthy: false, kind: "state_arg" })
            }
            fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(ErrorHint { truthy: false, kind: "state_arg" })
            }
            fn visit_bool<E: de::Error>(self, v: bool) -> Result<Self::Value, E> {
                Ok(ErrorHint { truthy: v, kind: "state_arg" })
            }
            fn visit_i64<E: de::Error>(self, v: i64) -> Result<Self::Value, E> {
                Ok(ErrorHint { truthy: v != 0, kind: "state_arg" })
            }
            fn visit_u64<E: de::Error>(self, v: u64) -> Result<Self::Value, E> {
                Ok(ErrorHint { truthy: v != 0, kind: "state_arg" })
            }
            fn visit_f64<E: de::Error>(self, v: f64) -> Result<Self::Value, E> {
                Ok(ErrorHint { truthy: v != 0.0, kind: "state_arg" })
            }
            fn visit_str<E: de::Error>(self, v: &str) -> Result<Self::Value, E> {
                if v.is_empty() {
                    Ok(ErrorHint { truthy: false, kind: "state_arg" })
                } else {
                    Ok(ErrorHint {
                        truthy: true,
                        kind: classify_error_kind_str(v),
                    })
                }
            }
            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Self::Value, A::Error> {
                let mut arr = Vec::new();
                while let Some(el) = seq.next_element::<Value>()? {
                    arr.push(el);
                }
                if arr.is_empty() {
                    Ok(ErrorHint { truthy: false, kind: "state_arg" })
                } else {
                    let s = Value::Array(arr).to_string();
                    Ok(ErrorHint {
                        truthy: true,
                        kind: classify_error_kind_str(&s),
                    })
                }
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                let mut m = serde_json::Map::new();
                while let Some((k, v)) = map.next_entry::<String, Value>()? {
                    m.insert(k, v);
                }
                if m.is_empty() {
                    Ok(ErrorHint { truthy: false, kind: "state_arg" })
                } else {
                    let s = Value::Object(m).to_string();
                    Ok(ErrorHint {
                        truthy: true,
                        kind: classify_error_kind_str(&s),
                    })
                }
            }
        }
        deserializer.deserialize_any(V)
    }
}

/// Counts `media` array elements without allocating media payloads.
#[derive(Default, Clone, Copy)]
struct MediaLen(i64);

impl<'de> Deserialize<'de> for MediaLen {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = MediaLen;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                write!(f, "media array")
            }
            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Self::Value, A::Error> {
                let mut n = 0i64;
                while seq.next_element::<IgnoredAny>()?.is_some() {
                    n += 1;
                }
                Ok(MediaLen(n))
            }
            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(MediaLen(0))
            }
            fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(MediaLen(0))
            }
            fn visit_bool<E: de::Error>(self, _: bool) -> Result<Self::Value, E> {
                Ok(MediaLen(0))
            }
            fn visit_i64<E: de::Error>(self, _: i64) -> Result<Self::Value, E> {
                Ok(MediaLen(0))
            }
            fn visit_u64<E: de::Error>(self, _: u64) -> Result<Self::Value, E> {
                Ok(MediaLen(0))
            }
            fn visit_f64<E: de::Error>(self, _: f64) -> Result<Self::Value, E> {
                Ok(MediaLen(0))
            }
            fn visit_str<E: de::Error>(self, _: &str) -> Result<Self::Value, E> {
                Ok(MediaLen(0))
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                while map.next_entry::<IgnoredAny, IgnoredAny>()?.is_some() {}
                Ok(MediaLen(0))
            }
        }
        deserializer.deserialize_any(V)
    }
}

#[derive(Default)]
struct RawToolArgs<'a> {
    is_object: bool,
    path_p: Option<Cow<'a, str>>,
    target_file: Option<Cow<'a, str>>,
    abs_path: Option<Cow<'a, str>>,
    path_lo: Option<Cow<'a, str>>,
    server_name: Option<Cow<'a, str>>,
    tool_name: Option<Cow<'a, str>>,
    command_line: Option<Cow<'a, str>>,
}

impl<'a> RawToolArgs<'a> {
    #[inline]
    fn best_path(&self) -> &str {
        self.path_p
            .as_deref()
            .filter(|s| !s.is_empty())
            .or_else(|| self.target_file.as_deref().filter(|s| !s.is_empty()))
            .or_else(|| self.abs_path.as_deref().filter(|s| !s.is_empty()))
            .or_else(|| self.path_lo.as_deref().filter(|s| !s.is_empty()))
            .unwrap_or("")
    }
}

impl<'de: 'a, 'a> Deserialize<'de> for RawToolArgs<'a> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = RawToolArgs<'de>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                write!(f, "tool args")
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                let mut out = RawToolArgs {
                    is_object: true,
                    ..Default::default()
                };
                while let Some(key) = map.next_key::<Cow<'de, str>>()? {
                    match key.as_ref() {
                        "Path" => out.path_p = map.next_value::<LenientStr<'de>>()?.0,
                        "TargetFile" => out.target_file = map.next_value::<LenientStr<'de>>()?.0,
                        "AbsolutePath" => out.abs_path = map.next_value::<LenientStr<'de>>()?.0,
                        "path" => out.path_lo = map.next_value::<LenientStr<'de>>()?.0,
                        "ServerName" => out.server_name = map.next_value::<LenientStr<'de>>()?.0,
                        "ToolName" => out.tool_name = map.next_value::<LenientStr<'de>>()?.0,
                        "CommandLine" => out.command_line = map.next_value::<LenientStr<'de>>()?.0,
                        _ => {
                            let _ = map.next_value::<IgnoredAny>()?;
                        }
                    }
                }
                Ok(out)
            }
            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(RawToolArgs::default())
            }
            fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(RawToolArgs::default())
            }
            fn visit_bool<E: de::Error>(self, _: bool) -> Result<Self::Value, E> {
                Ok(RawToolArgs::default())
            }
            fn visit_i64<E: de::Error>(self, _: i64) -> Result<Self::Value, E> {
                Ok(RawToolArgs::default())
            }
            fn visit_u64<E: de::Error>(self, _: u64) -> Result<Self::Value, E> {
                Ok(RawToolArgs::default())
            }
            fn visit_f64<E: de::Error>(self, _: f64) -> Result<Self::Value, E> {
                Ok(RawToolArgs::default())
            }
            fn visit_str<E: de::Error>(self, _: &str) -> Result<Self::Value, E> {
                Ok(RawToolArgs::default())
            }
            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Self::Value, A::Error> {
                while seq.next_element::<IgnoredAny>()?.is_some() {}
                Ok(RawToolArgs::default())
            }
        }
        deserializer.deserialize_any(V)
    }
}

#[derive(Default)]
struct RawToolInner<'a>(Option<Cow<'a, str>>);

impl<'de: 'a, 'a> Deserialize<'de> for RawToolInner<'a> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = RawToolInner<'de>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                write!(f, "tool inner")
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                let mut name = None;
                while let Some(key) = map.next_key::<Cow<'de, str>>()? {
                    if key.as_ref() == "name" {
                        name = map.next_value::<LenientStr<'de>>()?.0;
                    } else {
                        let _ = map.next_value::<IgnoredAny>()?;
                    }
                }
                Ok(RawToolInner(name))
            }
            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(RawToolInner(None))
            }
            fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(RawToolInner(None))
            }
            fn visit_bool<E: de::Error>(self, _: bool) -> Result<Self::Value, E> {
                Ok(RawToolInner(None))
            }
            fn visit_i64<E: de::Error>(self, _: i64) -> Result<Self::Value, E> {
                Ok(RawToolInner(None))
            }
            fn visit_u64<E: de::Error>(self, _: u64) -> Result<Self::Value, E> {
                Ok(RawToolInner(None))
            }
            fn visit_f64<E: de::Error>(self, _: f64) -> Result<Self::Value, E> {
                Ok(RawToolInner(None))
            }
            fn visit_str<E: de::Error>(self, _: &str) -> Result<Self::Value, E> {
                Ok(RawToolInner(None))
            }
            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Self::Value, A::Error> {
                while seq.next_element::<IgnoredAny>()?.is_some() {}
                Ok(RawToolInner(None))
            }
        }
        deserializer.deserialize_any(V)
    }
}

#[derive(Default)]
struct RawToolCall<'a> {
    is_object: bool,
    name: Option<Cow<'a, str>>,
    tool_name: Option<Cow<'a, str>>,
    args: RawToolArgs<'a>,
}

impl<'a> RawToolCall<'a> {
    #[inline]
    fn resolved_name(&self) -> Option<&str> {
        if !self.is_object {
            return None;
        }
        self.name
            .as_deref()
            .filter(|s| !s.is_empty())
            .or_else(|| self.tool_name.as_deref().filter(|s| !s.is_empty()))
    }
}

impl<'de: 'a, 'a> Deserialize<'de> for RawToolCall<'a> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = RawToolCall<'de>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                write!(f, "tool call")
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                let mut tc = RawToolCall {
                    is_object: true,
                    ..Default::default()
                };
                while let Some(key) = map.next_key::<Cow<'de, str>>()? {
                    match key.as_ref() {
                        "name" => tc.name = map.next_value::<LenientStr<'de>>()?.0,
                        "tool" => tc.tool_name = map.next_value::<RawToolInner<'de>>()?.0,
                        "args" => tc.args = map.next_value::<RawToolArgs<'de>>()?,
                        _ => {
                            let _ = map.next_value::<IgnoredAny>()?;
                        }
                    }
                }
                Ok(tc)
            }
            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(RawToolCall::default())
            }
            fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(RawToolCall::default())
            }
            fn visit_bool<E: de::Error>(self, _: bool) -> Result<Self::Value, E> {
                Ok(RawToolCall::default())
            }
            fn visit_i64<E: de::Error>(self, _: i64) -> Result<Self::Value, E> {
                Ok(RawToolCall::default())
            }
            fn visit_u64<E: de::Error>(self, _: u64) -> Result<Self::Value, E> {
                Ok(RawToolCall::default())
            }
            fn visit_f64<E: de::Error>(self, _: f64) -> Result<Self::Value, E> {
                Ok(RawToolCall::default())
            }
            fn visit_str<E: de::Error>(self, _: &str) -> Result<Self::Value, E> {
                Ok(RawToolCall::default())
            }
            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Self::Value, A::Error> {
                while seq.next_element::<IgnoredAny>()?.is_some() {}
                Ok(RawToolCall::default())
            }
        }
        deserializer.deserialize_any(V)
    }
}

#[derive(Default)]
struct ToolCallsVec<'a>(Vec<RawToolCall<'a>>);

impl<'de: 'a, 'a> Deserialize<'de> for ToolCallsVec<'a> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = ToolCallsVec<'de>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                write!(f, "tool_calls array")
            }
            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Self::Value, A::Error> {
                let mut v = Vec::new();
                while let Some(el) = seq.next_element::<RawToolCall<'de>>()? {
                    v.push(el);
                }
                Ok(ToolCallsVec(v))
            }
            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(ToolCallsVec(Vec::new()))
            }
            fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(ToolCallsVec(Vec::new()))
            }
            fn visit_bool<E: de::Error>(self, _: bool) -> Result<Self::Value, E> {
                Ok(ToolCallsVec(Vec::new()))
            }
            fn visit_i64<E: de::Error>(self, _: i64) -> Result<Self::Value, E> {
                Ok(ToolCallsVec(Vec::new()))
            }
            fn visit_u64<E: de::Error>(self, _: u64) -> Result<Self::Value, E> {
                Ok(ToolCallsVec(Vec::new()))
            }
            fn visit_f64<E: de::Error>(self, _: f64) -> Result<Self::Value, E> {
                Ok(ToolCallsVec(Vec::new()))
            }
            fn visit_str<E: de::Error>(self, _: &str) -> Result<Self::Value, E> {
                Ok(ToolCallsVec(Vec::new()))
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                while map.next_entry::<IgnoredAny, IgnoredAny>()?.is_some() {}
                Ok(ToolCallsVec(Vec::new()))
            }
        }
        deserializer.deserialize_any(V)
    }
}

#[derive(Default)]
struct RawTranscriptLine<'a> {
    typ: Option<Cow<'a, str>>,
    source: Option<Cow<'a, str>>,
    created_at: Option<Cow<'a, str>>,
    status: Option<Cow<'a, str>>,
    model: Option<Cow<'a, str>>,
    content: Option<Cow<'a, str>>,
    input_tokens: i64,
    cache_read_tokens: i64,
    cache_creation_tokens: i64,
    output_tokens: i64,
    thinking_len: Option<i64>,
    error: ErrorHint,
    media_len: i64,
    tool_calls: Vec<RawToolCall<'a>>,
}

impl<'de: 'a, 'a> Deserialize<'de> for RawTranscriptLine<'a> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = RawTranscriptLine<'de>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                write!(f, "transcript json line")
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                let mut out = RawTranscriptLine::default();
                while let Some(key) = map.next_key::<Cow<'de, str>>()? {
                    match key.as_ref() {
                        "type" => out.typ = map.next_value::<LenientStr<'de>>()?.0,
                        "source" => out.source = map.next_value::<LenientStr<'de>>()?.0,
                        "created_at" => out.created_at = map.next_value::<LenientStr<'de>>()?.0,
                        "status" => out.status = map.next_value::<LenientStr<'de>>()?.0,
                        "model" => out.model = map.next_value::<LenientStr<'de>>()?.0,
                        "content" => out.content = map.next_value::<LenientStr<'de>>()?.0,
                        "input_tokens" => out.input_tokens = map.next_value::<LenientI64>()?.0,
                        "cache_read_tokens" => {
                            out.cache_read_tokens = map.next_value::<LenientI64>()?.0
                        }
                        "cache_creation_input_tokens" | "cache_creation_tokens" => {
                            out.cache_creation_tokens = map.next_value::<LenientI64>()?.0
                        }
                        "output_tokens" => out.output_tokens = map.next_value::<LenientI64>()?.0,
                        "thinking" => out.thinking_len = map.next_value::<ThinkingLen>()?.0,
                        "error" => out.error = map.next_value::<ErrorHint>()?,
                        "media" => out.media_len = map.next_value::<MediaLen>()?.0,
                        "tool_calls" => out.tool_calls = map.next_value::<ToolCallsVec<'de>>()?.0,
                        _ => {
                            let _ = map.next_value::<IgnoredAny>()?;
                        }
                    }
                }
                Ok(out)
            }
        }
        deserializer.deserialize_map(V)
    }
}

pub fn parse_transcript_typed(path: &Path, cutoff_day: &str) -> Option<ParsedTranscript> {
    let meta = fs::metadata(path).ok()?;
    let st_mtime = mtime_f64(&meta);
    let st_size = meta.len();
    let file = File::open(path).ok()?;
    let mut reader = BufReader::with_capacity(64 * 1024, file);

    let mut daily: BTreeMap<String, [i64; 4]> = BTreeMap::new();
    let mut daily_ops: BTreeMap<String, [i64; 2]> = BTreeMap::new();
    let mut daily_ext_ops: AHashMap<String, [i64; 2]> = AHashMap::new();
    let mut cache_creation_tokens = 0i64;
    let mut user_epochs: Vec<f64> = Vec::with_capacity(32);
    let mut hourly = [0i64; 24];
    let mut hourly_fresh = [0i64; 24];
    let mut punchcard = [[0i64; 24]; 7];
    let mut weekly_models: AHashMap<String, AHashMap<String, i64>> = AHashMap::new();
    let mut daily_models: AHashMap<String, AHashMap<String, i64>> = AHashMap::new();
    let mut daily_hourly: AHashMap<String, [[i64; 4]; 24]> = AHashMap::new();
    let mut models: AHashMap<String, [i64; 4]> = AHashMap::new();
    let mut tools: AHashMap<String, i64> = AHashMap::new();
    let mut mcp_servers: AHashMap<String, i64> = AHashMap::new();
    let mut mcp_tools: AHashMap<String, i64> = AHashMap::new();
    let mut cmd_bins: AHashMap<String, i64> = AHashMap::new();
    let mut file_exts: AHashMap<String, i64> = AHashMap::new();
    let mut language_growth: AHashMap<String, [i64; 3]> = AHashMap::new();
    let mut file_rw: AHashMap<String, FileRwRow> = AHashMap::new();
    let mut unique_files: AHashSet<String> = AHashSet::new();
    let mut err_api = 0i64;
    let mut err_edit = 0i64;
    let mut err_missing = 0i64;
    let mut err_state = 0i64;

    let mut thinking_calls = 0i64;
    let mut thinking_chars = 0i64;
    let mut user_prompts = 0i64;
    let mut user_chars = 0i64;
    let mut first_prompt = String::new();
    let mut error_events = 0i64;
    let mut checkpoints = 0i64;
    let mut max_ctx = 0i64;
    let mut max_single_out = 0i64;
    let mut max_single_in = 0i64;
    let mut conv_calls = 0i64;
    let mut weekend_calls = 0i64;
    let mut media_events = 0i64;
    let mut epochs: Vec<f64> = Vec::with_capacity(64);
    let mut run_durations: Vec<f64> = Vec::new();
    let mut pe_short = (0i64, 0.0f64, 0i64);
    let mut pe_det = (0i64, 0.0f64, 0i64);
    let mut prompt_events: Vec<(String, f64, i64)> = Vec::new();
    let mut multi_tool_steps = 0i64;
    let mut max_parallel_tools = 0i64;
    let mut ai_reply_cnt = 0i64;
    let mut ai_reply_chars = 0i64;
    let mut ai_bold_cnt = 0i64;
    let mut ai_table_cnt = 0i64;
    let mut ai_code_cnt = 0i64;
    let mut ai_rules: AHashMap<String, [i64; 2]> = AHashMap::new();

    let mut run_u_ep: Option<f64> = None;
    let mut run_prev_ep: Option<f64> = None;
    let mut run_active_sec = 0.0f64;
    let mut run_steps = 0i64;
    let mut run_len = 0usize;
    let mut run_head = String::new();
    let mut run_tools = 0i64;

    let flush_run = |run_u_ep: &mut Option<f64>,
                     run_prev_ep: &mut Option<f64>,
                     run_active_sec: &mut f64,
                     run_steps: &mut i64,
                     run_len: &mut usize,
                     run_head: &mut String,
                     run_tools: &mut i64,
                     prompt_events: &mut Vec<(String, f64, i64)>,
                     run_durations: &mut Vec<f64>,
                     pe_short: &mut (i64, f64, i64),
                     pe_det: &mut (i64, f64, i64)| {
        let active_min = *run_active_sec / 60.0;
        let mins_r = round_dp(active_min, 1);
        if !run_head.is_empty() && prompt_events.len() < 150 {
            let head80: String = run_head.chars().take(80).collect();
            prompt_events.push((head80, mins_r, *run_tools));
        }
        if run_u_ep.is_some() && *run_steps > 0 && active_min >= 0.05 {
            run_durations.push(mins_r);
            if *run_len > 0 {
                if *run_len < 30 {
                    pe_short.0 += 1;
                    pe_short.1 += active_min;
                    pe_short.2 += *run_tools;
                } else if *run_len >= 100 {
                    pe_det.0 += 1;
                    pe_det.1 += active_min;
                    pe_det.2 += *run_tools;
                }
            }
        }
        *run_u_ep = None;
        *run_prev_ep = None;
        *run_active_sec = 0.0;
        *run_steps = 0;
        *run_tools = 0;
        *run_len = 0;
        run_head.clear();
    };

    let cutoff_bytes = cutoff_day.as_bytes();
    let mut last_model = String::new();
    let mut raw_buf = Vec::with_capacity(8192);
    let mut utf8_fallback = String::new();

    // Per-file YMD / ISO-week string cache (avoids formatting dates 57k+ times)
    let mut cached_ymd: (i32, u8, u8) = (0, 0, 0);
    let mut cached_day_str = String::new();
    let mut cached_wk_str = String::new();

    loop {
        raw_buf.clear();
        let n = reader.read_until(b'\n', &mut raw_buf).ok()?;
        if n == 0 {
            break;
        }
        if !line_is_interesting(&raw_buf) {
            continue;
        }
        let line_str: &str = match std::str::from_utf8(&raw_buf) {
            Ok(s) => s,
            Err(_) => {
                utf8_fallback.clear();
                utf8_fallback.push_str(&String::from_utf8_lossy(&raw_buf));
                &utf8_fallback
            }
        };
        let Ok(d) = serde_json::from_str::<RawTranscriptLine<'_>>(line_str) else {
            continue;
        };

        let created_s = d.created_at.as_deref().unwrap_or("");
        let typ = d.typ.as_deref().unwrap_or("");
        let src = d.source.as_deref().unwrap_or("");

        let mut parsed_dt = None;
        if !cutoff_bytes.is_empty() {
            if let Some(m) = d.model.as_deref().filter(|s| !s.is_empty()) {
                last_model.clear();
                last_model.push_str(m);
            }
            if !created_s.is_empty() {
                let dt_cut = parse_iso_fast_local(created_s, st_mtime);
                let ymd_b = dt_cut.ymd_bytes();
                if ymd_b.as_slice() < cutoff_bytes {
                    if (src == "USER_EXPLICIT" || typ == "USER_INPUT") && first_prompt.is_empty() {
                        let txt0 = d.content.as_deref().unwrap_or("").trim();
                        if !txt0.is_empty() {
                            first_prompt = clean_user_prompt_snippet(txt0);
                        }
                    }
                    continue;
                }
                parsed_dt = Some(dt_cut);
            }
        }

        if typ == "CHECKPOINT" {
            checkpoints += 1;
        }

        if d.error.truthy || d.status.as_deref() == Some("ERROR") {
            error_events += 1;
            match d.error.kind {
                "api_net" => err_api += 1,
                "edit_match" => err_edit += 1,
                "file_missing" => err_missing += 1,
                _ => err_state += 1,
            }
        }

        if src == "USER_EXPLICIT" || typ == "USER_INPUT" {
            let txt = d.content.as_deref().unwrap_or("").trim();
            let body = clean_user_prompt_body(txt);
            if !body.is_empty() {
                flush_run(
                    &mut run_u_ep,
                    &mut run_prev_ep,
                    &mut run_active_sec,
                    &mut run_steps,
                    &mut run_len,
                    &mut run_head,
                    &mut run_tools,
                    &mut prompt_events,
                    &mut run_durations,
                    &mut pe_short,
                    &mut pe_det,
                );
                user_prompts += 1;
                let body_chars = body.chars().count();
                user_chars += body_chars as i64;
                let snip = clean_user_prompt_snippet(txt);
                if first_prompt.is_empty() && !snip.is_empty() {
                    first_prompt = snip;
                }
                let u_ep = if !created_s.is_empty() {
                    let ft = parsed_dt.unwrap_or_else(|| parse_iso_fast_local(created_s, st_mtime));
                    parsed_dt = Some(ft);
                    user_epochs.push(ft.epoch);
                    Some(ft.epoch)
                } else {
                    None
                };
                run_u_ep = u_ep;
                run_prev_ep = u_ep;
                run_active_sec = 0.0;
                run_steps = 0;
                run_len = body_chars;
                run_head = body.chars().take(160).collect();
            }
        }

        if src == "MODEL" && typ == "PLANNER_RESPONSE" {
            let reply_txt = d.content.as_deref().unwrap_or("").trim();
            if !reply_txt.is_empty() && !reply_txt.starts_with("Task completed and findings reported")
            {
                ai_reply_cnt += 1;
                ai_reply_chars += reply_txt.chars().count() as i64;
                if reply_txt.contains("**") {
                    ai_bold_cnt += 1;
                }
                if reply_txt.contains("\n|")
                    || reply_txt.contains("| ---")
                    || reply_txt.contains("|---")
                {
                    ai_table_cnt += 1;
                }
                if reply_txt.contains("```") {
                    ai_code_cnt += 1;
                }
                let cleaned_ai = clean_ai_reply_text(reply_txt);
                if !cleaned_ai.is_empty() {
                    for rule in default_ai_phrase_rules() {
                        let cnt = rule.regex.find_iter(&cleaned_ai).count() as i64;
                        if cnt > 0 {
                            let row = ai_rules.entry(rule.key.to_string()).or_insert([0, 0]);
                            row[0] += 1;
                            row[1] += cnt;
                        }
                    }
                }
            }
        }

        let in_t = d.input_tokens;
        let ca_t = d.cache_read_tokens;
        cache_creation_tokens += d.cache_creation_tokens;
        let ou_t = d.output_tokens;
        let has_tcs = !d.tool_calls.is_empty();
        let need_dt = has_tcs || d.thinking_len.is_some() || in_t != 0 || ca_t != 0 || ou_t != 0;

        let dt = if need_dt {
            Some(parsed_dt.unwrap_or_else(|| parse_iso_fast_local(created_s, st_mtime)))
        } else {
            None
        };

        if let Some(ft) = dt {
            if (ft.year, ft.month, ft.day) != cached_ymd {
                cached_ymd = (ft.year, ft.month, ft.day);
                let ymd_b = ft.ymd_bytes();
                cached_day_str.clear();
                cached_day_str.push_str(std::str::from_utf8(&ymd_b).unwrap_or("1970-01-01"));
                let (iy, iw) = iso_week_from_ymd(ft.year, ft.month, ft.day);
                cached_wk_str.clear();
                use std::fmt::Write as _;
                let _ = write!(cached_wk_str, "{iy:04}-W{iw:02}");
            }
        }

        if src == "MODEL" {
            if let (Some(dt_v), Some(_)) = (dt, run_u_ep) {
                if let Some(prev) = run_prev_ep {
                    let step_gap = dt_v.epoch - prev;
                    if step_gap > 0.0 && step_gap <= 360.0 {
                        run_active_sec += step_gap;
                    }
                }
                run_prev_ep = Some(dt_v.epoch);
                run_steps += 1;
            }
        }

        if has_tcs {
            let mut tc_count = 0i64;
            for tc in &d.tool_calls {
                if tc.resolved_name().is_some() {
                    tc_count += 1;
                }
            }
            if tc_count > 1 {
                multi_tool_steps += 1;
            }
            if tc_count > max_parallel_tools {
                max_parallel_tools = tc_count;
            }
            if !run_head.is_empty() {
                run_tools += tc_count;
            }
            // Split one step's output among all named calls (including reads).
            // Keep the remainder deterministic and never count the whole step twice.
            let mut call_index = 0;
            for tc in &d.tool_calls {
                let Some(nm) = tc.resolved_name() else {
                    continue;
                };
                let share = ou_t.max(0) / tc_count + i64::from(call_index < ou_t.max(0) % tc_count);
                call_index += 1;
                if let Some(v) = tools.get_mut(nm) {
                    *v += 1;
                } else {
                    tools.insert(nm.to_string(), 1);
                }
                if !cached_day_str.is_empty() && (cutoff_day.is_empty() || cached_day_str.as_str() >= cutoff_day) {
                    let is_wr = crate::constants::is_write_tool(nm);
                    let is_sc = matches!(nm, "search_web" | "read_url_content" | "webview_browser" | "browser_click" | "browser_navigate");
                    if is_wr || is_sc {
                        let eo = daily_ext_ops.entry(cached_day_str.clone()).or_insert([0, 0]);
                        if is_wr { eo[0] += 1; }
                        if is_sc { eo[1] += 1; }
                    }
                }
                if is_file_tool(nm) && tc.args.is_object {
                    let (fpath, ext, bn, is_scratch, folder_ctx) =
                        extract_file_info_str(tc.args.best_path());
                    if !fpath.is_empty() {
                        if !unique_files.contains(fpath.as_str()) {
                            unique_files.insert(fpath.clone());
                        }
                    }
                    if !ext.is_empty() {
                        if let Some(v) = file_exts.get_mut(ext.as_str()) {
                            *v += 1;
                        } else {
                            file_exts.insert(ext.clone(), 1);
                        }
                    }
                    if !fpath.is_empty() && !bn.is_empty() && !is_scratch {
                        let entry = file_rw.entry(fpath).or_insert_with(|| FileRwRow {
                            reads: 0,
                            writes: 0,
                            ext: ext.clone(),
                            basename: bn,
                            folder_ctx,
                            sample_path: String::new(),
                        });
                        if is_read_tool(nm) {
                            entry.reads += 1;
                        } else {
                            entry.writes += 1;
                            if !ext.is_empty() {
                                let g = language_growth.entry(ext.to_ascii_lowercase()).or_default();
                                g[0] += share;
                                g[1] += 1;
                                g[2] += i64::from(ou_t <= 0);
                            }
                        }
                        if entry.ext.is_empty() && !ext.is_empty() {
                            entry.ext = ext;
                        }
                    }
                } else if nm == "call_mcp_tool" && tc.args.is_object {
                    let srv_n = tc
                        .args
                        .server_name
                        .as_deref()
                        .unwrap_or("")
                        .trim()
                        .trim_matches(&['"', '\''][..]);
                    let t_n = tc
                        .args
                        .tool_name
                        .as_deref()
                        .unwrap_or("")
                        .trim()
                        .trim_matches(&['"', '\''][..]);
                    if !srv_n.is_empty() {
                        if let Some(v) = mcp_servers.get_mut(srv_n) {
                            *v += 1;
                        } else {
                            mcp_servers.insert(srv_n.to_string(), 1);
                        }
                        if !t_n.is_empty() {
                            *mcp_tools.entry(format!("{srv_n}/{t_n}")).or_insert(0) += 1;
                        }
                    }
                } else if nm == "run_command" && tc.args.is_object {
                    let cmd_line = tc.args.command_line.as_deref().unwrap_or("");
                    let cbin = normalize_cmd_bin(cmd_line);
                    if !cbin.is_empty() {
                        if let Some(v) = cmd_bins.get_mut(cbin.as_str()) {
                            *v += 1;
                        } else {
                            cmd_bins.insert(cbin, 1);
                        }
                    }
                }
            }
            if tc_count > 0 && dt.is_some() {
                if let Some(op_row) = daily_ops.get_mut(cached_day_str.as_str()) {
                    op_row[0] += tc_count;
                } else {
                    daily_ops.insert(cached_day_str.clone(), [tc_count, 0]);
                }
            }
        }

        if let Some(th_len) = d.thinking_len {
            thinking_calls += 1;
            thinking_chars += th_len;
            if dt.is_some() {
                if let Some(op_row) = daily_ops.get_mut(cached_day_str.as_str()) {
                    op_row[1] += 1;
                } else {
                    daily_ops.insert(cached_day_str.clone(), [0, 1]);
                }
            }
        }

        if d.media_len > 0 {
            media_events += d.media_len;
        }

        if in_t == 0 && ca_t == 0 && ou_t == 0 {
            continue;
        }

        conv_calls += 1;
        let ctx_sz = in_t + ca_t;
        if ctx_sz > max_ctx {
            max_ctx = ctx_sz;
        }
        if ou_t > max_single_out {
            max_single_out = ou_t;
        }
        if in_t > max_single_in {
            max_single_in = in_t;
        }

        let d_model = d.model.as_deref().filter(|s| !s.is_empty());
        if let Some(dm) = d_model {
            if last_model.as_str() != dm {
                last_model.clear();
                last_model.push_str(dm);
            }
        }
        let model_str: &str = if !last_model.is_empty() {
            last_model.as_str()
        } else {
            "unknown"
        };

        if let Some(m_row) = models.get_mut(model_str) {
            m_row[0] += 1;
            m_row[1] += in_t;
            m_row[2] += ca_t;
            m_row[3] += ou_t;
        } else {
            models.insert(model_str.to_string(), [1, in_t, ca_t, ou_t]);
        }

        let dt_v = dt.unwrap();
        epochs.push(dt_v.epoch);
        if let Some(d_row) = daily.get_mut(cached_day_str.as_str()) {
            d_row[0] += 1;
            d_row[1] += in_t;
            d_row[2] += ca_t;
            d_row[3] += ou_t;
        } else {
            daily.insert(cached_day_str.clone(), [1, in_t, ca_t, ou_t]);
        }

        let wd = dt_v.weekday as usize;
        let hr = dt_v.hour as usize;
        hourly[hr] += 1;
        hourly_fresh[hr] += in_t + ou_t;
        if hr < 24 {
            let dh = daily_hourly
                .entry(cached_day_str.clone())
                .or_insert([[0i64; 4]; 24]);
            dh[hr][0] += 1;
            dh[hr][1] += in_t;
            dh[hr][2] += ca_t;
            dh[hr][3] += ou_t;
        }
        punchcard[wd][hr] += 1;
        if wd >= 5 {
            weekend_calls += 1;
        }

        if let Some(wm) = weekly_models.get_mut(cached_wk_str.as_str()) {
            if let Some(v) = wm.get_mut(model_str) {
                *v += in_t + ou_t;
            } else {
                wm.insert(model_str.to_string(), in_t + ou_t);
            }
        } else {
            let mut wm = AHashMap::with_capacity(4);
            wm.insert(model_str.to_string(), in_t + ou_t);
            weekly_models.insert(cached_wk_str.clone(), wm);
        }

        if let Some(dm) = daily_models.get_mut(cached_day_str.as_str()) {
            if let Some(v) = dm.get_mut(model_str) {
                *v += in_t + ou_t;
            } else {
                dm.insert(model_str.to_string(), in_t + ou_t);
            }
        } else {
            let mut dm = AHashMap::with_capacity(4);
            dm.insert(model_str.to_string(), in_t + ou_t);
            daily_models.insert(cached_day_str.clone(), dm);
        }
    }

    flush_run(
        &mut run_u_ep,
        &mut run_prev_ep,
        &mut run_active_sec,
        &mut run_steps,
        &mut run_len,
        &mut run_head,
        &mut run_tools,
        &mut prompt_events,
        &mut run_durations,
        &mut pe_short,
        &mut pe_det,
    );

    let mut longest_flow_sec = 0.0f64;
    let mut total_flow_sec = 0.0f64;
    if epochs.len() >= 2 {
        epochs.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
        let mut cur_flow = 0.0f64;
        for i in 1..epochs.len() {
            let gap = epochs[i] - epochs[i - 1];
            if (0.0..=1500.0).contains(&gap) {
                cur_flow += gap;
                total_flow_sec += gap;
                if cur_flow > longest_flow_sec {
                    longest_flow_sec = cur_flow;
                }
            } else {
                cur_flow = 0.0;
            }
        }
    }

    let mut human_flow_sec = 0.0f64;
    if user_epochs.len() >= 2 {
        user_epochs.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
        let mut cur_hf = 0.0f64;
        for i in 1..user_epochs.len() {
            let gap = user_epochs[i] - user_epochs[i - 1];
            // Cap realistic human round-trip flow at 15 min between user prompts (#69)
            if (0.0..=900.0).contains(&gap) {
                cur_hf += gap;
                if cur_hf > human_flow_sec {
                    human_flow_sec = cur_hf;
                }
            } else {
                cur_hf = 0.0;
            }
        }
    }

    let first_day = daily.keys().next().cloned().unwrap_or_default();
    let last_day = daily.keys().next_back().cloned().unwrap_or_default();

    let mut punchcard_sparse = Vec::new();
    for wd in 0..7 {
        for hr in 0..24 {
            if punchcard[wd][hr] > 0 {
                punchcard_sparse.push([wd as i64, hr as i64, punchcard[wd][hr]]);
            }
        }
    }

    let uniq_hashes: BTreeSet<String> = unique_files
        .iter()
        .map(|p| md5_hex12(p.as_bytes()))
        .collect();
    let uniq_sorted: Vec<String> = uniq_hashes.into_iter().collect();

    Some(ParsedTranscript {
        v9: CACHE_VERSION,
        mtime: st_mtime,
        size: st_size,
        daily,
        daily_ops,
        first_day,
        last_day,
        first_prompt,
        run_durations,
        prompt_eff: PromptEff {
            short: pe_short,
            detailed: pe_det,
        },
        prompt_events,
        ai_stats: [
            ai_reply_cnt,
            ai_reply_chars,
            ai_bold_cnt,
            ai_table_cnt,
            ai_code_cnt,
        ],
        ai_rules,
        multi_tool_steps,
        max_parallel_tools,
        hourly,
        hourly_fresh,
        punchcard: punchcard_sparse,
        weekly_models,
        daily_models,
        daily_hourly,
        models,
        tools,
        mcp_servers,
        mcp_tools,
        cmd_bins,
        file_exts,
        language_growth: Some(language_growth),
        file_rw,
        unique_files: uniq_sorted,
        thinking_calls,
        thinking_chars,
        user_prompts,
        user_chars,
        error_events,
        error_cats: ErrorCats {
            api_net: err_api,
            edit_match: err_edit,
            file_missing: err_missing,
            state_arg: err_state,
        },
        checkpoints,
        max_ctx,
        longest_flow_sec: longest_flow_sec.round() as i64,
        total_flow_sec: total_flow_sec.round() as i64,
        human_flow_sec: human_flow_sec.round() as i64,
        cache_creation_tokens,
        daily_ext_ops,
        max_single_out,
        max_single_in,
        conv_calls,
        weekend_calls,
        media_events,
    })
}
