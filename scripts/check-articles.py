#!/usr/bin/env python3
"""Fail if a blog page is missing the homepage call button, quote form,
chat widget, or PostHog snippet, or if those pieces drift from the homepage."""

from __future__ import annotations

import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
INDEX = ROOT / "index.html"
TRACKING = ROOT / "js" / "hillcountry-tracking.js"
LEADS = ROOT / "js" / "leads.js"
BLOG = ROOT / "blog"

PHONE_TEL = "tel:+18303077334"
PHONE_DISPLAY = "+1 (830) 307-7334"
PHONE_555 = re.compile(
    r"(?:\(\s*555\s*\)|555\s*-\s*0|\b555\s*[-\.]\s*\d{3,4}\b|\b\d{3}\s*[-\.\)]\s*555\s*[-\.]\s*\d{4}\b)",
    re.IGNORECASE,
)
PLACEHOLDER_TOKENS = ("YOUR_FORM_ID", "REPLACE_WITH", "formspree")


class FormParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.forms: list[dict] = []
        self.current: dict | None = None
        self.depth = 0
        self.select_options: list[tuple[str, str]] | None = None
        self.option: dict | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        data = {key: value if value is not None else "" for key, value in attrs}
        classes = set(data.get("class", "").split())
        if tag == "form" and "lead-form" in classes:
            self.current = {
                "action": data.get("action", ""),
                "method": data.get("method", ""),
                "controls": [],
            }
            self.forms.append(self.current)
            self.depth = 1
            return
        if self.current is None:
            return
        self.depth += 1
        if tag == "input":
            self.current["controls"].append(
                ("input", data.get("name", ""), data.get("type", "text"), "required" in data)
            )
        elif tag == "textarea":
            self.current["controls"].append(("textarea", data.get("name", ""), "required" in data))
        elif tag == "select":
            self.select_options = []
            self.current["controls"].append(
                ("select", data.get("name", ""), "required" in data, self.select_options)
            )
        elif tag == "option" and self.select_options is not None:
            self.option = {"value": data.get("value", ""), "text": ""}
            self.select_options.append((self.option["value"], ""))
        elif tag == "button":
            self.current["controls"].append(("button", data.get("type", ""), data.get("class", "")))

    def handle_endtag(self, tag: str) -> None:
        if self.current is None:
            return
        if tag == "option":
            self.option = None
        if tag == "select":
            self.select_options = None
        if tag == "form" and self.depth > 0:
            self.current = None
            self.depth = 0
            return
        if self.depth > 0:
            self.depth -= 1

    def handle_data(self, data: str) -> None:
        if self.option is not None and self.select_options is not None:
            value, text = self.select_options[-1]
            self.select_options[-1] = (value, text + data)


def retell_attrs(html: str) -> dict[str, str]:
    match = re.search(r'<script\s+id="retell-widget"(.*?)</script>', html, re.S)
    if not match:
        return {}
    attrs = dict(re.findall(r'([\w:-]+)="([^"]*)"', match.group(1)))
    attrs["id"] = "retell-widget"
    return attrs


def posthog_parts(html: str) -> tuple[str, str]:
    snippet = ""
    for raw in html.splitlines():
        if raw.strip().startswith("!function(t,e)"):
            snippet = raw.strip()
            break
    init = ""
    match = re.search(r"posthog\.init\(\s*'[^']+'\s*,\s*\{.*?\}\s*\)\s*;", html, re.S)
    if match:
        init = match.group(0).strip()
    return snippet, init


def form_signature(html: str) -> list[dict]:
    parser = FormParser()
    parser.feed(html)
    return parser.forms


def check_tracking(homepage: str, problems: list[str]) -> None:
    if not TRACKING.is_file():
        problems.append("js/hillcountry-tracking.js is missing")
        return
    tracking = TRACKING.read_text(encoding="utf-8")
    attrs = retell_attrs(homepage)
    if not attrs:
        problems.append("homepage is missing the Retell chat widget")
        return
    for name, value in attrs.items():
        if name == "id":
            if 'script.id = "retell-widget"' not in tracking and "retell-widget" not in tracking:
                problems.append("tracking file dropped the Retell widget id")
            continue
        if value not in tracking:
            problems.append(f"tracking file drifted from homepage Retell {name}")
    snippet, init = posthog_parts(homepage)
    if not snippet or not init:
        problems.append("homepage PostHog snippet could not be read")
        return
    if snippet not in tracking:
        problems.append("tracking file PostHog snippet does not match the homepage")
    if init not in tracking:
        problems.append("tracking file PostHog init does not match the homepage")
    if "phc_" not in init:
        problems.append("homepage PostHog init is missing a project key")


def check_leads(problems: list[str]) -> None:
    text = LEADS.read_text(encoding="utf-8")
    expected = {
        'var API_URL = "https://www.tradedeskpro.com/api/leads"': "TradeDeskPro endpoint",
        'var PROFILE_ID = "63e7470e-fe1e-4367-aae0-56d0d6392d78"': "TradeDeskPro profile",
        'var SOURCE = "hillcountryhvacrepair.com"': "site source tag",
        'var PHONE_DISPLAY = "+1 (830) 307-7334"': "homepage phone",
    }
    for needle, label in expected.items():
        if needle not in text:
            problems.append(f"js/leads.js no longer has the homepage {label}")


def check_page(path: Path, homepage_forms: list[dict], problems: list[str]) -> None:
    text = path.read_text(encoding="utf-8")
    label = str(path.relative_to(ROOT))
    if PHONE_555.search(text):
        problems.append(f"{label} contains a 555 phone number")
    lowered = text.lower()
    for token in PLACEHOLDER_TOKENS:
        if token.lower() in lowered:
            problems.append(f"{label} contains placeholder form endpoint {token}")
    if PHONE_TEL not in text:
        problems.append(f"{label} is missing the homepage call link {PHONE_TEL}")
    if PHONE_DISPLAY not in text:
        problems.append(f"{label} is missing the homepage phone {PHONE_DISPLAY}")
    other_tels = sorted(set(re.findall(r'href="tel:[^"]+"', text)) - {f'href="{PHONE_TEL}"'})
    if other_tels:
        problems.append(f"{label} has a different phone link: {other_tels[0]}")
    if 'class="article-callbar"' not in text:
        problems.append(f"{label} is missing the call bar")
    if 'href="/css/article-lead.css"' not in text:
        problems.append(f"{label} is missing article-lead.css")
    if 'src="/js/hillcountry-tracking.js"' not in text:
        problems.append(f"{label} is missing the homepage chat and PostHog loader")
    if 'src="/js/leads.js"' not in text:
        problems.append(f"{label} is missing js/leads.js")
    forms = form_signature(text)
    if len(forms) != 1:
        problems.append(f"{label} should have one quote form, found {len(forms)}")
        return
    if len(homepage_forms) != 1:
        problems.append("homepage should have one quote form")
        return
    home = homepage_forms[0]
    page = forms[0]
    if page["action"]:
        problems.append(f"{label} quote form has an action; it must post through js/leads.js")
    if page["method"].lower() != "post":
        problems.append(f"{label} quote form should use method post")
    if page["controls"] != home["controls"]:
        problems.append(f"{label} quote form fields do not match the homepage form")
    if 'id="form-success"' not in text or 'id="form-error"' not in text:
        problems.append(f"{label} quote form is missing the homepage success and error messages")


def main() -> int:
    homepage = INDEX.read_text(encoding="utf-8")
    problems: list[str] = []
    check_tracking(homepage, problems)
    check_leads(problems)
    homepage_forms = form_signature(homepage)
    pages = sorted(BLOG.glob("*.html"))
    if not pages:
        problems.append("blog/ has no HTML pages")
    for path in pages:
        check_page(path, homepage_forms, problems)
    if problems:
        print("Article lead guard failed:")
        for item in problems:
            print(f"  - {item}")
        return 1
    print(f"Article lead guard passed ({len(pages)} blog pages).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
