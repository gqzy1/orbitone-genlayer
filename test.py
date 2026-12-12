"""Run with python test.py. The two observations are scripted fixtures."""
import sys
import json
from types import SimpleNamespace as NS, ModuleType
from pathlib import Path

class Return:
    def __init__(self, value):
        self.calldata = value

def consensus(leader, validator):
    result = leader()
    assert validator(Return(result)), "DISAGREEMENT"
    return result

def rejects(fn, reason):
    try:
        fn()
    except Exception as e:
        assert reason in str(e), e
        return
    raise AssertionError(reason)

m = sys.modules["genlayer"] = ModuleType("genlayer")
m.TreeMap = dict
m.gl = NS(Contract=object, message=NS(sender_address="Bob"),
          public=NS(write=lambda f:f, view=lambda f:f),
          vm=NS(Return=Return, run_nondet_unsafe=consensus),
          nondet=NS(web=NS(get=lambda url: NS(body=next(outputs)))))
import contract as c
example = json.loads(Path(__file__).with_name("example.json").read_text())
from fractions import Fraction
import random

def snapshot(host):
    return Path(__file__).with_name(host+".json").read_bytes()

system = c.Orbitone()
system.scores = {}
args = example["first"]["args"]
system.inscribe(*args)
rejects(lambda: system.inscribe(*args),"IMMUTABLE")
rejects(lambda: system.inscribe("A","TRAPPIST-1","b","e",6,4,5),"REDUCE")
rejects(lambda: system.inscribe("A","fiction","b","e",3,2,5),"PAIR")
body=snapshot("TRAPPIST-1")
outputs=iter([body,body.replace(b"4.049219",b"4.049220")])
m.gl.message.sender_address="Alice"
resolve=lambda:system.resolve("Lyra01","Bob")
rejects(resolve,"DISAGREEMENT")
assert json.loads(system.inspect("Bob","Lyra01"))["status"]=="LOCKED"
outputs=iter([body,body])
resolve()
final=json.loads(system.inspect("Bob","Lyra01"))
assert final["status"]=="INSIDE" and final["resolver"]=="alice"
assert not system.inspect("Alice","Lyra01")
rejects(resolve,"NOT_OPEN")
rejects(lambda:c.extract(body,["TRAPPIST-1 z"]),"TARGET")
rejects(lambda:c.units("1.000000000001"),"PRECISION")
assert c.classify([[100,100,100],[198,198,202]],2,1,100)=="INSIDE"
assert c.classify([[100,100,100],[202,203,204]],2,1,100)=="UNCERTAIN"
assert c.classify([[100,100,100],[203,204,205]],2,1,100)=="OUTSIDE"
rng=random.Random(78)
for i in range(5000):
    a=rng.randint(1000,100000)
    b=rng.randint(a+101,a*5)
    p=rng.randint(2,32)
    q=rng.randint(1,p-1)
    t=rng.randint(1,500)
    pair=[[a-34,a,a+55],[b-43,b,b+13]]
    ratios=[Fraction(x,y) for x in pair[1] for y in pair[0]]
    low=Fraction(p,q)*Fraction(10000-t,10000)
    high=Fraction(p,q)*Fraction(10000+t,10000)
    expected="INSIDE" if min(ratios)>=low and max(ratios)<=high else "OUTSIDE" if min(ratios)>high or max(ratios)<low else "UNCERTAIN"
    assert expected==c.classify(pair,p,q,t)
print("Lifecycle, validator disagreements, boundaries and 5000 rational comparisons passed")
