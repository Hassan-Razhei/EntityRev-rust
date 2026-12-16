pub mod commands;

use std::fs;
use std::path::{Component, Path, PathBuf};

use serde::Serialize;

/// The single directory tree the cockpit file browser may read.
///
/// The reference PHP controller browses the whole home directory, which would expose
/// shell history, SSH keys, and credentials. The application's own storage keeps the
/// same browsing workflow for media and manuscripts without exposing the machine.
pub fn sandbox_root() -> PathBuf {
    laravel::config().app.base_path.join("storage/app")
}

/// One entry of a browsed directory, with paths relative to the sandbox root.
#[derive(Debug, Serialize)]
pub struct DirectoryEntry {
    pub name: String,
    pub path: String,
    pub kind: &'static str,
    pub size: Option<u64>,
}

/// The sandboxed contents of one directory.
#[derive(Debug, Serialize)]
pub struct DirectoryListing {
    pub root: String,
    pub path: String,
    pub parent: Option<String>,
    pub items: Vec<DirectoryEntry>,
}

/// List a directory under [`sandbox_root`], rejecting anything that resolves outside it.
pub fn list_directory(requested: &str) -> laravel::Result<DirectoryListing> {
    let root = sandbox_root()
        .canonicalize()
        .map_err(|_| laravel::abort_with(404, "مجلد التخزين غير موجود."))?;
    let target = resolve(&root, requested)?;

    if !target.is_dir() {
        laravel::abort!(422, "المسار المطلوب ليس مجلداً.");
    }

    let mut items: Vec<DirectoryEntry> = fs::read_dir(&target)
        .map_err(|_| laravel::abort_with(403, "لا يمكن قراءة المجلد المطلوب."))?
        .filter_map(Result::ok)
        .filter_map(|entry| entry_for(&root, &entry))
        .collect();
    items.sort_by(|left, right| {
        (right.kind == "directory")
            .cmp(&(left.kind == "directory"))
            .then_with(|| left.name.to_lowercase().cmp(&right.name.to_lowercase()))
    });

    let path = relative(&root, &target);
    let parent = (!path.is_empty()).then(|| {
        path.rsplit_once('/')
            .map_or(String::new(), |(parent, _)| parent.to_owned())
    });

    Ok(DirectoryListing {
        root: root.to_string_lossy().into_owned(),
        path,
        parent,
        items,
    })
}

/// Canonicalize `requested` against `root` and refuse anything that escapes it.
fn resolve(root: &Path, requested: &str) -> laravel::Result<PathBuf> {
    let requested = requested.trim();
    let relative = Path::new(requested);

    if relative
        .components()
        .any(|component| matches!(component, Component::ParentDir))
    {
        laravel::abort!(422, "المسار المطلوب غير مسموح به.");
    }

    let candidate = if relative.is_absolute() {
        relative.to_path_buf()
    } else {
        root.join(relative)
    };
    let target = candidate
        .canonicalize()
        .map_err(|_| laravel::abort_with(404, "المسار المطلوب غير موجود."))?;

    if !target.starts_with(root) {
        laravel::abort!(422, "المسار المطلوب خارج نطاق التخزين المسموح.");
    }

    Ok(target)
}

/// Describe one directory entry, dropping symlinks that resolve outside the sandbox.
fn entry_for(root: &Path, entry: &fs::DirEntry) -> Option<DirectoryEntry> {
    let path = entry.path();
    let metadata = if entry.file_type().ok()?.is_symlink() {
        let resolved = path.canonicalize().ok()?;
        if !resolved.starts_with(root) {
            return None;
        }
        fs::metadata(&path).ok()?
    } else {
        entry.metadata().ok()?
    };

    let kind = if metadata.is_dir() {
        "directory"
    } else if metadata.is_file() {
        "file"
    } else {
        return None;
    };

    Some(DirectoryEntry {
        name: entry.file_name().to_string_lossy().into_owned(),
        path: relative(root, &path),
        kind,
        size: metadata.is_file().then_some(metadata.len()),
    })
}

/// A path relative to `root`, written with forward slashes.
fn relative(root: &Path, path: &Path) -> String {
    path.strip_prefix(root)
        .unwrap_or(path)
        .components()
        .map(|component| component.as_os_str().to_string_lossy())
        .collect::<Vec<_>>()
        .join("/")
}
