"""Tests for PiRadioApiClient — pure aiohttp mocking, no HA needed."""
from __future__ import annotations

import aiohttp
import pytest
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from custom_components.pi_radio.api import (
    PiRadioApiClient,
    PiRadioConnectionError,
    PiRadioResponseError,
)

BASE = "http://radio.local:4200"


def _client(hass) -> PiRadioApiClient:
    return PiRadioApiClient(async_get_clientsession(hass), "radio.local", 4200)


async def test_get_state(hass, aioclient_mock):
    aioclient_mock.get(f"{BASE}/api/state", json={"power": "power", "mode": "internet_radio"})
    result = await _client(hass).get_state()
    assert result == {"power": "power", "mode": "internet_radio"}


async def test_set_volume_sends_correct_body(hass, aioclient_mock):
    aioclient_mock.post(f"{BASE}/api/volume", json={"volume": 30})
    result = await _client(hass).set_volume(30)
    assert result == {"volume": 30}
    assert aioclient_mock.mock_calls[0][2] == {"volume": 30}


async def test_non_2xx_plain_text_error_raises_response_error(hass, aioclient_mock):
    aioclient_mock.post(f"{BASE}/api/power", text="bad power value", status=400)
    with pytest.raises(PiRadioResponseError, match="bad power value"):
        await _client(hass).set_power("bogus")


async def test_empty_error_body_does_not_crash(hass, aioclient_mock):
    aioclient_mock.post(f"{BASE}/api/power", text="", status=500)
    with pytest.raises(PiRadioResponseError, match="empty body"):
        await _client(hass).set_power("power")


async def test_connection_error_raises_connection_error(hass, aioclient_mock):
    aioclient_mock.get(f"{BASE}/api/state", exc=aiohttp.ClientConnectionError())
    with pytest.raises(PiRadioConnectionError):
        await _client(hass).get_state()


async def test_malformed_success_body_raises_response_error(hass, aioclient_mock):
    aioclient_mock.get(f"{BASE}/api/state", text="not json at all")
    with pytest.raises(PiRadioResponseError, match="non-JSON"):
        await _client(hass).get_state()
