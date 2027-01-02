"""Second half of film.js: the pictures of the page and events.json -> the video, with the pointer, the zooms and the captions.

usage: python3 compose.py <folder written by film.js> <video to write, without .mp4>

The page is above (1920 x 960), the caption below it, so that it never covers the tool. One piece of video per chapter, all with
the same settings, then joined without encoding again. Prints the chapters with their times.
"""
import json
import math
import os
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

WORK, OUT = sys.argv[1], sys.argv[2]
W, H, PAGE, FPS = 1920, 1080, 960, 30      # PAGE: height of the page in the video
VW, VH = 1440, 720                         # the window filmed (film.js)
NAVY, PALE, SOFT, GOLD = (0, 45, 92), (200, 224, 245), (150, 196, 238), (255, 214, 120)
CODEC = ['-c:v', 'libx264', '-crf', '29', '-preset', 'slow', '-tune', 'animation', '-pix_fmt', 'yuv420p']


def font(weight, size):
    file = subprocess.check_output(['fc-match', '-f', '%{file}', f'Inter:style={weight}'], text=True)
    return ImageFont.truetype(file, size)


def bgr(image):
    return np.array(image)[:, :, ::-1]


def caption(text, title):
    im = Image.new('RGB', (W, H - PAGE), NAVY)
    draw, f = ImageDraw.Draw(im), font('Medium', 35)
    if draw.textlength(text, font=f) > W - 96:
        sys.exit('caption too long for one line: ' + text)
    draw.text((48, 18), title, font=font('SemiBold', 21), fill=SOFT)
    draw.text((48, 50), text, font=f, fill='white')
    return bgr(im).astype(np.float32)


def card(lines):
    """First and last picture. lines: (text, weight, size, space below, colour)"""
    im = Image.new('RGB', (W, H), NAVY)
    draw, y = ImageDraw.Draw(im), (H - sum(size * 1.25 + below for _, _, size, below, _ in lines)) / 2
    for text, weight, size, below, colour in lines:
        f = font(weight, size)
        draw.text(((W - draw.textlength(text, font=f)) / 2, y), text, font=f, fill=colour)
        y += size * 1.25 + below
    return bgr(im)


def pointer():
    im = Image.new('RGBA', (160, 224), (0, 0, 0, 0))
    shape = [(x * 4, y * 4) for x, y in [(4, 3), (4, 39), (12.5, 31.5), (18.5, 46), (25, 43), (19, 29), (31, 29)]]
    draw = ImageDraw.Draw(im)
    draw.polygon(shape, fill=(20, 20, 20, 255))
    draw.line(shape + shape[:2], fill=(255, 255, 255, 255), width=10, joint='curve')
    return np.array(im.resize((40, 56), Image.LANCZOS)).astype(np.float32)[:, :, [2, 1, 0, 3]]


def report_page():
    """The first page of the report, on grey, as a picture of the window"""
    page, width = cv2.imread(os.path.join(WORK, 'report.png')), 1560
    page = cv2.resize(page, (width, page.shape[0] * width // page.shape[1]), interpolation=cv2.INTER_AREA)[:2 * VH - 40]
    back, x = np.full((2 * VH, 2 * VW, 3), 225, np.uint8), (2 * VW - width) // 2
    back[40:40 + len(page), x:x + width] = page
    return back


def smooth(k):
    return k * k * (3 - 2 * k)


class Film:
    def __init__(self):
        self.frames, self.pieces, self.pipe = 0, [], None
        self.image = self.before = None                 # the page, and the one it fades from
        self.fade = self.bar_fade = 0
        self.view, self.at = [0, 0, VW], [VW / 2, 420]  # part of the page seen (x, y, width), and the pointer
        self.ring = None                                # the circle of a click, 0 to 1
        self.bar = self.bar_before = None
        self.rest, self.cache, self.pointer = 0., None, pointer()

    # the pieces
    def piece(self):
        self.end_piece()
        self.pieces.append(os.path.join(WORK, f'piece{len(self.pieces)}.mp4'))
        self.pipe = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}',
                                      '-r', str(FPS), '-i', '-', *CODEC, self.pieces[-1]], stdin=subprocess.PIPE)

    def end_piece(self):
        if self.pipe:
            self.pipe.stdin.close()
            if self.pipe.wait():
                sys.exit('ffmpeg failed')

    def write(self, frame):
        self.pipe.stdin.write(frame.tobytes())
        self.frames += 1

    # one frame
    def seen(self, image):
        x, y, w = self.view
        scale = W / w / (image.shape[1] / VW)
        return cv2.warpAffine(image, np.float32([[scale, 0, -x * W / w], [0, scale, -y * W / w]]), (W, PAGE),
                              flags=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC) if w < VW - .1 \
            else cv2.resize(image, (W, PAGE), interpolation=cv2.INTER_AREA)

    def page(self):
        key = (id(self.image), *self.view)
        if not self.cache or self.cache[0] != key:
            self.cache = (key, self.seen(self.image), self.image)
        return self.cache[1]

    def frame(self):
        page, bar = self.page(), self.bar
        if self.fade and self.before is not None:
            page = cv2.addWeighted(self.seen(self.before), self.fade / 4, page, 1 - self.fade / 4, 0)
            self.fade -= 1
        if self.bar_fade and self.bar_before is not None:
            bar = self.bar_before * (self.bar_fade / 8) + bar * (1 - self.bar_fade / 8)
            self.bar_fade -= 1
        out = np.empty((H, W, 3), np.uint8)
        out[:PAGE], out[PAGE:] = page, bar
        x, y = (int((self.at[i] - self.view[i]) * W / self.view[2]) for i in (0, 1))
        if self.ring is not None:
            ring = out[:PAGE].copy()
            cv2.circle(ring, (x, y), int(12 + 38 * self.ring), (0, 110, 240), 5, cv2.LINE_AA)
            out[:PAGE] = cv2.addWeighted(ring, 1 - self.ring, out[:PAGE], self.ring, 0)
            self.ring = self.ring + 1 / 12 if self.ring < 11 / 12 else None
        x, y = x - 5, y - 4                             # the tip of the arrow
        x1, y1, x2, y2 = max(x, 0), max(y, 0), min(x + 40, W), min(y + 56, PAGE)
        if x2 > x1 and y2 > y1:
            arrow = self.pointer[y1 - y:y2 - y, x1 - x:x2 - x]
            ink = arrow[:, :, 3:] / 255
            out[y1:y2, x1:x2] = (out[y1:y2, x1:x2] * (1 - ink) + arrow[:, :, :3] * ink).astype(np.uint8)
        self.write(out)

    # what takes time
    def hold(self, seconds):
        self.rest += seconds * FPS
        n = int(self.rest + 1e-6)
        self.rest -= n
        for _ in range(n):
            self.frame()

    def still(self, image, seconds):
        n = int(seconds * FPS)
        for i in range(n):
            self.write((image * min(1, (i + 1) / 8, (n - i) / 8)).astype(np.uint8))

    def move(self, x, y):
        start, far = self.at, math.dist(self.at, (x, y))
        steps = int(FPS * min(.95, .28 + far / 1100)) if far > 3 else 0
        for i in range(1, steps + 1):
            k = smooth(i / steps)
            self.at = [start[0] + (x - start[0]) * k, start[1] + (y - start[1]) * k]
            self.frame()
        self.at = [x, y]
        self.hold(.12)

    def zoom(self, x, y, w, h, limit):
        width = min(VW, max(w, h * 2, VW / limit))      # the whole of it, in the shape of the page
        top = y + h / 2 - width / 4 if h < width / 2 else y
        goal = [min(max(0, x + w / 2 - width / 2), VW - width), min(max(0, top), VH - width / 2), width]
        start = self.view
        if goal == start:
            return
        for i in range(1, 23):
            self.view = [a + (b - a) * smooth(i / 22) for a, b in zip(start, goal)]
            self.frame()
        self.view = goal

    def show(self, image, fade=4):
        self.before, self.image, self.fade = self.image, image, fade if self.image is not None else 0


film, chapters, title, text, since = Film(), [(0, 'Présentation')], None, '', 0
new_title = None


def read():
    """What is missing of the time to read the caption"""
    if text:
        film.hold(max(0, len(text) / 17 + 1 - (film.frames - since) / FPS))


film.piece()
film.still(card([('GeneTree', 'Bold', 120, 18, 'white'),
                 ("De l'histoire familiale au compte rendu", 'Medium', 50, 46, PALE),
                 ('Famille inventée. Tout se passe dans votre navigateur.', 'Regular', 34, 0, SOFT)]), 3.6)
events = json.load(open(os.path.join(WORK, 'events.json'), encoding='utf8'))
for i, e in enumerate(events):
    kind = e['t']
    if kind == 'chapter':
        read()
        text, new_title = '', e['title']
    elif kind == 'say':
        read()
        if new_title:
            film.piece()
            title, new_title = new_title, None
            chapters.append((film.frames / FPS, title))
        text, since = e['text'], film.frames
        film.bar_before, film.bar, film.bar_fade = film.bar, caption(text, title), 8
    elif kind == 'img':                                 # no fade between two letters typed, nor in a scroll
        quick = i + 1 < len(events) and events[i + 1]['t'] == 'hold' and events[i + 1]['s'] < .1
        film.show(cv2.imread(os.path.join(WORK, e['f'])), 0 if quick else 4)
    elif kind == 'move':
        if film.bar is None:
            film.at = [e['x'], e['y']]                  # before the first caption: where the pointer starts
        else:
            film.move(e['x'], e['y'])
    elif kind == 'click':
        film.ring = 0
        film.hold(.2)
    elif kind == 'hold':
        film.hold(e['s'])
    elif kind == 'zoom':
        film.zoom(e['x'], e['y'], e['w'], e['h'], e['max'])
    elif kind == 'report':
        page, at = film.image, film.at
        film.show(report_page())
        film.view, film.at = [0, 0, VW], [1330, 640]
        film.hold(4.5)
        film.show(page)
        film.at = at
read()
film.piece()
film.still(card([("À vous d'essayer", 'Bold', 84, 24, 'white'),
                 ('jimouse.github.io/GeneTree', 'SemiBold', 52, 60, GOLD),
                 ('Le guide écrit détaille chaque étape, et « Exemples » ouvre une famille inventée.', 'Regular', 34, 22, PALE),
                 ("GeneTree ne calcule aucun risque et n'est pas un dispositif médical marqué CE :", 'Regular', 30, 6, SOFT),
                 ('le dessin, le texte et les fichiers sont à relire.', 'Regular', 30, 0, SOFT)]), 6.5)
film.end_piece()

pieces = os.path.join(WORK, 'pieces.txt')
with open(pieces, 'w') as f:
    f.write(''.join(f"file '{p}'\n" for p in film.pieces))
ffmpeg = ['ffmpeg', '-y', '-loglevel', 'error']
subprocess.check_call([*ffmpeg, '-f', 'concat', '-safe', '0', '-i', pieces, '-c', 'copy', '-movflags', '+faststart', OUT + '.mp4'])
subprocess.check_call([*ffmpeg, '-ss', '1.5', '-i', OUT + '.mp4', '-frames:v', '1', '-vf', 'scale=1280:-1', '-q:v', '4', OUT + '.jpg'])
for seconds, name in chapters + [(film.frames / FPS, 'fin')]:
    print('%d:%02d %s' % (seconds // 60, seconds % 60, name))
