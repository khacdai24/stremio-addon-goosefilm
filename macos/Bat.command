#!/bin/zsh
set -eu
label=local.goosefilm.mac
userdir="gui/$(id -u)"
agent="$HOME/Library/LaunchAgents/$label.plist"
if [ ! -r "$agent" ]; then echo "Chưa cài dịch vụ. Chạy Cai-lai.command trước."; exit 1; fi
if ! /bin/launchctl print "$userdir/$label" >/dev/null 2>&1; then
  if /usr/sbin/lsof -nP -iTCP:17000 -sTCP:LISTEN >/dev/null 2>&1; then echo "Cổng 17000 đã có ứng dụng khác sử dụng."; exit 1; fi
  /bin/launchctl enable "$userdir/$label"
  /bin/launchctl bootstrap "$userdir" "$agent"
else
  /bin/launchctl enable "$userdir/$label"
fi
for n in {1..30}; do
  if /usr/bin/curl --max-time 2 -fsS --noproxy '*' http://127.0.0.1:17000/health 2>/dev/null | /usr/bin/grep -q '"mode":"hybrid"'; then
    echo "Goose Film đã bật và sẽ tự chạy khi đăng nhập. Bạn có thể đóng Terminal."
    exit 0
  fi
  sleep .5
done
echo "Dịch vụ chưa phản hồi. Hãy kiểm tra Node.js và cổng 17000."
exit 1
