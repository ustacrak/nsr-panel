# dist/NSR-Panel → dist/NSR-Panel.zip (boş klasörler dahil, Türkçe adlar Windows'ta düzgün)
import os, zipfile
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist'))
with zipfile.ZipFile('NSR-Panel.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for r, ds, fs in os.walk('NSR-Panel'):
        ds.sort(); z.write(r)
        for f in sorted(fs):
            if f != '.directory': z.write(os.path.join(r, f))
