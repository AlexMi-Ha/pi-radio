"""Tests for the pi_radio coordinators, via full entry setup."""
from __future__ import annotations

import aiohttp
from homeassistant.config_entries import ConfigEntryState

from custom_components.pi_radio.const import DOMAIN

from .conftest import MOCK_HOST, MOCK_PORT, register_default_mocks

BASE = f"http://{MOCK_HOST}:{MOCK_PORT}"


async def test_first_refresh_failure_sets_entry_not_ready(hass, aioclient_mock, mock_config_entry):
    aioclient_mock.get(f"{BASE}/api/state", exc=aiohttp.ClientConnectionError())
    mock_config_entry.add_to_hass(hass)

    assert not await hass.config_entries.async_setup(mock_config_entry.entry_id)
    await hass.async_block_till_done()
    assert mock_config_entry.state == ConfigEntryState.SETUP_RETRY


async def test_successful_refresh_populates_data(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    register_default_mocks(aioclient_mock, mock_state, mock_presets, mock_debug)
    mock_config_entry.add_to_hass(hass)

    assert await hass.config_entries.async_setup(mock_config_entry.entry_id)
    await hass.async_block_till_done()

    runtime_data = mock_config_entry.runtime_data
    assert runtime_data.state_coordinator.data.state == mock_state
    assert runtime_data.state_coordinator.data.presets == mock_presets
    assert runtime_data.debug_coordinator.data == mock_debug


async def test_later_failure_marks_unavailable_without_unloading_entry(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    register_default_mocks(aioclient_mock, mock_state, mock_presets, mock_debug)
    mock_config_entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(mock_config_entry.entry_id)
    await hass.async_block_till_done()

    runtime_data = mock_config_entry.runtime_data
    aioclient_mock.clear_requests()
    aioclient_mock.get(f"{BASE}/api/state", exc=aiohttp.ClientConnectionError())
    aioclient_mock.get(f"{BASE}/api/preset", json=mock_presets)

    await runtime_data.state_coordinator.async_refresh()
    assert runtime_data.state_coordinator.last_update_success is False
    assert mock_config_entry.state == ConfigEntryState.LOADED


async def test_debug_failure_independent_of_state_success(
    hass, aioclient_mock, mock_state, mock_presets, mock_config_entry
):
    aioclient_mock.get(f"{BASE}/api/state", json=mock_state)
    aioclient_mock.get(f"{BASE}/api/preset", json=mock_presets)
    aioclient_mock.get(f"{BASE}/api/debug", exc=aiohttp.ClientConnectionError())
    mock_config_entry.add_to_hass(hass)

    assert await hass.config_entries.async_setup(mock_config_entry.entry_id)
    await hass.async_block_till_done()

    runtime_data = mock_config_entry.runtime_data
    assert runtime_data.state_coordinator.last_update_success is True
    assert runtime_data.debug_coordinator.last_update_success is False
