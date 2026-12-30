#!/bin/zsh
set -eu
umask 077
dir="$HOME/Library/Application Support/Goose-Film"
if [ ! -x "$dir/GooseFilmPreview" ]; then echo "Chưa cài phần xem trước."; exit 1; fi
touch "$dir/.preview-off"
echo "Đã tắt ảnh xem trước. Bộ lọc và trình phát vẫn hoạt động."
