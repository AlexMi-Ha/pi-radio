"""DataUpdateCoordinators for the pi_radio integration."""
from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import timedelta
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .api import PiRadioApiClient, PiRadioApiError
from .const import DEBUG_SCAN_INTERVAL, DOMAIN

_LOGGER = logging.getLogger(__name__)


@dataclass
class PiRadioData:
    """Combined /api/state + /api/preset snapshot."""

    state: dict[str, Any]
    presets: dict[str, Any]


class PiRadioStateCoordinator(DataUpdateCoordinator[PiRadioData]):
    """Polls /api/state and /api/preset together."""

    def __init__(
        self, hass: HomeAssistant, client: PiRadioApiClient, scan_interval: int
    ) -> None:
        super().__init__(
            hass,
            logger=_LOGGER,
            name=f"{DOMAIN}_state",
            update_interval=timedelta(seconds=scan_interval),
        )
        self.client = client

    async def _async_update_data(self) -> PiRadioData:
        try:
            state = await self.client.get_state()
            presets = await self.client.get_presets()
        except PiRadioApiError as err:
            raise UpdateFailed(str(err)) from err
        return PiRadioData(state=state, presets=presets)


class PiRadioDebugCoordinator(DataUpdateCoordinator[dict[str, Any]]):
    """Polls /api/debug on a slower cadence, independent of state polling."""

    def __init__(self, hass: HomeAssistant, client: PiRadioApiClient) -> None:
        super().__init__(
            hass,
            logger=_LOGGER,
            name=f"{DOMAIN}_debug",
            update_interval=timedelta(seconds=DEBUG_SCAN_INTERVAL),
        )
        self.client = client

    async def _async_update_data(self) -> dict[str, Any]:
        try:
            return await self.client.get_debug()
        except PiRadioApiError as err:
            raise UpdateFailed(str(err)) from err
