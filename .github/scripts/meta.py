"""Gera dados/meta.json a partir da base publicada (dados/atas.db.gz).
Uso: python3 .github/scripts/meta.py dados/atas.db.gz <tag> > dados/meta.json"""
import gzip, hashlib, json, os, sqlite3, sys, tempfile
from datetime import date, datetime, timezone

arq, tag = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else "")
bruto = open(arq, "rb").read()
with tempfile.TemporaryDirectory() as d:
    caminho = os.path.join(d, "atas.db")
    open(caminho, "wb").write(gzip.decompress(bruto))
    con = sqlite3.connect(caminho)
    v = lambda sql, p=(): con.execute(sql, p).fetchone()
    meta = {
        "versao": hashlib.sha256(bruto).hexdigest()[:16],
        "tag": tag,
        "gerado_em": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "indexado_em": (v("SELECT valor FROM meta WHERE chave='indexado_em'") or [None])[0],
        "publicado_em": (v("SELECT valor FROM meta WHERE chave='publicado_em'") or [None])[0],
        "atas": v("SELECT COUNT(*) FROM ata")[0],
        "ultima_ata": dict(zip(("id", "data", "titulo"), v(
            "SELECT id, data, titulo FROM ata WHERE data <= ? ORDER BY data DESC, id DESC LIMIT 1", (date.today().isoformat(),)) or ())),
        "bytes_gz": len(bruto),
        "bytes_db": os.path.getsize(caminho),
    }
    con.close()
json.dump(meta, sys.stdout, ensure_ascii=False, indent=1)
