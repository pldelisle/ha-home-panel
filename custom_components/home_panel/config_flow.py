"""Adds the Home panel from Settings (no fields, one entry at most) and edits its sidebar title and icon.

The single instance is the manifest's `single_config_entry`: Home Assistant aborts a second flow with
`single_instance_allowed` before this handler runs. The options flow reloads the entry when the options change, which
registers the panel again with the new title and icon.

Pattern: a config flow handler and an options flow with automatic reload, as Home Assistant's developer documentation
gives them (config flow, options flow, integration manifest). Must not: ask for, read or store any option of the
panel's own config (ADR 0053); the only options are the sidebar's title and icon.
"""

from typing import Any

import voluptuous as vol
from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlowWithReload
from homeassistant.core import callback
from homeassistant.helpers import selector

from .const import CONF_SIDEBAR_ICON, CONF_SIDEBAR_TITLE, DEFAULT_SIDEBAR_ICON, DEFAULT_SIDEBAR_TITLE, DOMAIN

OPTIONS_SCHEMA = vol.Schema(
    {
        vol.Required(CONF_SIDEBAR_TITLE, default=DEFAULT_SIDEBAR_TITLE): selector.TextSelector(),
        vol.Required(CONF_SIDEBAR_ICON, default=DEFAULT_SIDEBAR_ICON): selector.IconSelector(),
    }
)


class HomePanelConfigFlow(ConfigFlow, domain=DOMAIN):
    """One confirmation step, then the entry."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(title=DEFAULT_SIDEBAR_TITLE, data={})
        return self.async_show_form(step_id='user')

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> 'HomePanelOptionsFlow':
        return HomePanelOptionsFlow()


class HomePanelOptionsFlow(OptionsFlowWithReload):
    """The sidebar's title and icon, prefilled with the current ones."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        return self.async_show_form(
            step_id='init',
            data_schema=self.add_suggested_values_to_schema(OPTIONS_SCHEMA, self.config_entry.options),
        )
