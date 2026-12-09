"""Build the Mooring traverse from the Tide threshold and canyon plates."""

import argparse
from math import cos, sin
from pathlib import Path
import random
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


WIDTH, HEIGHT, FPS, DURATION = 1280, 720, 24, 14
RING = 'ae949d32-11ca-4ed4-895b-b059ca466c72_0'
CANYON = '3e1274d6-42dc-411c-8c4c-474052abe49b_2'
X, Y = np.meshgrid(np.linspace(0, 1, WIDTH, dtype=np.float32),
                   np.linspace(0, 1, HEIGHT, dtype=np.float32))
EMBER = np.array([255, 108, 53], dtype=np.float32)


def ease(start, end, value):
    step = min(1, max(0, (value - start) / (end - start)))
    return step * step * (3 - 2 * step)


def threshold_layer(source):
    path, = source.glob(f'*{RING}.png')
    with Image.open(path) as image:
        layer = image.convert('RGBA')
    # Trace the inner lip in coordinates of the 960 × 538 reference plate.
    # The two small figures remain on the near side of the opening.
    opening = [(541,93),(560,95),(576,100),(591,107),(605,116),(618,128),
               (629,142),(638,157),(645,175),(649,192),(650,209),(648,227),
               (643,245),(635,263),(624,280),(612,293),(597,305),(580,314),
               (558,321),(555,313),(552,311),(550,314),(552,321),(523,321),
               (522,311),(520,309),(518,313),(518,320),(501,316),(479,306),
               (464,292),(451,275),(442,255),(436,235),(433,213),(434,191),
               (440,168),(449,147),(461,130),(475,117),(492,106),(511,98),(527,94)]
    alpha = Image.new('L', layer.size, 255)
    ImageDraw.Draw(alpha).polygon([(round(x * layer.width / 960), round(y * layer.height / 538))
                                   for x, y in opening], fill=0)
    layer.putalpha(alpha.filter(ImageFilter.GaussianBlur(.7)))
    return layer


def through_opening(layer, tower, time):
    # Inverse depth tends to zero at the ring plane. Every point on the rim
    # expands away from the same optical axis; the tower is already behind it.
    depth = max(0, 1 - .105 * time - .018 * time ** 2)
    if depth == 0:
        return tower
    inverse_scale = depth * layer.width / (WIDTH * 1.055)
    focus_x, focus_y = layer.width * 541 / 960, layer.height * 207 / 538
    view = layer.transform((WIDTH, HEIGHT), Image.Transform.AFFINE,
                           (inverse_scale, 0, focus_x - WIDTH * .56 * inverse_scale,
                            0, inverse_scale, focus_y - HEIGHT * .39 * inverse_scale),
                           Image.Resampling.BICUBIC)
    tower.paste(view, mask=view.getchannel('A'))
    return tower


def tower_frame(plate, time):
    approach = ease(0, 5.15, time)
    tilt = ease(4.8, 7.72, time)
    down = ease(5.35, 10.2, time)
    pitch = .203 * tilt - .046 * down
    zoom = .77 + .47 * approach + .34 * tilt + .25 * down
    focal = 1050 * zoom
    source_focal = plate.width * .67
    cx, cy = (.64 - .07 * approach + .073 * down) * plate.width, (.355 + .165 * down) * plate.height
    s, c = sin(pitch), cos(pitch)
    denominator = c + s * HEIGHT / (2 * focal)
    dy = -s / focal

    # Project a downward camera rotation before trucking toward the lit core.
    return plate.transform((WIDTH, HEIGHT), Image.Transform.PERSPECTIVE, (
        source_focal / focal / denominator,
        cx * dy / denominator,
        cx - (source_focal * WIDTH / (2 * focal)) / denominator,
        0,
        (cy * dy + source_focal * c / focal) / denominator,
        cy + source_focal * (s - c * HEIGHT / (2 * focal)) / denominator,
        0,
        dy / denominator,
    ), Image.Resampling.BICUBIC, fillcolor=(24, 21, 19))


def rupture_plates(frame):
    polygons = [
        [(.24,.02),(.49,.00),(.55,.10),(.50,.17),(.23,.12)],
        [(.20,.17),(.48,.18),(.56,.28),(.47,.34),(.23,.28)],
        [(.31,.34),(.53,.37),(.55,.47),(.38,.54),(.21,.46)],
        [(.17,.49),(.39,.53),(.54,.50),(.49,.64),(.28,.66)],
        [(.20,.67),(.49,.65),(.55,.78),(.47,.84),(.29,.81)],
        [(.32,.84),(.49,.84),(.53,.95),(.43,1),(.27,.96)],
        [(.65,.01),(.81,.02),(.91,.10),(.84,.19),(.65,.16)],
        [(.65,.18),(.87,.19),(.96,.26),(.90,.35),(.66,.33)],
        [(.67,.34),(.81,.37),(.89,.46),(.77,.52),(.64,.47)],
        [(.65,.49),(.81,.52),(.90,.61),(.85,.70),(.67,.68)],
        [(.66,.69),(.86,.72),(.94,.80),(.81,.86),(.64,.82)],
        [(.65,.84),(.81,.87),(.85,.97),(.69,1),(.62,.92)],
    ]
    plates = []
    for index, polygon in enumerate(polygons):
        mask = Image.new('L', frame.size)
        ImageDraw.Draw(mask).polygon([(round(x * WIDTH), round(y * HEIGHT)) for x, y in polygon], fill=255)
        box = mask.getbbox()
        patch = frame.crop(box).convert('RGBA')
        patch.putalpha(mask.crop(box))
        side = -1 if index < 6 else 1
        plates.append((patch, mask, box, side, index))
    return plates


def break_open(frame, plates, sparks, time):
    age = time - 10.2
    envelope = ease(0, .95, age) * (1 - .60 * ease(2.35, 3.9, age))
    core = .606 - .023 * (Y - .5)
    glow = np.exp(-((X - core) / (.022 + .084 * envelope)) ** 2)
    peak = np.exp(-((X - core) / .009) ** 2) * (.57 + .43 * np.cos(16 * Y + age * 5))
    back = np.asarray(frame) * (1 - .42 * envelope) + envelope * (glow * .35 + peak * .45)[:, :, None] * EMBER
    image = Image.fromarray(np.clip(back, 0, 255).astype(np.uint8))
    for patch, mask, box, side, index in plates:
        opening = ease(.038 * (index % 6), 1.89 + .09 * (index % 3), age)
        if opening == 0:
            continue
        shadow = np.asarray(mask.crop(box), dtype=np.float32) * min(.94, opening * 4.7)
        image.paste((15, 14, 13), box, Image.fromarray(shadow.astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1)))
    for patch, _, box, side, index in plates:
        opening = ease(.038 * (index % 6), 1.89 + .09 * (index % 3), age)
        if not opening:
            continue
        shift_x = side * (165 + (index * 29) % 106) * opening
        shift_y = ((index % 6) - 2.3) * 26 * opening + age ** 2 * 5
        plate = patch.rotate(side * (15 + index % 4 * 4) * opening, Image.Resampling.BICUBIC, expand=True)
        left = round((box[0] + box[2] - plate.width) / 2 + shift_x)
        top = round((box[1] + box[3] - plate.height) / 2 + shift_y)
        image.paste(plate, (left, top), plate)

    light = Image.new('RGB', image.size)
    draw = ImageDraw.Draw(light)
    for x, y, dx, dy, delay, scale in sparks:
        drift = age - delay
        if 0 < drift < 2.1:
            fade = min(1, drift * 11) * (1 - drift / 2.1) ** 1.4
            px, py = x + dx * drift, y + dy * drift + 40 * drift ** 2
            tail = min(1, drift * 3) * scale
            draw.line((px, py, px - dx * tail, py - dy * tail),
                      fill=(int(255 * fade), int(128 * fade), int(59 * fade)), width=1 + int(scale * 14))
    return Image.fromarray(np.minimum(np.asarray(image, dtype=np.uint16) + np.asarray(light), 255).astype(np.uint8))


def render(source, destination):
    ring = threshold_layer(source)
    source_plate, = source.glob(f'*{CANYON}.png')
    with Image.open(source_plate) as image:
        canyon = image.convert('RGB')
    last_tower = tower_frame(canyon, 10.2)
    plates = rupture_plates(last_tower)
    rng = random.Random(72)
    sparks = [(rng.uniform(742, 813), rng.uniform(48, 695), rng.uniform(-330, 340),
               rng.uniform(-118, 23), rng.uniform(.13, 1.8), rng.uniform(.02, .12)) for _ in range(125)]
    writer = subprocess.Popen([
        'ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{WIDTH}x{HEIGHT}',
        '-framerate', str(FPS), '-i', '-', '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24',
        '-g', '8', '-maxrate', '5400k', '-bufsize', '3900k', '-movflags', '+faststart', str(destination)
    ], stdin=subprocess.PIPE)
    with writer.stdin as pipe:
        for number in range(DURATION * FPS):
            time = number / FPS
            if time < 10.2:
                image = through_opening(ring, tower_frame(canyon, time), time)
            else:
                image = break_open(last_tower, plates, sparks, time)
            pipe.write(image.tobytes())
    if writer.wait():
        raise RuntimeError('FFmpeg could not encode the Mooring traverse')
    for label, second in [('traverse', 0), ('traverse-descent', 8), ('traverse-rupture', 11.35)]:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(second), '-i', str(destination), '-frames:v', '1',
                        '-quality', '87', str(destination.with_name(f'{label}.webp'))], check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='QNTM-Tide asset directory')
    args = parser.parse_args()
    render(args.source, Path(__file__).with_name('media') / 'traverse.mp4')
