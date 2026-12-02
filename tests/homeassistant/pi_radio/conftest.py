"""Shared fixtures for pi_radio integration tests."""
from __future__ import annotations

import sys
from pathlib import Path

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry

# custom_components/ lives under homeassistant/, not the repo root — make it importable.
sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "homeassistant"))

from custom_components.pi_radio.const import DOMAIN  # noqa: E402

pytest_plugins = "pytest_homeassistant_custom_component"

MOCK_HOST = "radio.local"
MOCK_PORT = 4200


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    """Make custom_components importable in tests (HA fixture)."""
    yield


@pytest.fixture
def mock_state() -> dict:
    """Canonical /api/state payload."""
    return {
        "power": "power",
        "mode": "internet_radio",
        "volume": 50,
        "preset": 0,
        "pairing": False,
        "connected": False,
        "muted": False,
        "debugMode": False,
        "nowPlaying": {"title": "BBC Radio 1", "subtitle": "Now playing"},
    }


@pytest.fixture
def mock_presets() -> dict:
    """Canonical /api/preset payload — 5 fixed slots."""
    return {
        "internet_radio": [
            {"name": "BBC Radio 1", "value": "http://stream.example/bbc1"},
            {"name": "BBC Radio 2", "value": "http://stream.example/bbc2"},
            {"name": "", "value": ""},
            {"name": "", "value": ""},
            {"name": "", "value": ""},
        ]
    }


@pytest.fixture
def mock_debug() -> dict:
    """Canonical /api/debug payload."""
    return {
        "cpuTempC": 45.2,
        "cpuFreqMhz": 1000,
        "throttled": {
            "underVoltage": False,
            "frequencyCapped": False,
            "throttled": False,
            "softTempLimit": False,
        },
        "throttledSinceBoot": {
            "underVoltage": False,
            "frequencyCapped": False,
            "throttled": False,
            "softTempLimit": False,
        },
        "uptimeSeconds": 3600,
        "memory": {"totalMb": 512, "usedMb": 200, "freeMb": 312},
        "loadAverage": [0.1, 0.2, 0.1],
        "disk": {"totalMb": 8000, "usedMb": 2000, "freeMb": 6000},
        "wifi": {"ssid": "home", "signalPercent": 80, "dbm": -50, "ip": "192.168.1.50"},
        "audioDeviceDetected": True,
        "warningThresholdC": 80,
    }


@pytest.fixture
def mock_config_entry() -> MockConfigEntry:
    return MockConfigEntry(
        domain=DOMAIN,
        title="Pi Radio",
        data={"host": MOCK_HOST, "port": MOCK_PORT},
        unique_id=f"{MOCK_HOST}:{MOCK_PORT}",
    )


def register_default_mocks(aioclient_mock, mock_state, mock_presets, mock_debug) -> None:
    """Register the standard happy-path responses for all endpoints."""
    base = f"http://{MOCK_HOST}:{MOCK_PORT}"
    aioclient_mock.get(f"{base}/api/state", json=mock_state)
    aioclient_mock.get(f"{base}/api/preset", json=mock_presets)
    aioclient_mock.get(f"{base}/api/debug", json=mock_debug)
