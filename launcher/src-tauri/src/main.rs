// Не открываем консольное окно в release-сборке под Windows
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    osmic_launcher_lib::run()
}
