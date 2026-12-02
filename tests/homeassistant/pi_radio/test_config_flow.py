"""Tests for the pi_radio config flow."""
from __future__ import annotations

import aiohttp
from homeassistant import config_entries, data_entry_flow

from custom_components.pi_radio.const import DOMAIN

from .conftest import MOCK_HOST, MOCK_PORT, register_default_mocks

BASE = f"http://{MOCK_HOST}:{MOCK_PORT}"


async def test_happy_path_creates_entry(hass, aioclient_mock, mock_state, mock_presets, mock_debug):
    register_default_mocks(aioclient_mock, mock_state, mock_presets, mock_debug)

    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    assert result["type"] == data_entry_flow.FlowResultType.FORM

    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {"host": MOCK_HOST, "port": MOCK_PORT, "name": "Kitchen Radio"},
    )
    assert result["type"] == data_entry_flow.FlowResultType.CREATE_ENTRY
    assert result["title"] == "Kitchen Radio"
    assert result["data"] == {"host": MOCK_HOST, "port": MOCK_PORT}


async def test_connection_failure(hass, aioclient_mock):
    aioclient_mock.get(f"{BASE}/api/state", exc=aiohttp.ClientConnectionError())

    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"host": MOCK_HOST, "port": MOCK_PORT}
    )
    assert result["type"] == data_entry_flow.FlowResultType.FORM
    assert result["errors"] == {"base": "cannot_connect"}


async def test_malformed_response(hass, aioclient_mock):
    aioclient_mock.get(f"{BASE}/api/state", json={"unexpected": "shape"})

    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"host": MOCK_HOST, "port": MOCK_PORT}
    )
    assert result["type"] == data_entry_flow.FlowResultType.FORM
    assert result["errors"] == {"base": "invalid_response"}


async def test_duplicate_host_port_aborts(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    mock_config_entry.add_to_hass(hass)
    register_default_mocks(aioclient_mock, mock_state, mock_presets, mock_debug)

    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"host": MOCK_HOST, "port": MOCK_PORT}
    )
    assert result["type"] == data_entry_flow.FlowResultType.ABORT
    assert result["reason"] == "already_configured"


async def test_options_flow_updates_scan_interval(
    hass, aioclient_mock, mock_state, mock_presets, mock_debug, mock_config_entry
):
    mock_config_entry.add_to_hass(hass)
    register_default_mocks(aioclient_mock, mock_state, mock_presets, mock_debug)
    assert await hass.config_entries.async_setup(mock_config_entry.entry_id)
    await hass.async_block_till_done()

    result = await hass.config_entries.options.async_init(mock_config_entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"scan_interval": 30}
    )
    assert result["type"] == data_entry_flow.FlowResultType.CREATE_ENTRY
    assert mock_config_entry.options["scan_interval"] == 30
