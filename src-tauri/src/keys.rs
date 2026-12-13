//! Windows-side switches for the touchpad and the Windows key. The EC bits
//! Gigabyte's WMI has for them (PSON, WINK, FNKS) change nothing on the A16,
//! so the touchpad goes through Windows' own toggle chord, Ctrl+Win+F24, and
//! the Windows key lock through a low-level keyboard hook.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use windows::core::w;
use windows::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_DWORD};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_CONTROL,
    VK_F24, VK_LWIN, VK_RWIN,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, DispatchMessageW, GetMessageW, PeekMessageW, SetWindowsHookExW, UnhookWindowsHookEx, KBDLLHOOKSTRUCT,
    LLKHF_EXTENDED, LLKHF_INJECTED, LLKHF_UP, MSG, PM_REMOVE, WH_KEYBOARD_LL,
};

static LOCKED: AtomicBool = AtomicBool::new(false);
static HOOK: OnceLock<()> = OnceLock::new();

/// Whether the hook swallows this key: the Windows keys, typed by hand,
/// while the lock is on. Injected keys pass so our own touchpad chord works.
pub fn swallows(locked: bool, vk: u32, injected: bool) -> bool {
    locked && !injected && (vk == u32::from(VK_LWIN.0) || vk == u32::from(VK_RWIN.0))
}

unsafe extern "system" fn hook(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 {
        let k = &*(lparam.0 as *const KBDLLHOOKSTRUCT);
        if swallows(LOCKED.load(Ordering::Relaxed), k.vkCode, k.flags.contains(LLKHF_INJECTED)) {
            return LRESULT(1);
        }
    }
    CallNextHookEx(None, code, wparam, lparam)
}

/// The hook lives on its own thread with a message loop, from the first lock
/// until the app exits; while unlocked it passes every key straight on.
fn ensure_hook() {
    HOOK.get_or_init(|| {
        let _ = std::thread::Builder::new().name("win-key-lock".into()).spawn(|| unsafe {
            let module = GetModuleHandleW(None).ok();
            if let Err(e) = SetWindowsHookExW(WH_KEYBOARD_LL, Some(hook), module.map(Into::into), 0) {
                eprintln!("keyboard hook unavailable: {e}");
                return;
            }
            let mut msg = MSG::default();
            while GetMessageW(&mut msg, None, 0, 0).as_bool() {}
        });
    });
}

pub fn set_win_lock(on: bool) {
    if on {
        ensure_hook();
    }
    LOCKED.store(on, Ordering::Relaxed);
}

pub fn win_locked() -> bool {
    LOCKED.load(Ordering::Relaxed)
}

/// Windows' own touchpad switch, as Settings shows it; None without a
/// precision touchpad.
pub fn touchpad_enabled() -> Option<bool> {
    let mut value = 0u32;
    let mut size = std::mem::size_of::<u32>() as u32;
    let r = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            w!(r"Software\Microsoft\Windows\CurrentVersion\PrecisionTouchPad\Status"),
            w!("Enabled"),
            RRF_RT_REG_DWORD,
            None,
            Some(&mut value as *mut u32 as *mut _),
            Some(&mut size),
        )
    };
    r.is_ok().then_some(value != 0)
}

fn key(vk: VIRTUAL_KEY, up: bool) -> INPUT {
    INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT { wVk: vk, dwFlags: if up { KEYEVENTF_KEYUP } else { KEYBD_EVENT_FLAGS(0) }, ..Default::default() },
        },
    }
}

/// Presses Ctrl+Win+F24, which Windows answers by switching the touchpad,
/// and waits for the saved state to follow.
pub fn set_touchpad(on: bool) -> Result<(), String> {
    let now = touchpad_enabled().ok_or("no precision touchpad")?;
    if now == on {
        return Ok(());
    }
    let chord = [
        key(VK_CONTROL, false),
        key(VK_LWIN, false),
        key(VK_F24, false),
        key(VK_F24, true),
        key(VK_LWIN, true),
        key(VK_CONTROL, true),
    ];
    let sent = unsafe { SendInput(&chord, std::mem::size_of::<INPUT>() as i32) };
    if sent as usize != chord.len() {
        return Err("the touchpad key could not be sent".into());
    }
    let start = Instant::now();
    while start.elapsed() < Duration::from_millis(1500) {
        if touchpad_enabled() == Some(on) {
            return Ok(());
        }
        std::thread::sleep(Duration::from_millis(50));
    }
    Err("Windows did not switch the touchpad".into())
}

unsafe extern "system" fn log_hook(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 {
        let k = &*(lparam.0 as *const KBDLLHOOKSTRUCT);
        println!(
            "{:<4} vk=0x{:02X} scan=0x{:02X}{}{}",
            if k.flags.contains(LLKHF_UP) { "up" } else { "down" },
            k.vkCode,
            k.scanCode,
            if k.flags.contains(LLKHF_EXTENDED) { " extended" } else { "" },
            if k.flags.contains(LLKHF_INJECTED) { " injected" } else { "" },
        );
        use std::io::Write;
        let _ = std::io::stdout().flush();
    }
    CallNextHookEx(None, code, wparam, lparam)
}

/// `--keys`: prints every key Windows sees for a while, to find out what a
/// laptop's special keys (the fan key on F7, say) send. Keys still work.
pub fn log_keys(duration: Duration) -> Result<(), String> {
    unsafe {
        let module = GetModuleHandleW(None).ok();
        let hook = SetWindowsHookExW(WH_KEYBOARD_LL, Some(log_hook), module.map(Into::into), 0).map_err(|e| e.to_string())?;
        println!("Listening for {} s. Press the keys to test.", duration.as_secs());
        let start = Instant::now();
        let mut msg = MSG::default();
        while start.elapsed() < duration {
            while PeekMessageW(&mut msg, None, 0, 0, PM_REMOVE).as_bool() {
                DispatchMessageW(&msg);
            }
            std::thread::sleep(Duration::from_millis(10));
        }
        let _ = UnhookWindowsHookEx(hook);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_typed_windows_keys_are_swallowed_while_locked() {
        let lwin = u32::from(VK_LWIN.0);
        assert!(swallows(true, lwin, false));
        assert!(swallows(true, u32::from(VK_RWIN.0), false));
        assert!(!swallows(false, lwin, false));
        assert!(!swallows(true, lwin, true), "our own touchpad chord must pass");
        assert!(!swallows(true, u32::from(VK_CONTROL.0), false));
    }
}
