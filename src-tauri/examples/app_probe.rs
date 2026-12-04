//! Opens a desktop program as a page (D46), the way `narrater app open`
//! does, prints the page's URL and keeps it open for N seconds.
//!
//!   cargo run --example app_probe -- "xclock -digital" 30
fn main() {
    let mut a = std::env::args().skip(1);
    let command = a.next().unwrap_or_else(|| "xclock".into());
    let secs: u64 = a.next().and_then(|s| s.parse().ok()).unwrap_or(30);
    match narrater_lib::apps::open(&command, None) {
        Ok(app) => {
            println!("{} via {}: {}", app.program, app.via, app.url);
            std::thread::sleep(std::time::Duration::from_secs(secs));
            narrater_lib::apps::close(&app.url);
        }
        Err(e) => {
            eprintln!("Error: {}", e);
            std::process::exit(1);
        }
    }
}
