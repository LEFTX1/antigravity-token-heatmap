#![recursion_limit = "256"]

mod achievements;
mod agg_metrics;
mod aggregator;
mod constants;
mod curve_analytics;
mod domains;
mod flipbook_html;
mod live_sessions;
mod live_state;
mod mcp_stdio;
mod metadata;
mod parser;
mod places;
mod proxy;
mod session_curve;
mod storage;
mod updater;
mod weather;

#[cfg(test)]
mod tests;

use serde_json::json;
use std::env;
use std::path::PathBuf;

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();

    let mut data_dir: Option<PathBuf> = None;
    let mut brief = false;
    let mut dump_json = false;
    let mut window_days: i64 = 0;

    let mut i = 0;
    while i < args.len() {
        let a = &args[i];
        if let Some(rest) = a.strip_prefix("--data_dir=") {
            if !storage::is_unexpanded_data_dir(rest) {
                data_dir = Some(PathBuf::from(rest));
            }
        } else if a == "--data_dir" || a == "--data-dir" {
            if let Some(next) = args.get(i + 1) {
                if !storage::is_unexpanded_data_dir(next) {
                    data_dir = Some(PathBuf::from(next));
                }
                i += 1;
            }
        } else if let Some(rest) = a.strip_prefix("--data-dir=") {
            if !storage::is_unexpanded_data_dir(rest) {
                data_dir = Some(PathBuf::from(rest));
            }
        } else if a == "--brief" {
            brief = true;
        } else if a == "--dump-json" {
            dump_json = true;
        } else if a == "--window" {
            if let Some(next) = args.get(i + 1) {
                window_days = next.parse().unwrap_or(0);
                i += 1;
            }
        } else if let Some(rest) = a.strip_prefix("--window=") {
            window_days = rest.parse().unwrap_or(0);
        }
        i += 1;
    }

    if brief || dump_json {
        let data = aggregator::collect_heatmap_data(data_dir.as_deref(), window_days, false);
        if brief {
            let out = json!({
                "windowDays": data["windowDays"],
                "summary": data["summary"],
                "tools": data["tools"],
                "peakDay": data["peakDay"],
                "chronotype": {
                    "title": data["chronotype"]["title"],
                    "desc": data["chronotype"]["desc"],
                    "peakHr": data["chronotype"]["peakHr"],
                },
                "modelsCount": data["models"].as_array().map(|a| a.len()).unwrap_or(0),
                "achievementsCount": data["achievements"].as_array().map(|a| a.len()).unwrap_or(0),
            });
            println!("{}", serde_json::to_string_pretty(&out).unwrap_or_default());
        } else {
            println!("{}", serde_json::to_string(&data).unwrap_or_default());
        }
        return;
    }

    mcp_stdio::run_mcp_stdio(data_dir.as_deref());
}
