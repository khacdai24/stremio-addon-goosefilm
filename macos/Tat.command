#!/bin/zsh
set -eu
label=local.goosefilm.mac
service="gui/$(id -u)/$label"
if [ ! -r "$HOME/Library/LaunchAgents/$label.plist" ]; then echo "Chưa cài dịch vụ Goose Film."; exit 0;fi
/bin/launchctl disable "$service"
if /bin/launchctl print "$service" >/dev/null 2>&1; then /bin/launchctl bootout "$service"; fi
echo "Đã tắt Goose Film kể cả khi đăng nhập lại. Mở Bat.command khi muốn dùng tiếp."
