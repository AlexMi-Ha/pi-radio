"""Diagnostics support for pi_radio."""
from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant

from . import PiRadioConfigEntry


async def async_get_config_entry_diagnostics(
    hass: HomeAssistant, entry: PiRadioConfigEntry
) -> dict[str, Any]:
    """Return diagnostics for a config entry."""
    runtime_data = entry.runtime_data
    return {
        "entry_data": dict(entry.data),
        "entry_options": dict(entry.options),
        "state": runtime_data.state_coordinator.data.state
        if runtime_data.state_coordinator.data
        else None,
        "presets": runtime_data.state_coordinator.data.presets
        if runtime_data.state_coordinator.data
        else None,
        "debug": runtime_data.debug_coordinator.data,
    }
