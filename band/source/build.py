from pathlib import Path
import hashlib, json
base=Path(__file__).resolve().parent
html=(base/'index.html').read_text()
for module in ('audio','export','app','controls'):
    js=(base/(module+'.js')).read_text()
    if module=='export':
        template=(base.parent if base.name=='source' else base)/'Studio.RPP'
        raw=template.read_bytes()
        if hashlib.sha256(raw).hexdigest()!='3b8f81d0aec39413e991e3c12287ee35383764a31f0ab563a25e16f17328a545':
            raise ValueError('Studio.RPP changed. Verify the sampler paths and MIDI routing before embedding it.')
        assert js.count('null /* STUDIO_RPP */')==1
        js=js.replace('null /* STUDIO_RPP */',json.dumps(template.read_text()))
    tag=f'<script src="{module}.js"></script>'
    assert tag in html and '</script' not in js.lower()
    html=html.replace(tag,'<script>\n'+js+'\n</script>')
assert 'script src' not in html
(base.parent if base.name=='source' else base).joinpath('Take Room.html').write_text(html)

