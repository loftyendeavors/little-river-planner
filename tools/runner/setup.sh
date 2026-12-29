#!/bin/bash
# Turns a fresh Ubuntu 24.04 server into the planner's check runners. Run once, as root:
#   sudo bash setup.sh [number of runners]        (without a number: one for each two processor threads)
# Each runner is a container of its own, so the checks' local servers never meet on a port. It asks for a registration token and
# keeps none: the token is read from the keyboard and expires within the hour. How and when: tools/runner/README.md.
set -euo pipefail
URL=${LRF_REPO_URL:-https://github.com/loftyendeavors/little-river-planner}
COUNT=${1:-$(( $(nproc) / 2 ))}
[ "$COUNT" -ge 1 ] || COUNT=1
DIR=/opt/lrf-runner
mkdir -p "$DIR"

cat > "$DIR/Dockerfile" <<'DOCKERFILE'
FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl git jq gh python3 unzip zip zstd xz-utils \
    fonts-liberation fonts-dejavu fonts-noto-color-emoji locales tzdata && locale-gen en_US.UTF-8
# Chrome at /usr/bin/google-chrome, where the checks look for it
RUN curl -fsSL -o /tmp/chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb \
    && apt-get install -y /tmp/chrome.deb && rm /tmp/chrome.deb
# node 22, for the steps that run it without setting it up
RUN set -e; v=$(curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt | grep -o 'node-v22[0-9.]*-linux-x64.tar.xz' | head -1); \
    curl -fsSL "https://nodejs.org/dist/latest-v22.x/$v" | tar -xJ -C /usr/local --strip-components=1
# no sudo for the runner: a job cannot change system files, the clean-up hook among them (the runner's own folder it can)
RUN useradd -m -s /bin/bash runner \
    && mkdir -p /opt/hostedtoolcache && chown runner /opt/hostedtoolcache
# GitHub's runner, the newest release (it keeps itself up to date after that)
RUN set -e; v=$(curl -fsSL -o /dev/null -w '%{url_effective}' https://github.com/actions/runner/releases/latest); v=${v##*/v}; \
    mkdir -p /home/runner/agent && curl -fsSL "https://github.com/actions/runner/releases/download/v$v/actions-runner-linux-x64-$v.tar.gz" | tar -xz -C /home/runner/agent; \
    /home/runner/agent/bin/installdependencies.sh; chown -R runner /home/runner
COPY start.sh clean.sh /usr/local/bin/
USER runner
WORKDIR /home/runner/agent
ENV LANG=en_US.UTF-8 AGENT_TOOLSDIRECTORY=/opt/hostedtoolcache JOBS=2 ACTIONS_RUNNER_HOOK_JOB_COMPLETED=/usr/local/bin/clean.sh
ENTRYPOINT ["bash", "/usr/local/bin/start.sh"]
DOCKERFILE

cat > "$DIR/start.sh" <<'START'
#!/bin/bash
# registers once (the container keeps what registering wrote), then takes jobs
set -euo pipefail
if [ ! -f .runner ]; then
  ./config.sh --unattended --replace --url "$URL" --token "$TOKEN" --name "$NAME" --labels lrf --work _work
fi
unset TOKEN
exec ./run.sh
START

cat > "$DIR/clean.sh" <<'CLEAN'
#!/bin/bash
# after each job: nothing a check made is left for the next
rm -rf /home/runner/agent/_work/*/lrf-work /tmp/lrf-* 2>/dev/null || true
CLEAN
chmod +x "$DIR/clean.sh"

if ! command -v docker > /dev/null; then apt-get update && apt-get install -y docker.io; fi
docker build --pull -t lrf-runner "$DIR"
if [ "${LRF_BUILD_ONLY:-}" = 1 ]; then echo "Image built; no runner registered."; exit 0; fi

read -rsp "Registration token (repository Settings > Actions > Runners > New self-hosted runner): " TOKEN < /dev/tty
echo
# every runner of an earlier run goes first, so that asking for fewer leaves fewer
docker ps -aq --filter name=lrf-runner- | xargs -r docker rm -f > /dev/null
for i in $(seq 1 "$COUNT"); do
  TOKEN="$TOKEN" docker run -d --name "lrf-runner-$i" --restart unless-stopped --shm-size=2g \
    -e TOKEN -e URL="$URL" -e NAME="$(hostname)-$i" lrf-runner > /dev/null
done
sleep 20
docker ps --filter name=lrf-runner --format '{{.Names}}  {{.Status}}'
docker logs lrf-runner-1 2>&1 | tail -4
echo "$COUNT runners started. They should show as Idle under Settings > Actions > Runners."
