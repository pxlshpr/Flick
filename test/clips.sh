#!/bin/bash
# Made-up clips to test with: clips.sh DIR. Each picture carries its own number as a row of black and white squares along the top (the first is worth 1, the
# next 2, 4 …), so a test can read off the screen which picture is being shown; there is a beep at the start of every second.
set -e
mkdir -p "$1"; cd "$1"; FF="${FFMPEG:-$(command -v ffmpeg || echo /opt/homebrew/bin/ffmpeg)} -v error -nostdin -y"
bits() { local s=$1 out=""; for b in $(seq 0 12); do out+=",drawbox=x=$((b * s)):y=0:w=$s:h=$s:color=white:t=fill:enable='mod(floor(n/$((1 << b))),2)'"; done; echo "$out"; }
beep="aevalsrc='0.4*sin(2*PI*880*t)*lt(mod(t,1),0.08)|0.4*sin(2*PI*880*t)*lt(mod(t,1),0.08)'"
clip() { # name width height fps seconds square [more]
  [ -s "$1.mp4" ] && return; local name=$1 w=$2 h=$3 r=$4 d=$5 s=$6; shift 6
  $FF -f lavfi -i "gradients=s=${w}x${h}:r=$r:d=$d:c0=0x7d4854:c1=0xf2bcc5:c2=0xa8782a:n=3:speed=0.02,drawbox=x='(iw-120)*abs(mod(t/3,2)-1)':y='ih/2-60+80*sin(t*2)':w=120:h=120:color=white@0.9:t=fill,drawbox=x=0:y=0:w=iw:h=$s:color=black:t=fill,noise=alls=${N:-11}:allf=t,drawbox=x=0:y=0:w=iw:h=$s:color=black:t=fill$(bits $s)" \
      -f lavfi -i "$beep:s=44100:d=$d" -c:v libx264 -preset veryfast -b:v 3000k -g 250 -pix_fmt yuv420p -c:a aac -b:a 64k "$@" "$name.mp4"
}
clip tall 464 832 60 20 32 &
clip wide 848 480 30 8 32 &
clip mute 464 832 30 6 32 -an &
wait
clip long 464 832 30 150 32 &
clip big 1080 1920 30 7 64 &
wait
# lying down, with a mark that says "turn me", as a phone writes it
[ -s turned.mp4 ] || { clip lying 1024 576 30 12 32; $FF -display_rotation 90 -i lying.mp4 -c copy turned.mp4; rm lying.mp4; }
# uneven times between the pictures; a sound that begins before the picture; one that begins late; one with a hole in it
[ -s uneven.mp4 ] || $FF -i tall.mp4 -t 9 -vf "select='not(eq(mod(n,7),3))*not(between(t,4.1,5.4))'" -fps_mode vfr -c:v libx264 -preset veryfast -c:a copy uneven.mp4
[ -s early.mp4 ] || $FF -ss 3.21 -i tall.mp4 -t 6 -c:v libx264 -preset veryfast -c:a copy early.mp4
[ -s late.mp4 ] || $FF -i tall.mp4 -itsoffset 0.7 -i tall.mp4 -map 0:v -map 1:a -t 6 -c:v libx264 -preset veryfast -c:a copy late.mp4
[ -s holed.mp4 ] || $FF -i tall.mp4 -t 8 -c:v copy -af "aselect='not(between(t,3,4.5))'" -c:a aac holed.mp4
ls -la
