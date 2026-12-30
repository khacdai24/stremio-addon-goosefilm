#!/bin/zsh
set -eu
umask 077
dir="$HOME/Library/Application Support/Goose-Film"
if [ ! -x "$dir/GooseFilmPreview" ]; then echo "Chưa cài phần xem trước."; exit 1; fi
if [ -f "$dir/.preview-off" ]; then mv "$dir/.preview-off" "$dir/.preview-on"; fi
echo "Đã bật xem trước. Mở lại nguồn Goose Film đã lọc."
