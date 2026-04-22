#!/bin/zsh

set -euo pipefail

BASE_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND_PORT=3000
FRONTEND_PORT=3002
FRONTEND_URL="http://127.0.0.1:${FRONTEND_PORT}"
START_MARKER="AI_NOVEL_WRITING_ASSISTANT_DEV"
PROJECT_NAME="AI-Novel-Writing-Assistant"

detect_project_dir() {
  if [[ -f "$BASE_DIR/package.json" && -d "$BASE_DIR/client" && -d "$BASE_DIR/server" ]]; then
    printf '%s\n' "$BASE_DIR"
    return 0
  fi

  local nested_dir="$BASE_DIR/$PROJECT_NAME"
  if [[ -f "$nested_dir/package.json" && -d "$nested_dir/client" && -d "$nested_dir/server" ]]; then
    printf '%s\n' "$nested_dir"
    return 0
  fi

  return 1
}

PROJECT_DIR="$(detect_project_dir || true)"

is_port_ready() {
  local port="$1"
  lsof -iTCP:"$port" -sTCP:LISTEN -n -P >/dev/null 2>&1
}

listener_summary() {
  local port="$1"
  lsof -nP -iTCP:"$port" -sTCP:LISTEN 2>/dev/null | tail -n +2 || true
}

listener_pids() {
  local port="$1"
  lsof -tiTCP:"$port" -sTCP:LISTEN -n -P 2>/dev/null | sort -u || true
}

pid_command() {
  local pid="$1"
  ps -p "$pid" -o command= 2>/dev/null || true
}

is_project_owned_listener() {
  local pid="$1"
  local command
  command="$(pid_command "$pid")"
  [[ -n "$command" && "$command" == *"$PROJECT_DIR"* ]]
}

collect_conflict_state() {
  local port
  typeset -gA PROJECT_CONFLICT_PIDS=()
  typeset -gA FOREIGN_CONFLICT_PORTS=()

  for port in "$@"; do
    local pid
    while IFS= read -r pid; do
      [[ -z "$pid" ]] && continue
      if is_project_owned_listener "$pid"; then
        PROJECT_CONFLICT_PIDS["$pid"]=1
      else
        FOREIGN_CONFLICT_PORTS["$port"]=1
      fi
    done < <(listener_pids "$port")
  done
}

wait_for_ports_clear() {
  local port
  for _ in {1..10}; do
    local all_clear=1
    for port in "$@"; do
      if is_port_ready "$port"; then
        all_clear=0
        break
      fi
    done
    if [[ "$all_clear" -eq 1 ]]; then
      return 0
    fi
    sleep 1
  done
  return 1
}

cleanup_project_owned_conflicts() {
  local pid
  local cleaned_any=0

  for pid in "${(@k)PROJECT_CONFLICT_PIDS}"; do
    cleaned_any=1
    echo "发现项目残留进程，正在结束 PID $pid：$(pid_command "$pid")"
    kill "$pid" 2>/dev/null || true
  done

  if [[ "$cleaned_any" -eq 0 ]]; then
    return 1
  fi

  if wait_for_ports_clear "$BACKEND_PORT" "$FRONTEND_PORT"; then
    return 0
  fi

  for pid in "${(@k)PROJECT_CONFLICT_PIDS}"; do
    if kill -0 "$pid" 2>/dev/null; then
      echo "残留进程未正常退出，正在强制结束 PID $pid"
      kill -9 "$pid" 2>/dev/null || true
    fi
  done

  wait_for_ports_clear "$BACKEND_PORT" "$FRONTEND_PORT"
}

escape_for_applescript() {
  printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'
}

trap '
  exit_code=$?
  if [[ $exit_code -ne 0 ]]; then
    echo ""
    echo "启动失败，请按回车关闭窗口。"
    read
  fi
' EXIT

if [[ ! -d "$PROJECT_DIR" ]]; then
  echo "未找到项目目录。请将脚本放在仓库根目录，或放在仓库上一级目录后再启动。"
  exit 1
fi

if ! command -v pnpm >/dev/null 2>&1; then
  echo "未检测到 pnpm，请先安装 pnpm 后再启动。"
  exit 1
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "未检测到 docker，请先安装并启动 Docker Desktop 后再启动。"
  exit 1
fi

echo "正在启动 Docker 版 Qdrant..."
cd "$PROJECT_DIR"
docker compose -f infra/docker-compose.qdrant.yml up -d

backend_conflict="$(listener_summary "$BACKEND_PORT")"
frontend_conflict="$(listener_summary "$FRONTEND_PORT")"

if [[ -n "$backend_conflict" ]] || [[ -n "$frontend_conflict" ]]; then
  if pgrep -af "$START_MARKER" >/dev/null 2>&1; then
    echo "项目已在运行，正在打开页面：$FRONTEND_URL"
    open "$FRONTEND_URL"
    exit 0
  fi

  collect_conflict_state "$BACKEND_PORT" "$FRONTEND_PORT"
  if [[ "${#PROJECT_CONFLICT_PIDS[@]}" -gt 0 && "${#FOREIGN_CONFLICT_PORTS[@]}" -eq 0 ]]; then
    echo "检测到本项目残留的开发进程占用了目标端口，正在自动清理..."
    if cleanup_project_owned_conflicts; then
      backend_conflict="$(listener_summary "$BACKEND_PORT")"
      frontend_conflict="$(listener_summary "$FRONTEND_PORT")"
    fi
  fi
fi

if [[ -n "$backend_conflict" ]] || [[ -n "$frontend_conflict" ]]; then
  collect_conflict_state "$BACKEND_PORT" "$FRONTEND_PORT"

  echo "检测到目标端口已被其他进程占用，请先释放端口后再启动。"
  if [[ -n "$backend_conflict" ]]; then
    echo ""
    echo "端口 $BACKEND_PORT 占用："
    echo "$backend_conflict"
  fi
  if [[ -n "$frontend_conflict" ]]; then
    echo ""
    echo "端口 $FRONTEND_PORT 占用："
    echo "$frontend_conflict"
  fi
  exit 1
fi

terminal_command=$(cat <<EOF
clear
echo "[$START_MARKER] 启动 AI-Novel-Writing-Assistant"
echo "项目目录：$PROJECT_DIR"
echo "前端地址：$FRONTEND_URL"
echo ""
cd "$PROJECT_DIR"
pnpm dev
exit_code=\$?
echo ""
echo "开发服务已退出，exit code: \$exit_code"
echo "按回车关闭窗口..."
read
exit \$exit_code
EOF
)

terminal_command_escaped="$(escape_for_applescript "$terminal_command")"

osascript <<EOF >/dev/null
tell application "Terminal"
  activate
  do script "$terminal_command_escaped"
end tell
EOF

echo "已打开独立开发终端，正在等待服务启动..."

for _ in {1..120}; do
  if is_port_ready "$BACKEND_PORT" && is_port_ready "$FRONTEND_PORT"; then
    echo "启动成功，正在打开：$FRONTEND_URL"
    open "$FRONTEND_URL"
    exit 0
  fi
  sleep 1
done

echo "等待超时，服务可能仍在启动。"
echo "请查看新打开的 Terminal 窗口输出。"
exit 1
