#!/bin/sh
set -eu
umask 077
if [ "$(id -u)" -ne 0 ] || [ "$#" -ne 1 ]; then
    echo 'sudo sh deploy/setup-env.sh goose.example.org' >&2
    exit 1
fi
case "$1" in
    ''|*[!a-z0-9.-]*|.*|*..*|*.|goose.example.org) echo 'Cần tên miền HTTPS của bạn.' >&2; exit 1 ;;
esac
if [ -e /etc/goosefilm.env ]; then echo 'Giữ nguyên cấu hình hiện tại.'; exit 0; fi
token=$(openssl rand -hex 24)
set -C
printf 'PUBLIC_BASE_URL=https://%s/%s\nVIETSTREAM=1\n' "$1" "$token" >/etc/goosefilm.env
