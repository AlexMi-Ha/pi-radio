"""Tests for pi_radio binary_sensor and sensor entities."""
from __future__ import annotations

from homeassistant.helpers import entity_registry as er

from .conftest import register_default_mocks


async def _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry):
    register_default_mocks(aioclient_mock, mock_state, mock_presets, mock_debug)
    mock_config_entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(mock_config_entry.entry_id)
    await hass.async_block_till_done()


async def test_bluetooth_connected_reflects_flag(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    mock_state["connected"] = True
    await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    state = hass.states.get("binary_sensor.pi_radio_bluetooth_connected")
    assert state.state == "on"


async def test_bluetooth_pairing_reflects_flag(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    mock_state["pairing"] = True
    await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    state = hass.states.get("binary_sensor.pi_radio_bluetooth_pairing")
    assert state.state == "on"


async def test_cpu_temperature_enabled_by_default(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    mock_debug["cpuTempC"] = 52.3
    await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    state = hass.states.get("sensor.pi_radio_cpu_temperature")
    assert state is not None
    assert float(state.state) == 52.3


async def test_now_playing_reflects_state(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    mock_state["nowPlaying"] = {"title": "BBC Radio 1", "subtitle": "Now playing", "loading": False}
    await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    state = hass.states.get("sensor.pi_radio_now_playing")
    assert state.state == "BBC Radio 1"
    assert state.attributes["subtitle"] == "Now playing"
    assert state.attributes["loading"] is False


async def test_now_playing_missing_keys_does_not_crash(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    mock_state["nowPlaying"] = {}
    await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    state = hass.states.get("sensor.pi_radio_now_playing")
    assert state.state in ("unknown", None, "")
    assert state.attributes["subtitle"] is None


async def test_wifi_signal_absent_does_not_crash(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    mock_debug["wifi"] = {}
    await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    entity_registry = er.async_get(hass)
    entry = entity_registry.async_get("sensor.pi_radio_wifi_signal")
    # Entity exists but is disabled by default (diagnostic); just confirm setup didn't crash.
    assert entry is not None
    assert entry.disabled
