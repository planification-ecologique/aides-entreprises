"""Client HTTP minimal pour l'API Linkup (search + fetch)."""

from __future__ import annotations

import json
import time
from typing import Any

import requests

LINKUP_SEARCH_URL = "https://api.linkup.so/v1/search"
LINKUP_FETCH_URL = "https://api.linkup.so/v1/fetch"


class LinkupError(RuntimeError):
    pass


class LinkupClient:
    def __init__(
        self,
        api_key: str,
        *,
        session: requests.Session | None = None,
        delay_seconds: float = 0.5,
        max_retries: int = 2,
    ) -> None:
        if not api_key.strip():
            raise LinkupError("LINKUP_API_KEY manquante")
        self._session = session or requests.Session()
        self._session.headers.update(
            {
                "Authorization": f"Bearer {api_key.strip()}",
                "Content-Type": "application/json",
            }
        )
        self._delay = delay_seconds
        self._max_retries = max_retries

    def _post(self, url: str, payload: dict[str, Any]) -> dict[str, Any]:
        last_exc: Exception | None = None
        for attempt in range(self._max_retries + 1):
            try:
                resp = self._session.post(url, json=payload, timeout=120)
                if resp.status_code == 429 and attempt < self._max_retries:
                    time.sleep(2 ** attempt)
                    continue
                if resp.status_code >= 400:
                    raise LinkupError(
                        f"Linkup {resp.status_code}: {resp.text[:400]}"
                    )
                data = resp.json()
                if self._delay > 0:
                    time.sleep(self._delay)
                return data if isinstance(data, dict) else {}
            except requests.RequestException as exc:
                last_exc = exc
                if attempt < self._max_retries:
                    time.sleep(2 ** attempt)
                    continue
                raise LinkupError(str(exc)) from exc
        raise LinkupError(str(last_exc or "échec Linkup"))

    def search_structured(
        self,
        query: str,
        schema: dict[str, Any],
        *,
        depth: str = "standard",
        include_domains: list[str] | None = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "q": query,
            "depth": depth,
            "outputType": "structured",
            "structuredOutputSchema": schema,
        }
        if include_domains:
            payload["includeDomains"] = include_domains[:100]
        data = self._post(LINKUP_SEARCH_URL, payload)
        # Réponse = objet structuré direct ou enveloppe selon version API.
        if all(k in data for k in schema.get("properties", {})):
            return data
        for key in ("data", "structured", "result", "answer"):
            nested = data.get(key)
            if isinstance(nested, dict) and nested:
                return nested
        return data

    def fetch_markdown(self, url: str, *, render_js: bool = False) -> str:
        payload: dict[str, Any] = {"url": url, "renderJs": render_js}
        data = self._post(LINKUP_FETCH_URL, payload)
        markdown = data.get("markdown") or data.get("content") or ""
        return str(markdown).strip()
