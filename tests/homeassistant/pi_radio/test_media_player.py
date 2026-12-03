"""Tests for the pi_radio media_player entity."""
from __future__ import annotations

from homeassistant.components.media_player import MediaPlayerEntityFeature, MediaPlayerState

from .conftest import MOCK_HOST, MOCK_PORT, register_default_mocks

BASE = f"http://{MOCK_HOST}:{MOCK_PORT}"


async def _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry):
    register_default_mocks(aioclient_mock, mock_state, mock_presets, mock_debug)
    mock_config_entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(mock_config_entry.entry_id)
    await hass.async_block_till_done()
    return hass.states.get("media_player.pi_radio")


async def test_power_maps_to_on(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry):
    state = await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    assert state.state == MediaPlayerState.ON


async def test_idle_maps_to_off(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry):
    mock_state["power"] = "idle"
    state = await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    assert state.state == MediaPlayerState.OFF


async def test_volume_round_trip(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry):
    mock_state["volume"] = 50
    state = await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    assert state.attributes["volume_level"] == 0.5

    aioclient_mock.post(f"{BASE}/api/volume", json={"volume": 73})
    await hass.services.async_call(
        "media_player",
        "volume_set",
        {"entity_id": "media_player.pi_radio", "volume_level": 0.73},
        blocking=True,
    )
    assert aioclient_mock.mock_calls[-1][2] == {"volume": 73}


async def test_mute_reflects_state(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry):
    mock_state["muted"] = True
    state = await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    assert state.attributes["is_volume_muted"] is True


async def test_source_reflects_mode(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry):
    mock_state["mode"] = "bluetooth"
    state = await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    assert state.attributes["source"] == "Bluetooth"

    aioclient_mock.post(f"{BASE}/api/mode", json={"mode": "internet_radio"})
    await hass.services.async_call(
        "media_player",
        "select_source",
        {"entity_id": "media_player.pi_radio", "source": "Internet Radio"},
        blocking=True,
    )
    assert aioclient_mock.mock_calls[-1][2] == {"mode": "internet_radio"}


async def test_now_playing_missing_keys_does_not_crash(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    mock_state["nowPlaying"] = {}
    state = await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    assert state.attributes.get("media_title") is None
    assert state.attributes.get("media_artist") is None


async def test_supported_features_exclude_play_pause_stop(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    state = await _setup(hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry)
    features = state.attributes["supported_features"]
    for excluded in (
        MediaPlayerEntityFeature.PLAY,
        MediaPlayerEntityFeature.PAUSE,
        MediaPlayerEntityFeature.STOP,
    ):
        assert not features & excluded
