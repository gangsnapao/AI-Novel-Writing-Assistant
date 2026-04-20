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
