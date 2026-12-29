"""Double-click launcher. Uses existing dependencies and binds only the local PC."""
import ctypes
import http.client
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import webbrowser

ROOT=Path(__file__).resolve().parent
URL="http://127.0.0.1:15503/"

def ready():
    conn=http.client.HTTPConnection("127.0.0.1",15503,timeout=1)
    try:
        conn.request("GET","/")
        response=conn.getresponse()
        return response.status==200 and b'id="navTests"' in response.read()
    except (OSError,http.client.HTTPException):
        return False
    finally:
        conn.close()

def launch(open_browser=True):
    if not ready():
        python=Path(sys.executable).with_name("python.exe")
        if not (ROOT/"node_modules/promptfoo/dist/src/entrypoint.js").is_file():
            raise RuntimeError("This copy is missing Promptfoo. Open the set-up workbench on this PC.")
        child=subprocess.Popen([str(python),"-B","-u",str(ROOT/"bench.py"),"view"],cwd=ROOT,
                          env=dict(os.environ,PYTHONUTF8="1"),creationflags=subprocess.CREATE_NO_WINDOW,
                          stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        for _ in range(60):
            time.sleep(.25)
            if ready():break
            if child.poll() is not None:break
        if not ready():
            raise RuntimeError("Dashboard unavailable. Check that port 15503 is free and Node is available.")
    # An already running Python viewer keeps the routes it started with, even
    # though its HTML is refreshed from disk. Keep that session intact.
    if open_browser:
        probe=http.client.HTTPConnection("127.0.0.1",15503,timeout=5)
        try:
            probe.request("GET","/api/state",headers={"X-Workbench":"dashboard"})
            state=json.loads(probe.getresponse().read())
        except (ValueError,OSError,http.client.HTTPException):
            state={}
        finally:probe.close()
        if state.get("discovery") is True:webbrowser.open(URL)
        else:
            import runpy
            runpy.run_path(str(ROOT/"open_ideas.pyw"))["launch"]()
    return URL

if __name__=="__main__":
    try:
        launch()
    except (OSError,RuntimeError) as exc:
        ctypes.windll.user32.MessageBoxW(0,str(exc),"Evaluation workbench",16)

