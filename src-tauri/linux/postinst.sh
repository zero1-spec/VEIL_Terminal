#!/bin/sh
set -e

if [ -f /usr/bin/veilfetch ]; then
  chmod 0755 /usr/bin/veilfetch || true
fi

for dir in /usr/lib/Veil/resources/shims /usr/lib/veil/resources/shims /usr/lib/Veil/shims /usr/lib/veil/shims; do
  if [ -d "$dir/bin" ]; then
    for f in fastfetch veilclock veiltop veilwave; do
      [ -f "$dir/bin/$f" ] && chmod 0755 "$dir/bin/$f" || true
    done
  fi
  if [ -d "$dir/aliases" ]; then
    for f in cava htop neofetch peaclock; do
      [ -f "$dir/aliases/$f" ] && chmod 0755 "$dir/aliases/$f" || true
    done
  fi
done
