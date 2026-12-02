"""Media player entity for pi_radio."""
from __future__ import annotations

from homeassistant.components.media_player import (
    MediaPlayerEntity,
    MediaPlayerEntityFeature,
    MediaPlayerState,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from . import PiRadioConfigEntry
from .const import DOMAIN, MODE_BLUETOOTH, MODE_TO_SOURCE, SOURCE_TO_MODE
from .coordinator import PiRadioStateCoordinator


async def async_setup_entry(
    hass: HomeAssistant,
    entry: PiRadioConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    async_add_entities([PiRadioMediaPlayer(entry)])


class PiRadioMediaPlayer(CoordinatorEntity[PiRadioStateCoordinator], MediaPlayerEntity):
    """Represents the pi-radio device as a media player."""

    _attr_has_entity_name = True
    _attr_name = None
    _attr_supported_features = (
        MediaPlayerEntityFeature.TURN_ON
        | MediaPlayerEntityFeature.TURN_OFF
        | MediaPlayerEntityFeature.VOLUME_SET
        | MediaPlayerEntityFeature.VOLUME_MUTE
        | MediaPlayerEntityFeature.SELECT_SOURCE
    )
    _attr_source_list = list(MODE_TO_SOURCE.values())

    def __init__(self, entry: PiRadioConfigEntry) -> None:
        super().__init__(entry.runtime_data.state_coordinator)
        self._entry = entry
        self._attr_unique_id = f"{entry.unique_id}_media_player"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.unique_id)},
            name=entry.title,
        )

    @property
    def _state(self) -> dict:
        return self.coordinator.data.state

    @property
    def state(self) -> MediaPlayerState:
        return (
            MediaPlayerState.ON
            if self._state.get("power") == "power"
            else MediaPlayerState.OFF
        )

    @property
    def volume_level(self) -> float | None:
        volume = self._state.get("volume")
        return None if volume is None else volume / 100.0

    @property
    def is_volume_muted(self) -> bool | None:
        return self._state.get("muted")

    @property
    def source(self) -> str | None:
        return MODE_TO_SOURCE.get(self._state.get("mode"))

    @property
    def media_title(self) -> str | None:
        return self._state.get("nowPlaying", {}).get("title")

    @property
    def media_artist(self) -> str | None:
        return self._state.get("nowPlaying", {}).get("subtitle")

    async def async_turn_on(self) -> None:
        await self.coordinator.client.set_power("power")
        await self.coordinator.async_request_refresh()

    async def async_turn_off(self) -> None:
        await self.coordinator.client.set_power("idle")
        await self.coordinator.async_request_refresh()

    async def async_set_volume_level(self, volume: float) -> None:
        await self.coordinator.client.set_volume(round(volume * 100))
        await self.coordinator.async_request_refresh()

    async def async_mute_volume(self, mute: bool) -> None:
        await self.coordinator.client.set_mute(mute)
        await self.coordinator.async_request_refresh()

    async def async_select_source(self, source: str) -> None:
        mode = SOURCE_TO_MODE.get(source, MODE_BLUETOOTH)
        await self.coordinator.client.set_mode(mode)
        await self.coordinator.async_request_refresh()
