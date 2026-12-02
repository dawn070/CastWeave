use std::sync::Mutex;

use base64::{engine::general_purpose::STANDARD, Engine as _};
use tauri::{Emitter, Manager};

/// 与前端 `data-actions.tsx` 的 MAX_IMPORT_BYTES 保持一致。
const MAX_PROJECT_BYTES: u64 = 20 * 1024 * 1024;

/// 启动时通过文件关联传入的项目路径。
///
/// WebView 加载完成前事件无法送达前端，所以先存进状态，由前端挂载后主动取走；
/// 运行期间再次双击文件走 single-instance 回调，直接 emit 事件。
struct PendingFile(Mutex<Option<String>>);

fn project_file_arg(args: &[String]) -> Option<String> {
    args.iter()
        .skip(1)
        .find(|arg| {
            let lower = arg.to_ascii_lowercase();
            (lower.ends_with(".castweave") || lower.ends_with(".json"))
                && std::path::Path::new(arg).is_file()
        })
        .cloned()
}

fn focus_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// 读取待打开的关联文件路径（取走后清空，避免刷新页面时重复导入）。
#[tauri::command]
fn take_pending_file(state: tauri::State<'_, PendingFile>) -> Option<String> {
    state.0.lock().ok().and_then(|mut guard| guard.take())
}

/// 读取项目文件。路径只来自系统对话框或文件关联，大小上限与 Web 端一致。
#[tauri::command]
fn read_project_text(path: String) -> Result<String, String> {
    let metadata = std::fs::metadata(&path).map_err(|error| format!("无法读取文件：{error}"))?;
    if metadata.len() > MAX_PROJECT_BYTES {
        return Err("文件超过 20 MB，请检查是否选错文件".into());
    }
    std::fs::read_to_string(&path).map_err(|error| format!("无法读取文件：{error}"))
}

/// 写入导出文件。前端把 Blob 转成 base64 传过来，避免 IPC 序列化字节数组的开销。
#[tauri::command]
fn write_file_base64(path: String, data_base64: String) -> Result<(), String> {
    let bytes = STANDARD
        .decode(data_base64)
        .map_err(|error| format!("文件内容编码无效：{error}"))?;
    std::fs::write(&path, bytes).map_err(|error| format!("无法写入文件：{error}"))
}

pub fn run() {
    let pending = project_file_arg(&std::env::args().collect::<Vec<_>>());

    tauri::Builder::default()
        // 单实例必须最先注册：第二次双击文件时由它把路径转交给已运行的窗口。
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if let Some(path) = project_file_arg(&argv) {
                if let Some(state) = app.try_state::<PendingFile>() {
                    if let Ok(mut guard) = state.0.lock() {
                        *guard = Some(path.clone());
                    }
                }
                let _ = app.emit("open-project-file", path);
            }
            focus_main_window(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .manage(PendingFile(Mutex::new(pending)))
        .invoke_handler(tauri::generate_handler![
            take_pending_file,
            read_project_text,
            write_file_base64
        ])
        .run(tauri::generate_context!())
        .expect("CastWeave 启动失败");
}
