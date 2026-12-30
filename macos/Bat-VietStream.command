#!/bin/zsh
set -eu
umask 077
dir="$HOME/Library/Application Support/Goose-Film"
service="gui/$(id -u)/local.goosefilm.mac"
if [ ! -f "$dir/combined.js" ]; then echo "Chưa cài Goose Film."; exit 1; fi
if [ ! -f "$dir/.vietstream-off" ]; then echo "VietStream đã bật."; exit 0; fi
rm "$dir/.vietstream-off"
if /bin/launchctl print "$service" >/dev/null 2>&1; then
  /bin/launchctl kickstart -k "$service"
fi
echo "Đã bật nguồn VietStream. Nếu đang xem phim, hãy mở lại nguồn."
