"""Bounded HTTPS downloads for optional, digest-pinned public study data."""
from http.client import HTTPSConnection
from urllib.parse import urljoin, urlsplit

# Each dataset may redirect to its own release or content delivery hosts.
GITHUB = frozenset({"github.com", "raw.githubusercontent.com",
                    "objects.githubusercontent.com", "release-assets.githubusercontent.com"})
HUGGING_FACE = frozenset({"huggingface.co", "cdn-lfs.huggingface.co",
                          "cdn-lfs.hf.co", "cdn-lfs-us-1.hf.co", "cdn-lfs-eu-1.hf.co",
                          "cas-bridge.xethub.hf.co"})


def download(url: str, *, timeout: int, limit: int) -> bytes:
    """Follow at most four HTTPS redirects within the source's host list.

    Callers verify the known digest before writing a file. Never forward
    credentials, cookies, or a signed URL in an error message.
    """
    if limit <= 0 or timeout <= 0:
        raise ValueError("Positive size and timeout required")
    hosts = GITHUB if urlsplit(url).hostname in GITHUB else HUGGING_FACE
    for _ in range(5):
        target = urlsplit(url)
        if (target.scheme != "https" or target.hostname not in hosts
                or target.username is not None or target.port not in (None, 443)
                or target.fragment or "\\" in url):
            raise ValueError("Untrusted public dataset URL")
        path = target.path or "/"
        if target.query:
            path += "?" + target.query
        connection = HTTPSConnection(target.hostname, timeout=timeout)
        try:
            connection.request("GET", path, headers={"User-Agent": "workbench-research/1.0"})
            with connection.getresponse() as response:
                if response.status in {301, 302, 303, 307, 308}:
                    location = response.getheader("Location")
                    if not location:
                        raise ValueError("Missing dataset redirect location")
                    url = urljoin(url, location)
                    continue
                if response.status != 200:
                    raise ValueError(f"Dataset request failed with HTTP {response.status}")
                data = response.read(limit + 1)
                if len(data) > limit:
                    raise ValueError("Dataset exceeds the configured size limit")
                return data
        finally:
            connection.close()
    raise ValueError("Too many dataset redirects")
