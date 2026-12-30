#!/usr/bin/env bash
# install-browser.sh <browser> [limit]: install a Playwright browser and its system packages.
# Stops after the limit (default: 5 minutes) and tries once more, because a package mirror can be very slow.

browser=$1
limit=${2:-5m}

# macOS has no timeout command: no limit there
command -v timeout > /dev/null || timeout() { shift 3; "$@"; }

install() {
  timeout -k 10 "$limit" npx playwright install --with-deps "$browser" &
  local group=$! code=0
  wait "$group" || code=$?
  # apt-get runs as root, so timeout can't stop it, and it would keep the package lock. Its process group is timeout's.
  if [ "$code" -ge 124 ]; then
    sudo -n kill -- "-$group" 2> /dev/null && sleep 2
  fi
  return "$code"
}

install && exit
echo "Installing $browser failed or took longer than $limit. Trying once more."
install
