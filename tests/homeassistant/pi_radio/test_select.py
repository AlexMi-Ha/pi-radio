"""Tests for the pi_radio preset select entity."""
from __future__ import annotations

from .conftest import MOCK_HOST, MOCK_PORT, register_default_mocks

BASE = f"http://{MOCK_HOST}:{MOCK_PORT}"


async def _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry):
    register_default_mocks(aioclient_mock, mock_state, mock_presets, mock_debug)
    mock_config_entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(mock_config_entry.entry_id)
    await hass.async_block_till_done()
    return hass.states.get("select.pi_radio_preset")


async def test_options_reflect_presets(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry):
    state = await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    assert state.attributes["options"] == ["BBC Radio 1", "BBC Radio 2", "", "", ""]


async def test_current_option_reflects_preset_index(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    mock_state["preset"] = 1
    state = await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    assert state.state == "BBC Radio 2"


async def test_unavailable_outside_internet_radio_mode(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    mock_state["mode"] = "bluetooth"
    state = await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    assert state.state == "unavailable"


async def test_select_option_resolves_name_to_index(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    aioclient_mock.post(f"{BASE}/api/preset", json={"preset": 1})
    await hass.services.async_call(
        "select",
        "select_option",
        {"entity_id": "select.pi_radio_preset", "option": "BBC Radio 2"},
        blocking=True,
    )
    assert aioclient_mock.mock_calls[-1][2] == {"preset": 1}


async def test_select_option_picks_first_match_on_duplicate_names(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    mock_presets["internet_radio"][3]["name"] = "BBC Radio 1"
    await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    aioclient_mock.post(f"{BASE}/api/preset", json={"preset": 0})
    await hass.services.async_call(
        "select",
        "select_option",
        {"entity_id": "select.pi_radio_preset", "option": "BBC Radio 1"},
        blocking=True,
    )
    assert aioclient_mock.mock_calls[-1][2] == {"preset": 0}
