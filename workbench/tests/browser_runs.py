"""Read the local dashboard's run index without proxies or redirects."""
import json
from contextlib import closing
from http.client import HTTPConnection


def dashboard_runs():
    with closing(HTTPConnection("127.0.0.1", 15503, timeout=5)) as connection:
        connection.request("GET", "/runs")
        with connection.getresponse() as response:
            if response.status != 200:
                raise RuntimeError(f"Dashboard index returned HTTP {response.status}")
            return json.load(response)
