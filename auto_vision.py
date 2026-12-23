"""Small local text-line search around the calibrated round area."""
import numpy as np


def cyan_mask(image):
    pixels = np.asarray(image.convert('RGB')).astype('int16')
    red, green, blue = pixels[:, :, 0], pixels[:, :, 1], pixels[:, :, 2]
    return (green > red + 18) & (blue > red + 14) & (green > 90) & (blue > 90)


def roi_box(image, roi):
    return (round(roi['x'] * image.width), round(roi['y'] * image.height),
            round((roi['x'] + roi['width']) * image.width),
            round((roi['y'] + roi['height']) * image.height))


def nearby_text_lines(image, roi):
    """Find separate cyan lines, so remaining-tile text stays a separate read."""
    left, _, right, _ = roi_box(image, roi)
    top = max(0, round((roi['y'] - roi['height'] * .8) * image.height))
    bottom = min(image.height, round((roi['y'] + roi['height'] * 1.8) * image.height))
    area = image.crop((left, top, right, bottom))
    mask = cyan_mask(area)
    rows = np.flatnonzero(mask.sum(axis=1) >= max(3, int(area.width * .04)))
    groups = []
    for row in rows:
        if not groups or row - groups[-1][-1] > 3:
            groups.append([int(row)])
        else:
            groups[-1].append(int(row))
    regions = []
    for group in groups[:4]:
        start, end = group[0], group[-1] + 1
        if end - start < 5:
            continue
        columns = np.flatnonzero(mask[start:end].any(axis=0))
        padding = max(2, round((end - start) * .18))
        box = (max(0, left + int(columns[0]) - padding), max(0, top + start - padding),
               min(image.width, left + int(columns[-1]) + padding + 1),
               min(image.height, top + end + padding))
        normalized = {'x': box[0] / image.width, 'y': box[1] / image.height,
                      'width': (box[2] - box[0]) / image.width,
                      'height': (box[3] - box[1]) / image.height}
        regions.append((image.crop(box), normalized))
    return regions
