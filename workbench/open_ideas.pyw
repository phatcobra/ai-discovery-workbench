"""Open the idea dashboard alongside an existing, older workbench without terminating it."""
import ctypes
import http.client
import json
import os
import subprocess
import sys
import time
import webbrowser
from pathlib import Path

ROOT=Path(__file__).resolve().parent

def current(port):
    conn=http.client.HTTPConnection("127.0.0.1",port,timeout=3)
    try:
        conn.request("GET","/api/state",headers={"X-Workbench":"dashboard"})
        response=conn.getresponse()
        if response.status!=200:return False
        data=json.loads(response.read())
        return data.get("discovery") is True and data.get("remote") is False and "candidate" in data
    except (OSError,http.client.HTTPException,ValueError,AttributeError):
        return False
    finally:conn.close()

def launch():
    port=next((n for n in [15503,15504] if current(n)),None)
    if port is None:
        python=Path(sys.executable).with_name("python.exe")
        child=subprocess.Popen([str(python),"-B",str(Path(__file__).resolve()),"--serve"],cwd=ROOT,
             env=dict(os.environ,PYTHONUTF8="1"),creationflags=subprocess.CREATE_NO_WINDOW,
             stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        for _ in range(60):
            time.sleep(.25)
            if current(15504):
                port=15504
                break
            if child.poll() is not None:break
        if port is None:raise RuntimeError("Cannot open the idea dashboard. Check the Python environment and local port 15504.")
    webbrowser.open(f"http://127.0.0.1:{port}/#grow")

if __name__=="__main__":
    if sys.argv[1:]==["--serve"]:
        import viewer
        with viewer.ThreadingHTTPServer(("127.0.0.1",15504),viewer.UI) as service:
            try:service.serve_forever()
            finally:viewer.phone.close()
    else:
        try:launch()
        except (OSError,RuntimeError) as e:ctypes.windll.user32.MessageBoxW(0,str(e),"Open idea search",16)
