# Puts the planner's own typeface into the page, so that sun.html opens anywhere.   python3 -I build.py
import base64, pathlib
here = pathlib.Path(__file__).parent
font = base64.b64encode((here / '../../../../fonts/instrument-sans-latin-standard-normal.woff2').read_bytes()).decode()
(here / 'sun.html').write_text((here / 'sun.src.html').read_text().replace('FONT', 'data:font/woff2;base64,' + font))
