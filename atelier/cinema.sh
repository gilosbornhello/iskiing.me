#!/usr/bin/env bash
# Web-friendly cuts of the two original one-minute films. No browser request
# for either movie is made until a visitor chooses it.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p public/films
encode(){
  local id=$1 input=$2 at=$3
  ffmpeg -y -nostdin -v error -i "$input" -map_metadata -1 -vf 'scale=-2:720:flags=lanczos,fps=30' \
    -c:v libx264 -preset medium -threads 4 -crf 22 -maxrate 2600k -bufsize 5200k -pix_fmt yuv420p \
    -profile:v high -level 4.0 -movflags +faststart -c:a aac -b:a 112k "public/films/$id.mp4"
  ffmpeg -y -nostdin -v error -ss "$at" -i "$input" -frames:v 1 -vf 'scale=720:-2' -q:v 3 -update 1 "public/films/$id.jpg"
}
encode miniature 'release/云顶Blender展播.mp4' 7
encode descent 'release/云顶一分钟.mp4' 18.5
du -h public/films/*
