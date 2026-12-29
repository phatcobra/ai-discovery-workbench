"""Optional, read-only Tailscale identity checks for a selected same-owner mobile device."""
import ipaddress
import json
import os
from dataclasses import dataclass
from pathlib import Path

from local_tools import run_tool

NET=ipaddress.ip_network("100.64.0.0/10")


def query(*args):
    if not (args == ("status", "--json") or
            (len(args) == 3 and args[:2] == ("whois", "--json") and addr(args[2]))):
        return {}
    exe=Path(os.environ.get("ProgramFiles",r"C:\Program Files"))/"Tailscale"/"tailscale.exe"
    try:
        if not exe.is_file():return {}
        data = run_tool([str(exe), *args], cwd=exe.parent, timeout=5, limit=4 * 1024 * 1024)
        record=json.loads(data.stdout)
        return record if isinstance(record,dict) else {}
    except (ValueError,OSError):
        return {}


def addr(value):
    try:
        return isinstance(value,str) and ipaddress.IPv4Address(value) in NET
    except ValueError:
        return False


@dataclass(frozen=True)
class Peer:
    local_ip:str
    ip:str
    user:int
    node:str

    def matches(self,source):
        if self.ip!=source or not addr(source) or not addr(self.local_ip):return False
        record=query("whois","--json",source)
        try:
            n=record["Node"]
            return (n["StableID"]==self.node and record["UserProfile"]["ID"]==n["User"]==self.user
                    and type(n["Addresses"]) is list and source+"/32" in n["Addresses"]
                    and not n.get("Expired") and not n.get("Tags"))
        except (KeyError,TypeError,AttributeError):
            return False


def devices():
    try:
        status=query("status","--json")
        me=status["Self"]
        user=me["UserID"]
        local=next(ip for ip in me["TailscaleIPs"] if addr(ip))
        if (status["BackendState"]!="Running" or me.get("Online") is not True or me.get("Expired")
            or type(user) is not int or user<=0):return []
        items=[]
        for row in status["Peer"].values():
            if (not isinstance(row,dict) or row.get("Online") is not True or row.get("Expired")
                or row.get("UserID")!=user or row.get("Tags") or not isinstance(row.get("ID"),str)
                or not row["ID"] or str(row.get("OS")).lower() not in ("ios","android")):continue
            for ip in row["TailscaleIPs"]:
                if addr(ip) and ip!=local:
                    items.append((Peer(local,ip,user,row["ID"]),row["OS"]))
        return items
    except (TypeError,ValueError,KeyError,AttributeError,StopIteration):
        return []


def candidates():
    return [{"ip":p.ip,"os":os_name} for p,os_name in devices()]


def select(ip):
    found=[p for p,_ in devices() if p.ip==ip]
    if len(found)!=1 or not found[0].matches(ip):
        raise ValueError("Cannot verify a unique online phone on this Tailscale account. Reconnect and try again.")
    return found[0]


LOGIN="""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Connect · Evaluation workbench</title>
<style>body{margin:0;background:#f4f7f4;color:#143a35;font:16px/1.55 system-ui}
main{padding:24px;width:min(82%,385px);margin:10vh auto;background:white;border:1px solid #c5d6cf;border-radius:16px}
h1{font:30px Georgia}button{font:inherit;padding:14px;width:100%;border-radius:8px;border:none;color:white;background:#006653}</style>
<main><small>EVALUATION WORKBENCH</small><h1>Connect this phone</h1>
<p>This session is limited to the selected Tailscale device. You can edit tests and the candidate, review results and run offline checks. Live runs are off.</p>
<button>Connect to dashboard</button><p role="alert"></p></main>
<script>const b=document.querySelector('button');b.onclick=async()=>{
 b.disabled=true;
 try{const r=await fetch('/api/pair',{method:'POST',headers:{'Content-Type':'application/json','X-Workbench':'dashboard'},
 body:JSON.stringify({device:true})});if(!r.ok)throw Error();location.replace('/')}
 catch{document.querySelector('[role=alert]').textContent='Device check failed or this session was already claimed.';b.disabled=false}
}</script></html>"""

