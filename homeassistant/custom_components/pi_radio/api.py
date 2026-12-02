"""Thin async HTTP client wrapping the pi-radio REST API."""
from __future__ import annotations

import asyncio
import json
from typing import Any

import aiohttp


class PiRadioApiError(Exception):
    """Base error for any problem talking to the pi-radio device."""


class PiRadioConnectionError(PiRadioApiError):
    """The device could not be reached at all (network/timeout)."""


class PiRadioResponseError(PiRadioApiError):
    """The device was reached but responded with an error or malformed body."""


class PiRadioApiClient:
    """Wraps the pi-radio firmware's /api/* endpoints."""

    def __init__(self, session: aiohttp.ClientSession, host: str, port: int) -> None:
        self._session = session
        self._host = host
        self._port = port

    def _url(self, path: str) -> str:
        return f"http://{self._host}:{self._port}{path}"

    async def _request(
        self, method: str, path: str, json_body: dict[str, Any] | None = None
    ) -> Any:
        try:
            async with self._session.request(
                method,
                self._url(path),
                json=json_body,
                timeout=aiohttp.ClientTimeout(total=10),
            ) as resp:
                text = await resp.text()
                if resp.status >= 400:
                    raise PiRadioResponseError(
                        f"{method} {path} -> {resp.status}: {text or '(empty body)'}"
                    )
                if not text:
                    return None
                try:
                    return json.loads(text)
                except json.JSONDecodeError as err:
                    raise PiRadioResponseError(
                        f"{method} {path}: non-JSON success response: {text[:200]}"
                    ) from err
        except asyncio.TimeoutError as err:
            raise PiRadioConnectionError(f"{method} {path}: timeout") from err
        except aiohttp.ClientConnectionError as err:
            raise PiRadioConnectionError(f"{method} {path}: connection error") from err
        except aiohttp.ClientError as err:
            raise PiRadioResponseError(f"{method} {path}: {err}") from err

    async def get_state(self) -> dict[str, Any]:
        return await self._request("GET", "/api/state")

    async def get_debug(self) -> dict[str, Any]:
        return await self._request("GET", "/api/debug")

    async def set_power(self, power: str) -> dict[str, Any]:
        return await self._request("POST", "/api/power", {"power": power})

    async def set_mode(self, mode: str) -> dict[str, Any]:
        return await self._request("POST", "/api/mode", {"mode": mode})

    async def set_volume(self, volume: int) -> dict[str, Any]:
        return await self._request("POST", "/api/volume", {"volume": volume})

    async def set_mute(self, muted: bool) -> dict[str, Any]:
        return await self._request("POST", "/api/mute", {"muted": muted})

    async def set_preset(self, preset: int) -> dict[str, Any]:
        return await self._request("POST", "/api/preset", {"preset": preset})

    async def get_presets(self) -> dict[str, Any]:
        return await self._request("GET", "/api/preset")
