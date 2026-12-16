"""LinkedIn source adapter (limited public guest search).

This adapter intentionally uses a small, conservative set of public job-search
requests and parses only visible search-card fields: title, company, location,
URL, and lightweight remote/job-type signals. It does not log in, does not open
job detail pages, and does not collect descriptions or recruiter/member data.
"""

from __future__ import annotations

import html
import logging
import os
import random
import re
import time
from typing import Callable
from urllib.parse import parse_qsl, urlencode, urljoin, urlsplit, urlunsplit

from models import Job

try:  # final project layout
    from sources.http_utils import HttpTextResult, fetch_text_ephemeral
except ModuleNotFoundError:  # local flat-file test layout
    from http_utils import HttpTextResult, fetch_text_ephemeral

log = logging.getLogger(__name__)

SEARCH_URL = "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search"
BASE_URL = "https://www.linkedin.com"

# Keep this intentionally small. LinkedIn is a high-risk/fragile source, so it
# should enrich WUZZUF rather than dominate the bot's runtime.
# f_TPR=r86400 => last 24 hours; sortBy=DD => newest first.
# The wider window reduces the chance of missing jobs when the cron runs every
# 6 hours. Deduplication in Postgres removes overlap.
# A 30-second delay between requests avoids LinkedIn rate-limit (429) bans.
DEFAULT_FRESHNESS_SECONDS = int(os.getenv("LINKEDIN_FRESHNESS_SECONDS", "86400"))
LINKEDIN_DEFAULT_PARAMS = {"f_TPR": f"r{DEFAULT_FRESHNESS_SECONDS}", "sortBy": "DD"}


def _fresh_params(**params: str) -> dict[str, str]:
    merged = dict(LINKEDIN_DEFAULT_PARAMS)
    merged.update(params)
    return merged


TARGET_COMPANIES = [
    "Siemens", "Capgemini", "Cisco", "Siemens Energy", "STMicroelectronics",
    "MediaTek", "Brightskies", "HCLTech", "Nawy", "Analog Devices",
    "InfiniLink", "Valeo", "Siemens Gamesa", "ISS INTERNATIONAL SpA",
    "Siemens Digital Industries Software", "Mixel-Egypt", "Si vision",
    "GlobalFoundries", "Si-Bits",
]

TARGET_LOCATIONS = [
    "Egypt",
    "Saudi Arabia",
    "United Arab Emirates",
    "United States",
]

LINKEDIN_SEARCHES: list[dict[str, str]] = [
    _fresh_params(keywords=company, location=loc)
    for company in TARGET_COMPANIES
    for loc in TARGET_LOCATIONS
] + [
    _fresh_params(keywords=role, location=loc)
    for role in [
        "software developer",
        "software engineer",
        "frontend developer",
        "backend developer",
        "embedded systems",
        "data analyst",
        "QA engineer",
        "devops engineer",
    ]
    for loc in TARGET_LOCATIONS
] + [
    _fresh_params(keywords="software developer", f_WT="2"),
    _fresh_params(keywords="data analyst", f_WT="2"),
]

TARGET_MAX_JOBS_PER_RUN = int(os.getenv("LINKEDIN_MAX_JOBS_PER_RUN", "35"))

DEFAULT_REQUEST_DELAY_SECONDS = float(os.getenv("LINKEDIN_REQUEST_DELAY", "30"))
DEFAULT_MAX_PAGES_PER_SEARCH = int(os.getenv("LINKEDIN_MAX_PAGES_PER_SEARCH", "1"))
DEFAULT_MAX_RETRIES = int(os.getenv("LINKEDIN_MAX_RETRIES", "2"))
DEFAULT_BACKOFF_BASE_SECONDS = float(os.getenv("LINKEDIN_BACKOFF_BASE", "25"))
DEFAULT_MAX_CONSECUTIVE_FAILURES = int(os.getenv("LINKEDIN_MAX_CONSECUTIVE_FAILURES", "3"))
_RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}
PAGE_SIZE = 25

CARD_RE = re.compile(
    r"<li\b[^>]*>(?P<card>.*?)</li>",
    re.IGNORECASE | re.DOTALL,
)
TITLE_RE = re.compile(
    r'class=["\'][^"\']*base-search-card__title[^"\']*["\'][^>]*>(?P<title>.*?)</(?:h3|a|span|div)>',
    re.IGNORECASE | re.DOTALL,
)
COMPANY_RE = re.compile(
    r'class=["\'][^"\']*base-search-card__subtitle[^"\']*["\'][^>]*>(?P<company>.*?)</(?:h4|a|span|div)>',
    re.IGNORECASE | re.DOTALL,
)
LOCATION_RE = re.compile(
    r'class=["\'][^"\']*job-search-card__location[^"\']*["\'][^>]*>(?P<location>.*?)</span>',
    re.IGNORECASE | re.DOTALL,
)
URL_RE = re.compile(
    r'href=["\'](?P<url>https?://[^"\']*linkedin\.com/jobs/view/[^"\']+|/jobs/view/[^"\']+)["\']',
    re.IGNORECASE,
)
JOB_ID_RE = re.compile(r"/jobs/view/(?:[^/?#]*-)?(?P<id>\d+)(?:[/?#]|$)", re.IGNORECASE)
TAG_TEXT_PATTERNS = (
    "Full-time",
    "Part-time",
    "Contract",
    "Temporary",
    "Internship",
    "Volunteer",
    "Remote",
    "Hybrid",
    "On-site",
)
REMOTE_MARKERS = ("remote", "work from home", "wfh", "anywhere", "worldwide")
CLOSED_JOB_MARKERS = (
    "no longer accepting applications",
    "this job is no longer accepting applications",
    "job is no longer available",
    "no longer available",
    "expired",
    "closed",
)


def _jittered_delay(base_delay: float) -> float:
    """Return base_delay with ±25% uniform random jitter (0 stays 0 for tests)."""
    if base_delay <= 0:
        return 0.0
    return base_delay * random.uniform(0.75, 1.25)


def _compute_backoff_seconds(
    attempt: int,
    base_seconds: float,
    retry_after: float | None = None,
) -> float:
    """Exponential backoff with random jitter, honoring Retry-After when larger."""
    if base_seconds <= 0:
        return 0.0
    exp_delay = base_seconds * (2 ** attempt)
    jitter = random.uniform(0.0, min(15.0, 5.0 * (attempt + 1)))
    computed = exp_delay + jitter
    if retry_after is not None:
        return max(computed, retry_after)
    return computed


def fetch_linkedin(
    searches: list[dict[str, str]] | None = None,
    max_pages_per_search: int = DEFAULT_MAX_PAGES_PER_SEARCH,
    request_delay: float = DEFAULT_REQUEST_DELAY_SECONDS,
    http_getter: Callable[..., str | None] | None = None,
    max_retries: int = DEFAULT_MAX_RETRIES,
    backoff_base: float = DEFAULT_BACKOFF_BASE_SECONDS,
    max_consecutive_failures: int = DEFAULT_MAX_CONSECUTIVE_FAILURES,
    sleep_fn: Callable[[float], None] = time.sleep,
) -> list[Job]:
    """Fetch a limited set of public LinkedIn guest job-search result cards.

    Args:
        searches: Optional search override for tests/targeted runs.
        max_pages_per_search: Number of result pages to request per search.
        request_delay: Base delay between requests (jittered ±25%); set 0 in tests.
        http_getter: Injectable getter for tests. Defaults to status-aware ephemeral Chrome fetch.
        max_retries: Retries per failed page request on 429/5xx/network error.
        backoff_base: Base seconds for exponential retry backoff.
        max_consecutive_failures: Consecutive failed searches before tripping circuit breaker.
        sleep_fn: Injectable sleep function for fast deterministic tests.
    """
    if max_pages_per_search < 1:
        raise ValueError("max_pages_per_search must be >= 1")
    if request_delay < 0:
        raise ValueError("request_delay must be >= 0")

    effective_backoff_base = 0.0 if request_delay == 0 and backoff_base == DEFAULT_BACKOFF_BASE_SECONDS else backoff_base
    selected_searches = list(searches or LINKEDIN_SEARCHES)
    random.shuffle(selected_searches)
    header_variants = list(_CHROME_HEADERS_POOL)
    random.shuffle(header_variants)
    jobs: list[Job] = []
    seen_urls: set[str] = set()
    pages_requested = 0
    header_cursor = 0
    consecutive_failures = 0

    for base_params in selected_searches:
        if len(jobs) >= TARGET_MAX_JOBS_PER_RUN:
            log.info(
                "Reached target job limit (%d), stopping further LinkedIn searches.",
                TARGET_MAX_JOBS_PER_RUN,
            )
            break

        for page_idx in range(max_pages_per_search):
            params = dict(base_params)
            params["start"] = str(page_idx * PAGE_SIZE)
            pages_requested += 1

            page_html: str | None = None
            for attempt in range(max_retries + 1):
                req_headers = header_variants[header_cursor % len(header_variants)]
                header_cursor += 1

                if http_getter is not None:
                    raw = http_getter(SEARCH_URL, params=params, headers=req_headers)
                    result = HttpTextResult(
                        text=raw if raw else None,
                        status_code=200 if raw else 429,
                    )
                else:
                    result = fetch_text_ephemeral(SEARCH_URL, params=params, headers=req_headers)

                if result.text is not None:
                    page_html = result.text
                    break

                can_retry = (
                    attempt < max_retries
                    and (result.status_code is None or result.status_code in _RETRYABLE_STATUS_CODES)
                )
                if not can_retry:
                    break

                wait_s = _compute_backoff_seconds(attempt, effective_backoff_base, result.retry_after)
                log.warning(
                    "LinkedIn: transient error (status=%s) for %s — retrying (%d/%d) after %.1fs",
                    result.status_code or "network",
                    _safe_params_for_log(params),
                    attempt + 1,
                    max_retries,
                    wait_s,
                )
                if wait_s > 0:
                    sleep_fn(wait_s)

            if page_html is None:
                consecutive_failures += 1
                log.warning(
                    "LinkedIn: search failed after %d retries for %s (consecutive failures: %d/%d)",
                    max_retries,
                    _safe_params_for_log(params),
                    consecutive_failures,
                    max_consecutive_failures,
                )
                if consecutive_failures >= max_consecutive_failures:
                    log.warning(
                        "LinkedIn: circuit breaker tripped after %d consecutive failed searches — stopping to avoid rate-limit.",
                        consecutive_failures,
                    )
                    return jobs
                if request_delay > 0:
                    sleep_fn(_jittered_delay(request_delay))
                break

            consecutive_failures = 0
            parsed = parse_linkedin_html(page_html, search_params=params, max_age_seconds=DEFAULT_FRESHNESS_SECONDS)
            for job in parsed:
                normalized_url = canonicalize_linkedin_url(job.url)
                if normalized_url in seen_urls:
                    continue
                seen_urls.add(normalized_url)
                jobs.append(job)

            if request_delay > 0:
                sleep_fn(_jittered_delay(request_delay))
            if not parsed:
                break

    log.info("LinkedIn: fetched %s jobs from %s page requests.", len(jobs), pages_requested)
    return jobs


def parse_linkedin_html(
    page_html: str,
    search_params: dict[str, str] | None = None,
    max_age_seconds: int | None = None,
) -> list[Job]:
    """Parse visible LinkedIn guest search cards into Job objects.

    max_age_seconds is a defensive local freshness guard when the visible card
    contains a relative posting age such as "15 minutes ago" or "2 hours ago".
    Cards without visible age are kept because LinkedIn guest fragments do not
    always include this text; server-side f_TPR remains the primary freshness filter.
    """
    if not page_html:
        return []

    params = search_params or {}
    cards = _extract_cards(page_html)
    jobs: list[Job] = []
    seen_urls: set[str] = set()

    for card in cards:
        if _is_closed_or_inactive_card(card):
            continue
        if max_age_seconds is not None and _card_is_older_than(card, max_age_seconds):
            continue

        title = _clean(_match_group(TITLE_RE, card, "title"))
        raw_url = html.unescape(_match_group(URL_RE, card, "url"))
        if not title or not raw_url:
            continue

        url = canonicalize_linkedin_url(urljoin(BASE_URL, raw_url))
        if url in seen_urls:
            continue
        seen_urls.add(url)

        company = _clean(_match_group(COMPANY_RE, card, "company"))
        location = _clean(_match_group(LOCATION_RE, card, "location")) or params.get("location", "Remote")
        is_remote = params.get("f_WT") == "2" or _contains_remote_signal(f"{title} {location} {card}")
        job_type = _extract_job_type(card)
        tags = _extract_tags(card, job_type=job_type, is_remote=is_remote)

        job = Job(
            title=title,
            company=company,
            location=location,
            url=url,
            source="linkedin",
            salary="",
            job_type=job_type,
            tags=tags,
            is_remote=is_remote,
        )
        setattr(job, "source_job_id", extract_linkedin_job_id(url))
        jobs.append(job)

    return jobs


def _extract_cards(page_html: str) -> list[str]:
    cards = [m.group("card") for m in CARD_RE.finditer(page_html)]
    if cards:
        return cards
    # Fallback for compact fragments returned by LinkedIn when <li> wrappers change.
    return re.findall(
        r'(<div\b[^>]*class=["\'][^"\']*base-card[^"\']*["\'][\s\S]*?</div>\s*</div>\s*</div>)',
        page_html,
        re.IGNORECASE,
    )


def _match_group(pattern: re.Pattern[str], text: str, group: str) -> str:
    match = pattern.search(text)
    return match.group(group) if match else ""


def _extract_job_type(card_html: str) -> str:
    text = _clean(card_html)
    found: list[str] = []
    for pattern in TAG_TEXT_PATTERNS:
        if pattern.lower() in text.lower() and pattern not in found:
            found.append(pattern)
    return " | ".join(found[:3])


def _extract_tags(card_html: str, job_type: str = "", is_remote: bool = False) -> list[str]:
    tags: list[str] = []
    if job_type:
        tags.extend(part.strip() for part in job_type.split("|") if part.strip())
    if is_remote and "Remote" not in tags:
        tags.append("Remote")
    return tags[:8]


def _contains_remote_signal(text: str) -> bool:
    low = text.lower()
    return any(marker in low for marker in REMOTE_MARKERS)



def _is_closed_or_inactive_card(card_html: str) -> bool:
    text = _clean(card_html).lower()
    return any(marker in text for marker in CLOSED_JOB_MARKERS)


def _card_is_older_than(card_html: str, max_age_seconds: int) -> bool:
    age_seconds = _extract_relative_age_seconds(card_html)
    return age_seconds is not None and age_seconds > max_age_seconds


def _extract_relative_age_seconds(card_html: str) -> int | None:
    text = _clean(card_html).lower()
    if "just now" in text or "moments ago" in text:
        return 0

    patterns = [
        (r"(\d+)\s*(?:minute|minutes|min|mins)\s+ago", 60),
        (r"(\d+)\s*(?:hour|hours|hr|hrs)\s+ago", 3600),
        (r"(\d+)\s*(?:day|days)\s+ago", 86400),
        (r"(\d+)\s*(?:week|weeks)\s+ago", 604800),
    ]
    for pattern, multiplier in patterns:
        match = re.search(pattern, text)
        if match:
            return int(match.group(1)) * multiplier
    return None


def canonicalize_linkedin_url(url: str) -> str:
    """Return a mobile-friendly canonical LinkedIn job URL.

    LinkedIn guest cards may return locale/subdomain URLs such as
    eg.linkedin.com/jobs/view/backend-developer-at-x-1234567890?trk=...
    Telegram/mobile app handoff is more reliable with the plain universal-link
    shape: https://www.linkedin.com/jobs/view/<job_id>
    """
    if not url:
        return ""

    split = urlsplit(html.unescape(url.strip()))
    path = split.path.rstrip("/") or split.path
    job_id = extract_linkedin_job_id(path) or extract_linkedin_job_id(url)

    if job_id and "linkedin.com" in split.netloc.lower():
        return f"https://www.linkedin.com/jobs/view/{job_id}"

    # Fallback for unexpected LinkedIn job URLs where the numeric id is absent.
    # Strip volatile params/fragments and normalize any locale host (eg.linkedin.com,
    # sa.linkedin.com, www.linkedin.com) to www.linkedin.com.
    scheme = "https"
    netloc = "www.linkedin.com" if "linkedin.com" in split.netloc.lower() else split.netloc.lower()
    kept_query_pairs = []
    for key, value in parse_qsl(split.query, keep_blank_values=True):
        key_l = key.lower()
        if key_l.startswith("utm_") or key_l in {"refid", "trk", "ref", "trackingid", "position", "pagenum"}:
            continue
        kept_query_pairs.append((key, value))

    return urlunsplit((scheme, netloc, path, urlencode(kept_query_pairs, doseq=True), ""))


def extract_linkedin_job_id(url: str) -> str:
    match = JOB_ID_RE.search(url or "")
    return match.group("id") if match else ""


def _safe_params_for_log(params: dict[str, str]) -> dict[str, str]:
    """Return non-secret params; LinkedIn guest search has no secrets but keep helper explicit."""
    return {k: v for k, v in params.items() if k.lower() not in {"token", "key", "secret"}}


_COMMON_CHROME_XHR_HEADERS = {
    "sec-ch-ua": '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
    "sec-ch-ua-mobile": "?0",
    "Accept": "*/*",
    "Sec-Fetch-Site": "same-origin",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Dest": "empty",
    "Referer": "https://www.linkedin.com/jobs/search/",
    "Accept-Encoding": "gzip, deflate, br, zstd",
    "Accept-Language": "en-US,en;q=0.9",
}

_CHROME_HEADERS_POOL: tuple[dict[str, str], ...] = (
    {
        **_COMMON_CHROME_XHR_HEADERS,
        "sec-ch-ua-platform": '"macOS"',
        "User-Agent": (
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/124.0.0.0 Safari/537.36"
        ),
    },
    {
        **_COMMON_CHROME_XHR_HEADERS,
        "sec-ch-ua-platform": '"Windows"',
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/124.0.0.0 Safari/537.36"
        ),
    },
    {
        **_COMMON_CHROME_XHR_HEADERS,
        "sec-ch-ua-platform": '"Linux"',
        "User-Agent": (
            "Mozilla/5.0 (X11; Linux x86_64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/124.0.0.0 Safari/537.36"
        ),
    },
)


def _headers() -> dict[str, str]:
    return dict(_CHROME_HEADERS_POOL[0])


def _clean(text: object) -> str:
    if text is None:
        return ""
    value = html.unescape(str(text))
    value = re.sub(r"<[^>]+>", " ", value)
    value = re.sub(r"\s+", " ", value)
    return value.strip(" \n\t-")
