/// Zero-dependency JSONC stripper.
/// Safely removes `//` line comments, `/* ... */` block comments, and trailing commas
/// before `}` or `]` without modifying string literals (including URLs like `https://`
/// and escaped quotes `\"`).
pub fn strip_jsonc(input: &str) -> String {
    let no_comments = strip_comments(input);
    strip_trailing_commas(&no_comments)
}

fn strip_comments(input: &str) -> String {
    let bytes = input.as_bytes();
    let len = bytes.len();
    let mut out = String::with_capacity(len);
    let mut i = 0usize;
    let mut in_string = false;
    let mut escaped = false;

    while i < len {
        let b = bytes[i];
        if in_string {
            if let Some(ch) = input[i..].chars().next() {
                out.push(ch);
                i += ch.len_utf8();
                if escaped {
                    escaped = false;
                } else if ch == '\\' {
                    escaped = true;
                } else if ch == '"' {
                    in_string = false;
                }
            } else {
                break;
            }
            continue;
        }

        if b == b'"' {
            in_string = true;
            escaped = false;
            out.push('"');
            i += 1;
            continue;
        }

        if b == b'/' && i + 1 < len {
            let next = bytes[i + 1];
            if next == b'/' {
                i += 2;
                while i < len && bytes[i] != b'\n' {
                    i += 1;
                }
                continue;
            }
            if next == b'*' {
                i += 2;
                while i + 1 < len && !(bytes[i] == b'*' && bytes[i + 1] == b'/') {
                    if bytes[i] == b'\n' {
                        out.push('\n');
                    }
                    i += 1;
                }
                if i + 1 < len {
                    i += 2;
                } else {
                    i = len;
                }
                continue;
            }
        }

        if let Some(ch) = input[i..].chars().next() {
            out.push(ch);
            i += ch.len_utf8();
        } else {
            break;
        }
    }

    out
}

fn strip_trailing_commas(input: &str) -> String {
    let bytes = input.as_bytes();
    let len = bytes.len();
    let mut out = String::with_capacity(len);
    let mut i = 0usize;
    let mut in_string = false;
    let mut escaped = false;

    while i < len {
        let Some(ch) = input[i..].chars().next() else {
            break;
        };
        let step = ch.len_utf8();

        if in_string {
            out.push(ch);
            i += step;
            if escaped {
                escaped = false;
            } else if ch == '\\' {
                escaped = true;
            } else if ch == '"' {
                in_string = false;
            }
            continue;
        }

        if ch == '"' {
            in_string = true;
            escaped = false;
            out.push(ch);
            i += step;
            continue;
        }

        if ch == ',' {
            let mut j = i + step;
            while j < len && matches!(bytes[j], b' ' | b'\t' | b'\r' | b'\n') {
                j += 1;
            }
            if j < len && matches!(bytes[j], b'}' | b']') {
                i += step;
                continue;
            }
        }

        out.push(ch);
        i += step;
    }

    out
}

#[cfg(test)]
mod tests {
    use super::strip_jsonc;

    #[test]
    fn preserves_urls_and_strips_comments_and_trailing_commas() {
        let src = r#"{
            // line comment
            "url": "https://example.com/a//b/*c*/",
            "escaped": "quote: \"//not comment\",",
            /* block
               comment */
            "arr": [1, 2, 3,],
        }"#;
        let clean = strip_jsonc(src);
        let parsed: serde_json::Value = serde_json::from_str(&clean).expect("valid json");
        assert_eq!(parsed["url"], "https://example.com/a//b/*c*/");
        assert_eq!(parsed["escaped"], "quote: \"//not comment\",");
        assert_eq!(parsed["arr"], serde_json::json!([1, 2, 3]));
    }
}
