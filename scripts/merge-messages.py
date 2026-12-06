"""Deep-merge a JSON fragment (argv[2]) into messages/<locale>.json (argv[1]). Dev helper."""
import json, sys
def merge(a, b):
    for k, v in b.items():
        if isinstance(v, dict) and isinstance(a.get(k), dict): merge(a[k], v)
        else: a[k] = v
p = f"messages/{sys.argv[1]}.json"
data = json.load(open(p, encoding="utf-8"))
merge(data, json.load(open(sys.argv[2], encoding="utf-8")))
json.dump(data, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
open(p, "a").write("\n")
