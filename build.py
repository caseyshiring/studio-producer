"""Rebuild the two offline pages with Python 3.9 or newer. No downloads."""
from pathlib import Path
import json,runpy
root=Path(__file__).resolve().parent
band=root/'band'
source=band/'source'
runpy.run_path(str(source/'build.py'))
export=(source/'export.js').read_text()
audio=(source/'audio.js').read_text()
app=(source/'app.js').read_text()
parser=app[app.index('const lengths='):app.index('function example()')]
lib=audio+"\nconst utf8=new TextEncoder();\n"+export[export.index('  const table ='):export.index('  function bundle')]
lib+="\nconst fxs=['dry','room','drive','echo','lofi'];\n"+parser
hits=json.loads((band/'demo/Session.json').read_text())['hits']
for hit in hits:del hit['id']
js=(root/'producer/desk.js').read_text().replace('/*DEMO*/[]',json.dumps(hits))
js=js.replace('/*CHAT*/','\n'.join((root/'producer'/f).read_text() for f in ('analysis.js','timing.js','chat.js')))
page=(root/'producer/page.html').read_text().replace('/*LIBRARY*/',lib).replace('/*ENGINE*/',js)
(root/'Start Here.html').write_text(page)
