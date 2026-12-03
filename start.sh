#!/bin/sh
# Запуск игры на macOS и Linux
cd "$(dirname "$0")"
if command -v python3 >/dev/null; then exec python3 tools/serve.py; else exec node tools/serve.mjs; fi
