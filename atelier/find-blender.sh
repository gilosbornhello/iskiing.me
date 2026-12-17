#!/usr/bin/env bash
# Source this file to set BLENDER_BIN. Never installs an application.
find_iskiing_blender() {
    if [[ -n "${BLENDER_BIN:-}" ]]; then
        if [[ -x "$BLENDER_BIN" ]]; then return 0; fi
        echo "请检查 BLENDER_BIN 指向的 Blender 可执行文件。" >&2
        return 1
    fi
    local candidate image actual
    for candidate in "/Volumes/Blender/Blender.app/Contents/MacOS/Blender" \
                     "/Applications/Blender.app/Contents/MacOS/Blender" \
                     "$HOME/Applications/Blender.app/Contents/MacOS/Blender" \
                     "$(command -v blender || true)"; do
        if [[ -x "$candidate" ]]; then BLENDER_BIN="$candidate"; return 0; fi
    done
    image="${BLENDER_DMG:-${HOME}/Downloads/blender-4.5.17-macos-arm64.dmg}"
    if [[ "$(uname -s)" == Darwin && "$(uname -m)" == arm64 && -f "$image" ]]; then
        actual="$(shasum -a 256 "$image" | cut -d' ' -f1)"
        if [[ "$actual" != 42e93c32d8c7a2eff057139de332fbab029ba21d08163b14269e7c342163e406 ]]; then
            echo "Blender 4.5.17 安装镜像校验失败。" >&2
            return 1
        fi
        hdiutil attach -readonly -noautoopen -nobrowse "$image" >/dev/null
        BLENDER_BIN="/Volumes/Blender/Blender.app/Contents/MacOS/Blender"
        if [[ -x "$BLENDER_BIN" ]]; then return 0; fi
    fi
    echo "请用 Blender 4.5 LTS 打开 Yunding-1000.blend，或将 BLENDER_BIN 指向 Blender 可执行文件。" >&2
    return 1
}
find_iskiing_blender
