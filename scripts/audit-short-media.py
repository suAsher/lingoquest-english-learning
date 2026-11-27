"""Decode and audit a rendered manifest; does not generate or modify assets."""
import argparse
import json
from pathlib import Path
import re
import subprocess
from PIL import Image

ROOT=Path(__file__).resolve().parent.parent
parser=argparse.ArgumentParser()
parser.add_argument('--manifest',type=Path,default=ROOT/'scripts/expanded-short-media-script.json')
parser.add_argument('--output',type=Path,default=ROOT/'public/media')
parser.add_argument('--ffmpeg',required=True)
args=parser.parse_args()
clips=json.loads(args.manifest.read_text())
total=0
for clip in clips:
    video=args.output/(clip['id']+'.mp4')
    poster=args.output/(clip['id']+'.jpg')
    with Image.open(poster) as image:
        if image.format!='JPEG' or image.size!=(540,960): raise SystemExit('Invalid poster: '+str(poster))
        image.verify()
    result=subprocess.run([args.ffmpeg,'-hide_banner','-i',str(video),'-af','volumedetect','-f','null','-'],capture_output=True,text=True)
    meta=result.stderr
    duration=re.search(r'Duration: (\d+):(\d+):([\d.]+)',meta)
    if result.returncode or not duration: raise SystemExit('Decode failed: '+str(video)+'\n'+meta[-1000:])
    seconds=int(duration[1])*3600+int(duration[2])*60+float(duration[3])
    required=['Video: h264','yuv420p','540x960','Audio: aac','44100 Hz','mono']
    if abs(seconds-18)>0.06 or any(token not in meta for token in required):
        raise SystemExit('Unexpected media streams: '+str(video)+'\n'+meta[:1800])
    mean=re.search(r'mean_volume: (-?[\d.]+) dB',meta)
    if not mean or float(mean[1]) < -45: raise SystemExit('Missing/too quiet narration: '+str(video))
    total+=video.stat().st_size+poster.stat().st_size
print(f'Audited {len(clips)} MP4/JPEG pairs: 18s, 540x960, H264/yuv420p + AAC 44.1k mono; all fully decoded and audible. {total:,} bytes.')
