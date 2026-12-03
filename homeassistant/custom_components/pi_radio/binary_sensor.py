"""Binary sensors for pi_radio."""
from __future__ import annotations

from homeassistant.components.binary_sensor import (
    BinarySensorDeviceClass,
    BinarySensorEntity,
    BinarySensorEntityDescription,
)
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from . import PiRadioConfigEntry
from .const import DOMAIN
from .coordinator import PiRadioDebugCoordinator, PiRadioStateCoordinator

STATE_DESCRIPTIONS: tuple[BinarySensorEntityDescription, ...] = (
    BinarySensorEntityDescription(
        key="connected",
        translation_key="bluetooth_connected",
        name="Bluetooth Connected",
        device_class=BinarySensorDeviceClass.CONNECTIVITY,
    ),
    BinarySensorEntityDescription(
        key="pairing",
        translation_key="bluetooth_pairing",
        name="Bluetooth Pairing",
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: PiRadioConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    entities: list[CoordinatorEntity] = [
        PiRadioStateBinarySensor(entry, description) for description in STATE_DESCRIPTIONS
    ]
    entities.append(PiRadioAudioDeviceBinarySensor(entry))
    entities.append(PiRadioThrottledBinarySensor(entry))
    async_add_entities(entities)


class PiRadioStateBinarySensor(
    CoordinatorEntity[PiRadioStateCoordinator], BinarySensorEntity
):
    """Binary sensor backed by a boolean flag on /api/state."""

    _attr_has_entity_name = True

    def __init__(
        self, entry: PiRadioConfigEntry, description: BinarySensorEntityDescription
    ) -> None:
        super().__init__(entry.runtime_data.state_coordinator)
        self.entity_description = description
        self._attr_unique_id = f"{entry.unique_id}_{description.key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.unique_id)},
            name=entry.title,
        )

    @property
    def is_on(self) -> bool | None:
        return self.coordinator.data.state.get(self.entity_description.key)


class PiRadioAudioDeviceBinarySensor(
    CoordinatorEntity[PiRadioDebugCoordinator], BinarySensorEntity
):
    """Whether the firmware detected an audio output device."""

    _attr_has_entity_name = True
    _attr_name = "Audio Device Detected"
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_entity_registry_enabled_default = False

    def __init__(self, entry: PiRadioConfigEntry) -> None:
        super().__init__(entry.runtime_data.debug_coordinator)
        self._attr_unique_id = f"{entry.unique_id}_audio_device_detected"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.unique_id)},
            name=entry.title,
        )

    @property
    def is_on(self) -> bool | None:
        if self.coordinator.data is None:
            return None
        return self.coordinator.data.get("audioDeviceDetected")


class PiRadioThrottledBinarySensor(
    CoordinatorEntity[PiRadioDebugCoordinator], BinarySensorEntity
):
    """True if the Pi is or was throttled (undervoltage, overheating, etc.)."""

    _attr_has_entity_name = True
    _attr_name = "Throttled"
    _attr_device_class = BinarySensorDeviceClass.PROBLEM
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_entity_registry_enabled_default = False

    def __init__(self, entry: PiRadioConfigEntry) -> None:
        super().__init__(entry.runtime_data.debug_coordinator)
        self._attr_unique_id = f"{entry.unique_id}_throttled"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.unique_id)},
            name=entry.title,
        )

    @property
    def is_on(self) -> bool | None:
        data = self.coordinator.data
        if data is None:
            return None
        return any(data.get("throttled", {}).values()) or any(
            data.get("throttledSinceBoot", {}).values()
        )

    @property
    def extra_state_attributes(self) -> dict | None:
        data = self.coordinator.data
        if data is None:
            return None
        return {
            "throttled": data.get("throttled"),
            "throttled_since_boot": data.get("throttledSinceBoot"),
        }
