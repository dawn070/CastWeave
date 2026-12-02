// 发布版不显示控制台窗口；开发时保留，方便看日志。
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    castweave_lib::run()
}
