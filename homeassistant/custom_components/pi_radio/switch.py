"""Switch entity for toggling pi_radio between its two modes."""
from __future__ import annotations

from homeassistant.components.switch import SwitchEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from . import PiRadioConfigEntry
from .const import DOMAIN, MODE_BLUETOOTH, PRESET_MODE_INTERNET_RADIO
from .coordinator import PiRadioStateCoordinator


async def async_setup_entry(
    hass: HomeAssistant,
    entry: PiRadioConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    async_add_entities([PiRadioBluetoothModeSwitch(entry)])


class PiRadioBluetoothModeSwitch(CoordinatorEntity[PiRadioStateCoordinator], SwitchEntity):
    """On = bluetooth mode, off = internet_radio mode.

    A dedicated toggle is simpler to put on a dashboard or drive from an
    automation than media_player's select_source, for the common case of
    just flipping between the two modes.
    """

    _attr_has_entity_name = True
    _attr_name = "Bluetooth Mode"
    _attr_icon = "mdi:bluetooth"

    def __init__(self, entry: PiRadioConfigEntry) -> None:
        super().__init__(entry.runtime_data.state_coordinator)
        self._attr_unique_id = f"{entry.unique_id}_bluetooth_mode_switch"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.unique_id)},
            name=entry.title,
        )

    @property
    def is_on(self) -> bool | None:
        return self.coordinator.data.state.get("mode") == MODE_BLUETOOTH

    async def async_turn_on(self, **kwargs) -> None:
        await self.coordinator.client.set_mode(MODE_BLUETOOTH)
        await self.coordinator.async_request_refresh()

    async def async_turn_off(self, **kwargs) -> None:
        await self.coordinator.client.set_mode(PRESET_MODE_INTERNET_RADIO)
        await self.coordinator.async_request_refresh()
