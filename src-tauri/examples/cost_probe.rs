//! O que cada turno de um transcript do Claude custou, como o app lê (costs.rs) (D40).
//! Compara com a soma ingênua por linha, que conta o mesmo `message.id` várias vezes.
//! Uso: cargo run --example cost_probe -- ARQUIVO.jsonl
use narrater_lib::transcript::last_turn_usage_in;

fn is_prompt(l: &str) -> bool {
    let Ok(v) = serde_json::from_str::<serde_json::Value>(l) else { return false };
    if v.get("type").and_then(|t| t.as_str()) != Some("user") || v.get("isMeta").and_then(|m| m.as_bool()) == Some(true) {
        return false;
    }
    match v.pointer("/message/content") {
        Some(serde_json::Value::String(_)) => true,
        Some(serde_json::Value::Array(b)) => !b.iter().any(|x| x.get("type").and_then(|t| t.as_str()) == Some("tool_result")),
        _ => false,
    }
}

fn naive(lines: &[&str]) -> u64 {
    lines
        .iter()
        .filter_map(|l| serde_json::from_str::<serde_json::Value>(l).ok())
        .filter(|v| v.get("type").and_then(|t| t.as_str()) == Some("assistant"))
        .filter_map(|v| v.pointer("/message/usage").cloned())
        .map(|u| ["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens"]
            .iter().map(|k| u.get(*k).and_then(|x| x.as_u64()).unwrap_or(0)).sum::<u64>())
        .sum()
}

fn main() {
    let file = std::env::args().nth(1).expect("uso: cost_probe ARQUIVO.jsonl");
    let text = std::fs::read_to_string(file).expect("ler transcript");
    let lines: Vec<&str> = text.lines().collect();
    let starts: Vec<usize> = (0..lines.len()).filter(|&i| is_prompt(lines[i])).collect();
    let (mut turns, mut total, mut total_naive) = (0, 0u64, 0u64);
    for (n, &s) in starts.iter().enumerate() {
        let end = starts.get(n + 1).copied().unwrap_or(lines.len());
        let Some(u) = last_turn_usage_in(&lines[..end].join("\n")) else { continue };
        let nv = naive(&lines[s..end]);
        turns += 1;
        total += u.tokens.total();
        total_naive += nv;
        let p: String = u.prompt.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(50).collect();
        println!("{:>4} chamadas {:>11} tokens (ingênuo {:>11})  saída {:>7}  {}", u.calls, u.tokens.total(), nv, u.tokens.output, p);
    }
    println!("{} turnos, {} tokens; a soma por linha daria {} ({:.2}x)", turns, total, total_naive, total_naive as f64 / total.max(1) as f64);
}
