"""Tests for the pi_radio bluetooth-mode switch entity."""
from __future__ import annotations

from .conftest import MOCK_HOST, MOCK_PORT, register_default_mocks

BASE = f"http://{MOCK_HOST}:{MOCK_PORT}"


async def _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry):
    register_default_mocks(aioclient_mock, mock_state, mock_presets, mock_debug)
    mock_config_entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(mock_config_entry.entry_id)
    await hass.async_block_till_done()
    return hass.states.get("switch.pi_radio_bluetooth_mode")


async def test_off_when_internet_radio(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    mock_state["mode"] = "internet_radio"
    state = await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    assert state.state == "off"


async def test_on_when_bluetooth(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    mock_state["mode"] = "bluetooth"
    state = await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    assert state.state == "on"


async def test_turn_on_sets_bluetooth_mode(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    mock_state["mode"] = "internet_radio"
    await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    aioclient_mock.post(f"{BASE}/api/mode", json={"mode": "bluetooth"})
    await hass.services.async_call(
        "switch", "turn_on", {"entity_id": "switch.pi_radio_bluetooth_mode"}, blocking=True
    )
    assert aioclient_mock.mock_calls[-1][2] == {"mode": "bluetooth"}


async def test_turn_off_sets_internet_radio_mode(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    mock_state["mode"] = "bluetooth"
    await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    aioclient_mock.post(f"{BASE}/api/mode", json={"mode": "internet_radio"})
    await hass.services.async_call(
        "switch", "turn_off", {"entity_id": "switch.pi_radio_bluetooth_mode"}, blocking=True
    )
    assert aioclient_mock.mock_calls[-1][2] == {"mode": "internet_radio"}
