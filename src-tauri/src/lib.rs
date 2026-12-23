mod link;

use base64::Engine;
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

struct Allowed(Mutex<Vec<PathBuf>>);

#[derive(Serialize)]
struct Listed {
    files: Vec<String>,
}

fn normalize_root(root: &str) -> Result<PathBuf, String> {
    let path = PathBuf::from(root);
    if !path.exists() {
        return Err("That folder does not exist.".into());
    }
    path.canonicalize()
        .map_err(|err| format!("Could not open the folder: {err}"))
}

fn ensure_allowed(state: &Allowed, root: &str) -> Result<PathBuf, String> {
    let canonical = normalize_root(root)?;
    let allowed = state.0.lock().map_err(|_| "Could not read open folders.")?;
    if !allowed.iter().any(|item| item == &canonical) {
        return Err("Open the folder from Novel Surgeon before reading it.".into());
    }
    Ok(canonical)
}

fn relative_path(root: &Path, rel: &str) -> Result<PathBuf, String> {
    if rel.is_empty() || rel.contains('\\') || rel.split('/').any(|part| part == ".." || part.is_empty()) {
        return Err("That file path is not allowed.".into());
    }
    Ok(root.join(rel))
}

fn remember(state: &Allowed, root: PathBuf) {
    if let Ok(mut allowed) = state.0.lock() {
        if !allowed.iter().any(|item| item == &root) {
            allowed.push(root);
        }
    }
}

#[tauri::command]
fn pick_directory(app: tauri::AppHandle, state: tauri::State<Allowed>) -> Result<Option<String>, String> {
    let Some(picked) = app.dialog().file().set_title("Choose a project folder").blocking_pick_folder() else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(|_| "Could not use that folder.".to_string())?;
    let canonical = path
        .canonicalize()
        .map_err(|err| format!("Could not open the folder: {err}"))?;
    remember(&state, canonical.clone());
    Ok(Some(canonical.to_string_lossy().to_string()))
}

#[tauri::command]
fn pick_save_file(app: tauri::AppHandle, filename: String) -> Result<Option<String>, String> {
    let Some(picked) = app
        .dialog()
        .file()
        .set_title("Export")
        .set_file_name(&filename)
        .blocking_save_file()
    else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(|_| "Could not use that location.".to_string())?;
    Ok(Some(path.to_string_lossy().to_string()))
}

#[tauri::command]
fn read_text(state: tauri::State<Allowed>, root: String, rel: String) -> Result<Option<String>, String> {
    let path = relative_path(&ensure_allowed(&state, &root)?, &rel)?;
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(&path)
        .map(Some)
        .map_err(|err| format!("Could not read {}: {err}", path.display()))
}

#[tauri::command]
fn write_text(state: tauri::State<Allowed>, root: String, rel: String, contents: String) -> Result<(), String> {
    let path = relative_path(&ensure_allowed(&state, &root)?, &rel)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|err| format!("Could not create a folder: {err}"))?;
    }
    fs::write(&path, contents).map_err(|err| format!("Could not write {}: {err}", path.display()))
}

#[tauri::command]
fn read_bytes(state: tauri::State<Allowed>, root: String, rel: String) -> Result<Option<String>, String> {
    let path = relative_path(&ensure_allowed(&state, &root)?, &rel)?;
    if !path.exists() {
        return Ok(None);
    }
    let bytes = fs::read(&path).map_err(|err| format!("Could not read {}: {err}", path.display()))?;
    Ok(Some(base64::engine::general_purpose::STANDARD.encode(bytes)))
}

#[tauri::command]
fn write_bytes(state: tauri::State<Allowed>, root: String, rel: String, contents: String) -> Result<(), String> {
    let path = relative_path(&ensure_allowed(&state, &root)?, &rel)?;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(contents)
        .map_err(|_| "The image data was not valid.".to_string())?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|err| format!("Could not create a folder: {err}"))?;
    }
    fs::write(&path, bytes).map_err(|err| format!("Could not write {}: {err}", path.display()))
}

#[tauri::command]
fn write_bytes_absolute(path: String, contents: String) -> Result<(), String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(contents)
        .map_err(|_| "The export data was not valid.".to_string())?;
    if let Some(parent) = Path::new(&path).parent() {
        fs::create_dir_all(parent).map_err(|err| format!("Could not create a folder: {err}"))?;
    }
    fs::write(&path, bytes).map_err(|err| format!("Could not write the export: {err}"))
}

#[tauri::command]
fn remove_path(state: tauri::State<Allowed>, root: String, rel: String) -> Result<(), String> {
    let path = relative_path(&ensure_allowed(&state, &root)?, &rel)?;
    if path.is_dir() {
        fs::remove_dir_all(&path).map_err(|err| err.to_string())
    } else if path.exists() {
        fs::remove_file(&path).map_err(|err| err.to_string())
    } else {
        Ok(())
    }
}

#[tauri::command]
fn rename_path(state: tauri::State<Allowed>, root: String, from: String, to: String) -> Result<(), String> {
    let base = ensure_allowed(&state, &root)?;
    let source = relative_path(&base, &from)?;
    let dest = relative_path(&base, &to)?;
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|err| err.to_string())?;
    }
    if source.exists() {
        fs::rename(&source, &dest).map_err(|err| format!("Could not rename a chapter: {err}"))
    } else {
        Ok(())
    }
}

#[tauri::command]
fn list_dir(state: tauri::State<Allowed>, root: String, rel: String) -> Result<Listed, String> {
    let base = ensure_allowed(&state, &root)?;
    let path = if rel.is_empty() { base } else { relative_path(&base, &rel)? };
    if !path.exists() {
        return Ok(Listed { files: Vec::new() });
    }
    let mut files = Vec::new();
    for entry in fs::read_dir(&path).map_err(|err| err.to_string())? {
        let entry = entry.map_err(|err| err.to_string())?;
        if let Some(name) = entry.file_name().to_str() {
            files.push(name.to_string());
        }
    }
    files.sort();
    Ok(Listed { files })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Allowed(Mutex::new(Vec::new())))
        .manage(link::Link::default())
        .invoke_handler(tauri::generate_handler![
            pick_directory,
            pick_save_file,
            read_text,
            write_text,
            read_bytes,
            write_bytes,
            write_bytes_absolute,
            remove_path,
            rename_path,
            list_dir,
            link::phone_listen,
            link::phone_answer,
            link::phone_stop
        ])
        .run(tauri::generate_context!())
        .expect("error while running Novel Surgeon");
}
