"""
Shared HTTP helpers with session reuse, optional SOCKS5 proxy (Cloudflare WARP),
timeouts, and error handling.
"""

import logging
import os
from curl_cffi import requests
from config import REQUEST_TIMEOUT

log = logging.getLogger(__name__)

_proxy_url = os.environ.get("ALL_PROXY") or os.environ.get("HTTPS_PROXY")
_proxies = (
    {"http": _proxy_url, "https": _proxy_url}
    if _proxy_url
    else None
)

_CHROME_IMPERSONATE = "chrome124"

_session = requests.Session(impersonate=_CHROME_IMPERSONATE, proxies=_proxies)


def get_json(url: str, params: dict = None, headers: dict = None,
             timeout: int = REQUEST_TIMEOUT) -> dict | list | None:
    """GET request returning parsed JSON, or None on error."""
    try:
        resp = _session.get(url, params=params, headers=headers, timeout=timeout)
        resp.raise_for_status()
        return resp.json()
    except requests.errors.RequestsError as e:
        log.warning(f"GET {url} failed: {e}")
        return None
    except ValueError as e:
        log.warning(f"JSON parse error for {url}: {e}")
        return None


def post_json(url: str, payload: dict = None, headers: dict = None,
              timeout: int = REQUEST_TIMEOUT) -> dict | list | None:
    """POST request with JSON body, returning parsed JSON or None."""
    try:
        resp = _session.post(url, json=payload, headers=headers, timeout=timeout)
        resp.raise_for_status()
        return resp.json()
    except requests.errors.RequestsError as e:
        log.warning(f"POST {url} failed: {e}")
        return None
    except ValueError as e:
        log.warning(f"JSON parse error for {url}: {e}")
        return None


def get_text(url: str, params: dict = None, headers: dict = None,
             timeout: int = REQUEST_TIMEOUT) -> str | None:
    """GET request returning raw text, or None on error."""
    is_xhr = bool(headers and headers.get("Sec-Fetch-Mode") == "cors")
    default_headers = False if is_xhr else None
    try:
        resp = _session.get(
            url,
            params=params,
            headers=headers,
            timeout=timeout,
            default_headers=default_headers,
        )
        resp.raise_for_status()
        return resp.text
    except requests.errors.RequestsError as e:
        log.warning(f"GET text {url} failed: {e}")
        return None


def get_text_ephemeral(
    url: str,
    params: dict = None,
    headers: dict = None,
    timeout: int = REQUEST_TIMEOUT,
) -> str | None:
    """Stateless GET using a fresh Chrome session and empty cookie jar per call."""
    is_xhr = bool(headers and headers.get("Sec-Fetch-Mode") == "cors")
    default_headers = False if is_xhr else None
    try:
        with requests.Session(impersonate=_CHROME_IMPERSONATE, proxies=_proxies) as session:
            resp = session.get(
                url,
                params=params,
                headers=headers,
                timeout=timeout,
                default_headers=default_headers,
                discard_cookies=True,
            )
            resp.raise_for_status()
            return resp.text
    except requests.errors.RequestsError as e:
        log.warning(f"GET text {url} failed: {e}")
        return None
