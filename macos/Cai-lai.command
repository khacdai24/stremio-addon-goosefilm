#!/bin/zsh
set -eu
umask 077
cd "$(dirname "$0")/.."
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
dest="$HOME/Library/Application Support/Goose-Film"
label="local.goosefilm.mac"
agent="$HOME/Library/LaunchAgents/$label.plist"
userdir="gui/$(id -u)"
if [ -e "$dest" ] || [ -e "$agent" ]; then
  echo "Đã có bản cài trên máy. Chạy Bat.command để bật lại."
  exit 1
fi
if /usr/sbin/lsof -nP -iTCP:17000 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Cổng 17000 đang được sử dụng. Hãy dừng bản Mac cũ trước khi cài lại."
  exit 1
fi
if ! command -v npm >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0])>=22?0:1)'; then
  echo "Hãy cài Node.js 22 trở lên kèm npm."
  exit 1
fi
secret="../Goose-Film-manifest.txt"
if [ ! -r "$secret" ]; then
  echo "Đặt tệp Goose-Film-manifest.txt bên cạnh thư mục Goose-Film rồi thử lại."
  exit 1
fi
npm ci --omit=dev --ignore-scripts --no-audit --no-fund
node -e 'require("./bridge").readManifest(process.argv[1])' "$secret" 2>/dev/null || { echo "Tệp cấu hình VPS không hợp lệ."; exit 1; }
npm test
mkdir -p "$HOME/Library/LaunchAgents"
mkdir -m 700 "$dest"
cp *.js package*.json Preview.swift "$dest/"
cp -R public "$dest/"
if command -v swiftc >/dev/null && /usr/bin/xcode-select -p >/dev/null 2>&1; then
  if ! /usr/bin/swiftc -O Preview.swift -o "$dest/GooseFilmPreview"; then
    echo "Không biên dịch được phần xem trước. Phần xem phim vẫn dùng được."
  fi
else
  echo "Cần bộ công cụ Swift của Apple để có thêm ảnh xem trước."
fi
/usr/bin/ditto node_modules "$dest/node_modules"
install -m 600 "$secret" "$dest/manifest.txt"
node make-agent.js "$dest" "$agent"
/usr/bin/plutil -lint "$agent"
/bin/launchctl enable "$userdir/$label"
/bin/launchctl bootstrap "$userdir" "$agent"
echo "Đã đăng ký Goose Film chạy nền. Có thể đóng Terminal."
