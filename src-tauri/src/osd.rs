//! The on-screen display: a small card at the top of the screen that answers
//! a shortcut, the way OEM control centres show "Max Fan on". It never takes
//! focus or clicks, so a game keeps both. The window is built on first use,
//! hidden after a moment and closed once idle, so it holds no WebView2
//! process while nothing is shown.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

const LABEL: &str = "osd";
/// Logical size; the card is drawn inside with room for its shadow.
const WIDTH: f64 = 400.0;
const HEIGHT: f64 = 104.0;
const TOP: f64 = 28.0;
const SHOW_FOR: Duration = Duration::from_millis(1900);
/// Long enough for the exit animation in Osd.tsx.
const FADE: Duration = Duration::from_millis(220);
/// A hidden OSD is closed after this long; a burst of presses reuses it.
const KEEP: Duration = Duration::from_secs(20);

#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum OsdKind {
    Fan,
    Power,
    Keyboard,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Osd {
    pub kind: OsdKind,
    pub title: String,
    pub value: String,
    /// 0-100 for a level bar, such as keyboard brightness.
    pub level: Option<u8>,
    /// Lights the card in the accent: Max Fan on, Performance and the like.
    pub active: bool,
    pub seq: u64,
}

#[derive(Default)]
pub struct OsdState {
    last: Mutex<Option<Osd>>,
    seq: AtomicU64,
}

/// What the OSD window shows on its first paint; later ones arrive as events.
pub fn current(app: &AppHandle) -> Option<Osd> {
    app.state::<OsdState>().last.lock().unwrap().clone()
}

/// Top centre of the screen under the cursor, in physical pixels.
pub fn position(monitor: (i32, i32, u32), scale: f64, width: f64) -> (i32, i32) {
    let (x, y, w) = monitor;
    let card = (width * scale) as i32;
    (x + (w as i32 - card) / 2, y + (TOP * scale) as i32)
}

fn build(app: &AppHandle) -> Option<tauri::WebviewWindow> {
    let w = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("index.html".into()))
        .title("GiENEMY")
        .inner_size(WIDTH, HEIGHT)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .focused(false)
        .focusable(false)
        .visible(false)
        .build();
    match w {
        Ok(w) => {
            let _ = w.set_ignore_cursor_events(true);
            Some(w)
        }
        Err(e) => {
            eprintln!("could not open the OSD: {e}");
            None
        }
    }
}

fn place(app: &AppHandle, w: &tauri::WebviewWindow) {
    let monitor = app
        .cursor_position()
        .ok()
        .and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());
    let Some(m) = monitor else { return };
    let (x, y) = position((m.position().x, m.position().y, m.size().width), m.scale_factor(), WIDTH);
    let _ = w.set_position(tauri::PhysicalPosition::new(x, y));
}

/// Shows the card; a newer call replaces it and restarts the timer.
pub fn show(app: &AppHandle, kind: OsdKind, title: &str, value: &str, level: Option<u8>, active: bool) {
    let st = app.state::<OsdState>();
    let seq = st.seq.fetch_add(1, Ordering::SeqCst) + 1;
    let osd = Osd { kind, title: title.into(), value: value.into(), level, active, seq };
    *st.last.lock().unwrap() = Some(osd.clone());

    let app2 = app.clone();
    // Window calls must run on the main thread; shortcuts come from a worker.
    let _ = app.run_on_main_thread(move || {
        let Some(w) = app2.get_webview_window(LABEL).or_else(|| build(&app2)) else { return };
        place(&app2, &w);
        let _ = w.show();
        let _ = app2.emit_to(LABEL, "osd", &osd);
    });

    let app = app.clone();
    std::thread::spawn(move || {
        let latest = |app: &AppHandle| app.state::<OsdState>().seq.load(Ordering::SeqCst) == seq;
        std::thread::sleep(SHOW_FOR);
        if !latest(&app) {
            return;
        }
        let _ = app.emit_to(LABEL, "osd-hide", seq);
        std::thread::sleep(FADE);
        if !latest(&app) {
            return;
        }
        if let Some(w) = app.get_webview_window(LABEL) {
            let _ = w.hide();
        }
        std::thread::sleep(KEEP);
        if latest(&app) {
            if let Some(w) = app.get_webview_window(LABEL) {
                let _ = w.close();
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sits_top_centre_of_its_monitor() {
        assert_eq!(position((0, 0, 1920), 1.0, 400.0), (760, 28));
        assert_eq!(position((1920, 0, 2560), 1.5, 400.0), (1920 + (2560 - 600) / 2, 42));
    }
}
