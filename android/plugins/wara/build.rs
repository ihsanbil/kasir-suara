// Perintah ini dijalankan oleh kode Kotlin di android/. Nama satu kata supaya
// sama persis dengan nama fungsi Kotlin.
const COMMANDS: &[&str] = &[
    "available", "listen", "halt", "cancel", "print", "save", "notifstatus", "notifsettings", "watch", "speak", "hush",
    "access", "grant", "appsettings", "voiceget", "voiceset", "voices", "voicetest", "ttssettings", "announce", "lastspeech",
];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
