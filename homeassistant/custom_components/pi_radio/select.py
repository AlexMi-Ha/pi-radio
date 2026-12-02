"""Preset select entity for pi_radio."""
from __future__ import annotations

from homeassistant.components.select import SelectEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from . import PiRadioConfigEntry
from .const import DOMAIN, PRESET_MODE_INTERNET_RADIO
from .coordinator import PiRadioStateCoordinator


async def async_setup_entry(
    hass: HomeAssistant,
    entry: PiRadioConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    async_add_entities([PiRadioPresetSelect(entry)])


class PiRadioPresetSelect(CoordinatorEntity[PiRadioStateCoordinator], SelectEntity):
    """Selects among the 5 internet_radio presets."""

    _attr_has_entity_name = True
    _attr_name = "Preset"
    _attr_icon = "mdi:radio"

    def __init__(self, entry: PiRadioConfigEntry) -> None:
        super().__init__(entry.runtime_data.state_coordinator)
        self._entry = entry
        self._attr_unique_id = f"{entry.unique_id}_preset_select"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.unique_id)},
            name=entry.title,
        )

    @property
    def _presets(self) -> list[dict]:
        return self.coordinator.data.presets.get(PRESET_MODE_INTERNET_RADIO, [])

    @property
    def available(self) -> bool:
        return (
            super().available
            and self.coordinator.data.state.get("mode") == PRESET_MODE_INTERNET_RADIO
        )

    @property
    def options(self) -> list[str]:
        return [preset.get("name", "") for preset in self._presets]

    @property
    def current_option(self) -> str | None:
        index = self.coordinator.data.state.get("preset")
        presets = self._presets
        if index is None or not (0 <= index < len(presets)):
            return None
        return presets[index].get("name")

    async def async_select_option(self, option: str) -> None:
        for index, preset in enumerate(self._presets):
            if preset.get("name") == option:
                await self.coordinator.client.set_preset(index)
                await self.coordinator.async_request_refresh()
                return
