"""The pi_radio integration."""
from __future__ import annotations

from dataclasses import dataclass
from typing import TypeAlias

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import CONF_HOST, CONF_PORT, Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import PiRadioApiClient
from .const import CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL
from .coordinator import PiRadioDebugCoordinator, PiRadioStateCoordinator

PLATFORMS: list[Platform] = [
    Platform.MEDIA_PLAYER,
    Platform.SELECT,
    Platform.SWITCH,
    Platform.BINARY_SENSOR,
    Platform.SENSOR,
]


@dataclass
class PiRadioRuntimeData:
    """Data stored on the config entry while it's loaded."""

    client: PiRadioApiClient
    state_coordinator: PiRadioStateCoordinator
    debug_coordinator: PiRadioDebugCoordinator


PiRadioConfigEntry: TypeAlias = ConfigEntry[PiRadioRuntimeData]


async def async_setup_entry(hass: HomeAssistant, entry: PiRadioConfigEntry) -> bool:
    """Set up pi_radio from a config entry."""
    session = async_get_clientsession(hass)
    client = PiRadioApiClient(session, entry.data[CONF_HOST], entry.data[CONF_PORT])

    scan_interval = entry.options.get(CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL)
    state_coordinator = PiRadioStateCoordinator(hass, client, scan_interval)
    debug_coordinator = PiRadioDebugCoordinator(hass, client)

    await state_coordinator.async_config_entry_first_refresh()
    # Debug info is a nice-to-have diagnostic; don't block setup if it fails.
    await debug_coordinator.async_refresh()

    entry.runtime_data = PiRadioRuntimeData(
        client=client,
        state_coordinator=state_coordinator,
        debug_coordinator=debug_coordinator,
    )

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    entry.async_on_unload(entry.add_update_listener(_async_update_listener))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: PiRadioConfigEntry) -> bool:
    """Unload a config entry."""
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)


async def _async_update_listener(hass: HomeAssistant, entry: PiRadioConfigEntry) -> None:
    """Reload the entry when options (e.g. scan interval) change."""
    await hass.config_entries.async_reload(entry.entry_id)
