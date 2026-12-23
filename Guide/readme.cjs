const fs=require('node:fs');
const {marked}=require('marked');
const body=marked.parse(fs.readFileSync('README.md','utf8'),{headerIds:false})
 .replace(/<h2[^>]*>/g,'<h2>')
 .replace('<h2>Hear it first</h2>','<p><a class="launch" href="Start%20Here.html">Open Studio Producer ↗</a></p><h2>Hear it first</h2>')
 .replace('<h2>Find your starting point</h2>','<audio controls preload="none" src="Listen/Tighter%20drums.wav"></audio><h2>Find your starting point</h2>')
 .replaceAll('<table>', '<div class="scroll"><table>').replaceAll('</table>', '</table></div>');
fs.writeFileSync('Read Me.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Studio Producer | Guide</title>
<style>
body{background:#fffcf5;color:#223344;font:18px/1.55 system-ui;margin:0 auto;max-width:980px;padding:36px 5vw}
h1,h2{letter-spacing:-.035em;line-height:1.12}h1{font-size:clamp(32px,5.4vw,54px)}h2{margin-top:46px;font-size:30px;border-top:1px solid #dddcd1;padding-top:25px}
img{display:block;width:100%;height:auto;margin:18px 0;border-radius:10px}a{color:#096951;text-underline-offset:.16em}
.launch{display:inline-block;background:#115749;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600}
.scroll{overflow:auto}table{border-collapse:collapse;text-align:left;font-size:16px}th,td{padding:12px;vertical-align:top;border-bottom:1px solid #dfded5}th{background:#d9f7e8}blockquote{border-left:4px solid #52a689;padding:10px 24px;margin:20px 0;background:#f1f3ea;font-size:21px}li{margin:.6em 0}audio{width:min(100%,450px)}
</style><main>${body}</main></html>`);
