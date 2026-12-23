"""Builds walk-lab-result-try-it.html from src.html. The style and the pictures are the kept walk's own (../walk-plant-reading). Needs Pillow."""
import base64, io, json, pathlib, re
from PIL import Image

HERE = pathlib.Path(__file__).parent
WALK = HERE.parent / 'walk-plant-reading'
style = re.search(r'<style>(.*?)</style>', (WALK / 'walk-try-it.html').read_text(), re.S).group(1)
pictures = {}
for name in ('t-kdef', 't-ylow', 't-ndef', 't-pdef', 't-graystem', 't-bact', 't-sept'):
    image = Image.open(WALK / 'pictures' / f'{name}.webp').convert('RGB')
    image.thumbnail((640, 640) if name == 't-kdef' else (360, 360))
    out = io.BytesIO()
    image.save(out, 'WEBP', quality=84)
    pictures[name] = 'data:image/webp;base64,' + base64.b64encode(out.getvalue()).decode()
page = (HERE / 'src.html').read_text().replace('@@STYLE@@', style).replace('@@IMG@@', json.dumps(pictures))
(HERE / 'walk-lab-result-try-it.html').write_text(page)
