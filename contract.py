# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }
from genlayer import *
import json


def require(ok, reason):
    if not ok:
        raise Exception(reason)


def encode(value):
    return json.dumps(value, separators=(",", ":"), sort_keys=True)


def integer(x, low, high):
    return type(x) is int and low <= x <= high


def key_for(name):
    require(1 <= len(name) <= 32 and name.isascii() and name.isalnum(), "BAD_ID")
    return str(gl.message.sender_address).lower() + "/" + name


HOSTS = ("TRAPPIST-1", "Kepler-11", "Kepler-80", "TOI-178")
SCALE = 100000000000


def source(host):
    require(host in HOSTS, "HOST")
    return ("https://exoplanetarchive.ipac.caltech.edu/TAP/sync?query=select%20pl_name%2Cpl_orbper"
            "%2Cpl_orbpererr1%2Cpl_orbpererr2%20from%20pscomppars%20where%20hostname%3D%27"
            + host + "%27%20order%20by%20pl_orbper&format=json")


def units(x):
    require(type(x) is str and 0 < len(x) <= 25, "NUMBER")
    parts = x.lstrip("-").split(".")
    require(len(parts) in (1, 2) and all(z.isdigit() for z in parts), "DECIMAL")
    frac = parts[1] if len(parts) == 2 else ""
    require(len(frac) <= 11, "PRECISION")
    n = int(parts[0]) * SCALE + int(frac.ljust(11, "0"))
    return -n if x.startswith("-") else n


def extract(body, targets):
    require(len(body) < 60000, "RESPONSE")
    rows = json.loads(body, parse_float=str, parse_int=str)
    require(type(rows) is list and len(rows) <= 100, "TABLE")
    pair = []
    for name in targets:
        hits = [row for row in rows if row["pl_name"] == name]
        require(len(hits) == 1, "TARGET")
        r = hits[0]
        period = units(r["pl_orbper"])
        lo = period + units(r["pl_orbpererr2"])
        hi = period + units(r["pl_orbpererr1"])
        require(0 < lo <= period <= hi < 10000 * SCALE, "BOUNDS")
        pair.append([lo, period, hi])
    return pair


def sample(host, targets):
    url = source(host)

    def observe():
        return extract(gl.nondet.web.get(url).body.decode("utf-8"), targets)

    def validate(result):
        if not isinstance(result, gl.vm.Return):
            return False
        try:
            return encode(result.calldata) == encode(observe())
        except Exception:
            return False

    return gl.vm.run_nondet_unsafe(observe, validate)


def classify(pair, p, q, tolerance):
    # Compare the entire outer / inner period envelope to p/q ± relative bps.
    inner, outer = pair
    if inner[2] >= outer[0]:
        return "UNCERTAIN"
    lower = p * (10000 - tolerance)
    upper = p * (10000 + tolerance)
    a = outer[0] * q * 10000
    b = outer[2] * q * 10000
    if a >= lower * inner[2] and b <= upper * inner[0]:
        return "INSIDE"
    if a > upper * inner[2] or b < lower * inner[0]:
        return "OUTSIDE"
    return "UNCERTAIN"


class Orbitone(gl.Contract):
    scores: TreeMap[str, str]

    def __init__(self):
        pass

    @gl.public.view
    def inspect(self, owner: str, name: str) -> str:
        return self.scores.get(owner.lower() + "/" + name, "")

    @gl.public.write
    def inscribe(self, name: str, host: str, inner: str, outer: str, p: int, q: int, bps: int) -> None:
        key = key_for(name)
        require(not self.scores.get(key, ""), "IMMUTABLE")
        require(host in HOSTS and inner != outer, "PAIR")
        require(all(len(x) == 1 and x in "bcdefgh" for x in [inner, outer]), "LETTER")
        require(integer(p, 2, 32) and integer(q, 1, p - 1) and integer(bps, 1, 500), "BAND")
        require(all(p % i or q % i for i in range(2, q + 1)), "REDUCE")
        self.scores[key] = encode(dict(host=host, targets=[host+" "+inner, host+" "+outer],
                                       ratio=[p, q], bps=bps, status="LOCKED"))

    @gl.public.write
    def resolve(self, name: str, owner: str) -> None:
        key = owner.lower() + "/" + name
        state = json.loads(self.scores.get(key, "null"))
        require(state and state["status"] == "LOCKED", "NOT_OPEN")
        pair = sample(state["host"], state["targets"])
        status = classify(pair, state["ratio"][0], state["ratio"][1], state["bps"])
        state.update(status=status, bounds=pair, scale=SCALE, url=source(state["host"]),
                     resolver=str(gl.message.sender_address).lower())
        self.scores[key] = encode(state)
