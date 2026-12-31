use std::fs;

use super::util::{veil_data_dir, veil_legacy_data_dir};

pub struct LogoEntry {
    pub id: &'static str,
    pub aliases: &'static [&'static str],
    pub lines: &'static [&'static str],
}

/// Extensible built-in ASCII logo database (original art, exact Debian art preserved).
pub static LOGO_DB: &[LogoEntry] = &[
    LogoEntry {
        id: "veil",
        aliases: &["default"],
        lines: &[
            r"  ██╗   ██╗███████╗██╗██╗      ",
            r"  ██║   ██║██╔════╝██║██║      ",
            r"  ██║   ██║█████╗  ██║██║      ",
            r"  ╚██╗ ██╔╝██╔══╝  ██║██║      ",
            r"   ╚████╔╝ ███████╗██║███████╗ ",
            r"    ╚═══╝  ╚══════╝╚═╝╚══════╝ ",
        ],
    },
    LogoEntry {
        id: "small",
        aliases: &["mini"],
        lines: &[
            r"  __   __   ",
            r"  \ \ / /   ",
            r"   \ V /    ",
            r"    \_/     ",
        ],
    },
    LogoEntry {
        id: "debian",
        aliases: &["deb"],
        lines: &[
            r#"       _,met$$$$$gg.          "#,
            r#"    ,g$$$$$$$$$$$$$$$P.       "#,
            r#"  ,g$$P"     """Y$$.".        "#,
            r#" ,$$P'              `$$$.     "#,
            r#"',$$P       ,ggs.     `$$b:   "#,
            r#"`d$$'     ,$P"'   .    $$$    "#,
            r#" $$P      d$'     ,    $$P    "#,
            r#" $$:      $$.   -    ,d$$'    "#,
            r#" $$;      Y$b._   _,d$P'      "#,
            r#" Y$$.    `.`"Y$$$$P"'         "#,
            r#" `$$b      "-.__              "#,
            r#"  `Y$$                        "#,
        ],
    },
    LogoEntry {
        id: "arch",
        aliases: &["archlinux"],
        lines: &[
            r"        /\        ",
            r"       /  \       ",
            r"      /\   \      ",
            r"     /      \     ",
            r"    /   ,,   \    ",
            r"   /   |  |  -\   ",
            r"  /_-''    ''-_\  ",
        ],
    },
    LogoEntry {
        id: "cachyos",
        aliases: &["cachy"],
        lines: &[
            r"     .-------.    ",
            r"    /  _____  \   ",
            r"   /  /     \  \  ",
            r"  |  |   __  |  | ",
            r"   \  \_____/  /  ",
            r"    \_________/   ",
        ],
    },
    LogoEntry {
        id: "ubuntu",
        aliases: &["xubuntu", "kubuntu", "lubuntu"],
        lines: &[
            r"      .-/+o+-.     ",
            r"   .o+.  ..  .+o.  ",
            r"  (o)  .----.  (o) ",
            r"  o   /      \   o ",
            r"  (o) '------' (o) ",
            r"   'o+'  ''  '+o'  ",
            r"      '-/+o+-'     ",
        ],
    },
    LogoEntry {
        id: "mint",
        aliases: &["linuxmint"],
        lines: &[
            r"  .--------------. ",
            r"  |  _   _   _   | ",
            r"  | | \_/ | | |  | ",
            r"  | |     | | |  | ",
            r"  | |  |  | |_|  | ",
            r"  '--------------' ",
        ],
    },
    LogoEntry {
        id: "pop",
        aliases: &["popos", "pop_os"],
        lines: &[
            r"   ____            ",
            r"  |  _ \ ___  _ __ ",
            r"  | |_) / _ \| '_ \",
            r"  |  __/ (_) | |_) |",
            r"  |_|   \___/| .__/ ",
            r"             |_|    ",
        ],
    },
    LogoEntry {
        id: "kali",
        aliases: &["kalilinux"],
        lines: &[
            r"   ,----,    ",
            r"  / ,-.  \   ",
            r" | (  )__/   ",
            r"  \ \__/\    ",
            r"   `--'  \_  ",
            r"        (__) ",
        ],
    },
    LogoEntry {
        id: "fedora",
        aliases: &["rhel", "centos"],
        lines: &[
            r"     .------.  ",
            r"   .'   ____ '. ",
            r"  /    /  __)  \",
            r" |   __| |_     |",
            r" |  (__   _)   / ",
            r"  '.   |_|   .'  ",
            r"    '------'     ",
        ],
    },
    LogoEntry {
        id: "nixos",
        aliases: &["nix"],
        lines: &[
            r"     \\  //      ",
            r"   ==\\//==      ",
            r"  ==//  \\==     ",
            r"   //\\  /\\     ",
            r"  ==  \\/  ==    ",
            r"     //  \\      ",
        ],
    },
    LogoEntry {
        id: "alpine",
        aliases: &["alpinelinux"],
        lines: &[
            r"       /\        ",
            r"      /  \       ",
            r"     / /\ \  /\  ",
            r"    / /  \ \/  \ ",
            r"   / /    \  /\ \",
            r"  /_/      \/  \_\",
        ],
    },
    LogoEntry {
        id: "manjaro",
        aliases: &["manjarolinux"],
        lines: &[
            r"  ||||||||| |||| ",
            r"  ||||||||| |||| ",
            r"  ||||      |||| ",
            r"  |||| |||| |||| ",
            r"  |||| |||| |||| ",
            r"  |||| |||| |||| ",
        ],
    },
    LogoEntry {
        id: "opensuse",
        aliases: &["suse", "tumbleweed"],
        lines: &[
            r"    .-------.    ",
            r"   /  o   o  \   ",
            r"  |   \___/   |  ",
            r"  |  .-----.  |  ",
            r"   \_________/   ",
        ],
    },
    LogoEntry {
        id: "gentoo",
        aliases: &["gentoolinux"],
        lines: &[
            r"    .-----.      ",
            r"   /  ___  \     ",
            r"  (  ( o )  )    ",
            r"   \  `-'  /     ",
            r"    `-----'      ",
        ],
    },
    LogoEntry {
        id: "void",
        aliases: &["voidlinux"],
        lines: &[
            r"     .-----.     ",
            r"   .'  ___  '.   ",
            r"  /   /   \   \  ",
            r"  \   \___/   /  ",
            r"   '.       .'   ",
            r"     '-----'     ",
        ],
    },
    LogoEntry {
        id: "windows",
        aliases: &["win", "win11", "win10"],
        lines: &[
            "  ████████  ████████  ",
            "  ████████  ████████  ",
            "  ████████  ████████  ",
            "                      ",
            "  ████████  ████████  ",
            "  ████████  ████████  ",
            "  ████████  ████████  ",
        ],
    },
    LogoEntry {
        id: "macos",
        aliases: &["darwin", "osx", "apple"],
        lines: &[
            r"        .:'      ",
            r"    __ :'__      ",
            r" .'`__`-'__``.   ",
            r":__________.-'   ",
            r":_________:      ",
            r" :_________`-;   ",
            r"  `.__.-.__.'    ",
        ],
    },
];

pub fn lookup_builtin(name: &str) -> Option<&'static [&'static str]> {
    let key = name.trim().to_ascii_lowercase();
    if key == "none" {
        return Some(&[]);
    }
    for entry in LOGO_DB {
        if entry.id == key || entry.aliases.iter().any(|&a| a == key) {
            return Some(entry.lines);
        }
    }
    None
}

/// Loads a user-provided custom ASCII logo file from `~/.config/veil/logos/<name>.txt`
/// (or `%LOCALAPPDATA%\veil\logos\<name>.txt` on Windows).
pub fn load_named_custom_txt(name: &str) -> Option<Vec<String>> {
    let safe = name
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect::<String>();
    if safe.is_empty() {
        return None;
    }
    let filename = format!("{safe}.txt");
    let candidates = [veil_data_dir(), veil_legacy_data_dir()];
    for base in candidates.into_iter().flatten() {
        let path = base.join("logos").join(&filename);
        if let Ok(raw) = fs::read_to_string(&path) {
            if raw.len() <= 128 * 1024 {
                let lines: Vec<String> = raw.lines().map(String::from).collect();
                if !lines.is_empty() {
                    return Some(lines);
                }
            }
        }
    }
    None
}

/// Resolves logo lines for a requested name: checks user `logos/<name>.txt`,
/// then built-in `LOGO_DB` (including aliases), and falls back to `"veil"`.
pub fn resolve_logo(name: &str) -> Vec<String> {
    let key = name.trim().to_ascii_lowercase();
    if key == "none" {
        return Vec::new();
    }
    if let Some(custom) = load_named_custom_txt(&key) {
        return custom;
    }
    if let Some(builtin) = lookup_builtin(&key) {
        return builtin.iter().map(|s| (*s).to_string()).collect();
    }
    lookup_builtin("veil")
        .unwrap_or(&[])
        .iter()
        .map(|s| (*s).to_string())
        .collect()
}

pub fn list_builtin_names() -> Vec<&'static str> {
    LOGO_DB.iter().map(|e| e.id).collect()
}
