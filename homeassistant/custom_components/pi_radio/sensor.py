"""Diagnostic sensors sourced from /api/debug."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorStateClass,
)
from homeassistant.const import EntityCategory, PERCENTAGE, UnitOfFrequency, UnitOfTemperature
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from . import PiRadioConfigEntry
from .const import DOMAIN
from .coordinator import PiRadioDebugCoordinator, PiRadioStateCoordinator


async def async_setup_entry(
    hass: HomeAssistant,
    entry: PiRadioConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    async_add_entities(
        [
            PiRadioNowPlayingSensor(entry),
            PiRadioCpuTemperatureSensor(entry),
            PiRadioCpuFrequencySensor(entry),
            PiRadioUptimeSensor(entry),
            PiRadioMemoryUsedSensor(entry),
            PiRadioDiskUsedSensor(entry),
            PiRadioWifiSignalSensor(entry),
        ]
    )


class PiRadioNowPlayingSensor(CoordinatorEntity[PiRadioStateCoordinator], SensorEntity):
    """Displays the current nowPlaying title, with subtitle/loading as attributes.

    A plain text sensor is easier to drop onto a dashboard as its own tile
    than reading media_player's media_title attribute.
    """

    _attr_has_entity_name = True
    _attr_name = "Now Playing"
    _attr_icon = "mdi:music-note"

    def __init__(self, entry: PiRadioConfigEntry) -> None:
        super().__init__(entry.runtime_data.state_coordinator)
        self._attr_unique_id = f"{entry.unique_id}_now_playing"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.unique_id)},
            name=entry.title,
        )

    @property
    def _now_playing(self) -> dict:
        return self.coordinator.data.state.get("nowPlaying") or {}

    @property
    def native_value(self) -> str | None:
        return self._now_playing.get("title")

    @property
    def extra_state_attributes(self) -> dict:
        now_playing = self._now_playing
        return {
            "subtitle": now_playing.get("subtitle"),
            "loading": now_playing.get("loading", False),
        }


class _PiRadioDebugSensor(CoordinatorEntity[PiRadioDebugCoordinator], SensorEntity):
    """Base class for entities backed by the debug coordinator."""

    _attr_has_entity_name = True
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_entity_registry_enabled_default = False

    def __init__(self, entry: PiRadioConfigEntry, key: str) -> None:
        super().__init__(entry.runtime_data.debug_coordinator)
        self._attr_unique_id = f"{entry.unique_id}_{key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.unique_id)},
            name=entry.title,
        )

    @property
    def _data(self) -> dict | None:
        return self.coordinator.data


class PiRadioCpuTemperatureSensor(_PiRadioDebugSensor):
    """CPU temperature — enabled by default, overheating matters."""

    _attr_name = "CPU Temperature"
    _attr_device_class = SensorDeviceClass.TEMPERATURE
    _attr_native_unit_of_measurement = UnitOfTemperature.CELSIUS
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_entity_registry_enabled_default = True

    def __init__(self, entry: PiRadioConfigEntry) -> None:
        super().__init__(entry, "cpu_temperature")

    @property
    def native_value(self) -> float | None:
        data = self._data
        return None if data is None else data.get("cpuTempC")


class PiRadioCpuFrequencySensor(_PiRadioDebugSensor):
    """CPU frequency, diagnostic."""

    _attr_name = "CPU Frequency"
    _attr_native_unit_of_measurement = UnitOfFrequency.MEGAHERTZ
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, entry: PiRadioConfigEntry) -> None:
        super().__init__(entry, "cpu_frequency")

    @property
    def native_value(self) -> float | None:
        data = self._data
        return None if data is None else data.get("cpuFreqMhz")


class PiRadioUptimeSensor(_PiRadioDebugSensor):
    """Boot time, exposed as a timestamp per HA convention."""

    _attr_name = "Last Boot"
    _attr_device_class = SensorDeviceClass.TIMESTAMP

    def __init__(self, entry: PiRadioConfigEntry) -> None:
        super().__init__(entry, "uptime")

    @property
    def native_value(self) -> datetime | None:
        data = self._data
        if data is None or data.get("uptimeSeconds") is None:
            return None
        return datetime.now(timezone.utc) - timedelta(seconds=data["uptimeSeconds"])


class PiRadioMemoryUsedSensor(_PiRadioDebugSensor):
    """Memory used, as a percentage; raw Mb values as attributes."""

    _attr_name = "Memory Used"
    _attr_native_unit_of_measurement = PERCENTAGE
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, entry: PiRadioConfigEntry) -> None:
        super().__init__(entry, "memory_used_percent")

    @property
    def native_value(self) -> float | None:
        memory = (self._data or {}).get("memory")
        if not memory or not memory.get("totalMb"):
            return None
        return round(memory["usedMb"] / memory["totalMb"] * 100, 1)

    @property
    def extra_state_attributes(self) -> dict | None:
        memory = (self._data or {}).get("memory")
        return None if not memory else dict(memory)


class PiRadioDiskUsedSensor(_PiRadioDebugSensor):
    """Disk used, as a percentage; raw Mb values as attributes."""

    _attr_name = "Disk Used"
    _attr_native_unit_of_measurement = PERCENTAGE
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, entry: PiRadioConfigEntry) -> None:
        super().__init__(entry, "disk_used_percent")

    @property
    def native_value(self) -> float | None:
        disk = (self._data or {}).get("disk")
        if not disk or not disk.get("totalMb"):
            return None
        return round(disk["usedMb"] / disk["totalMb"] * 100, 1)

    @property
    def extra_state_attributes(self) -> dict | None:
        disk = (self._data or {}).get("disk")
        return None if not disk else dict(disk)


class PiRadioWifiSignalSensor(_PiRadioDebugSensor):
    """Wifi signal strength, when the firmware reports one."""

    _attr_name = "Wifi Signal"
    _attr_native_unit_of_measurement = PERCENTAGE
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, entry: PiRadioConfigEntry) -> None:
        super().__init__(entry, "wifi_signal")

    @property
    def native_value(self) -> float | None:
        wifi = (self._data or {}).get("wifi") or {}
        return wifi.get("signalPercent")
