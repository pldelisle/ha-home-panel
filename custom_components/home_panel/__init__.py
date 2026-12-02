"""Puts the Home panel in Home Assistant's sidebar while its config entry is loaded, and takes it out on unload.

On setup it serves its own frontend/ folder (the built bundle, with chunks/ and fonts/) at a static path and registers
a custom panel through Home Assistant's panel_custom component, the entry module's URL carrying the integration's
version so that a browser fetches a new build after an update. If a panel is already registered at /home-panel (the
panel_custom: block of a zip install), it overwrites nothing: it raises a repair issue and leaves the entry retrying.

Pattern: an integration that only registers and serves (ADR 0053), written from Home Assistant's developer
documentation (the integration manifest, config entries, setup failures, repairs) and the panel_custom, frontend and
http sources at the minimum version. Must not: read, validate or store any option of the panel's config (it is always
the empty dict), add entities, services or a WebSocket API, or overwrite a panel it did not register.
"""

import logging
from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryNotReady
from homeassistant.helpers import issue_registry as ir
from homeassistant.loader import async_get_integration

from .const import (
    CONF_SIDEBAR_ICON,
    CONF_SIDEBAR_TITLE,
    DEFAULT_SIDEBAR_ICON,
    DEFAULT_SIDEBAR_TITLE,
    DOMAIN,
    ENTRY_FILE,
    FRONTEND_DIR,
    ISSUE_INSTALLED_TWICE,
    PANEL_URL_PATH,
    STATIC_URL_PATH,
    WEBCOMPONENT_NAME,
)

_LOGGER = logging.getLogger(__name__)

# set once the static path is served: Home Assistant cannot take a static path back, so a reload (the options flow)
# or a second setup in the same run reuses it
_STATIC_PATH_SERVED = f'{DOMAIN}_static_path_served'

# the built bundle, copied here by a release or by npm run integration:link
FRONTEND_FOLDER = Path(__file__).parent / FRONTEND_DIR


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Serves the bundle and registers the panel, or says why it cannot."""
    if PANEL_URL_PATH in hass.data.get(frontend.DATA_PANELS, {}):
        ir.async_create_issue(
            hass,
            DOMAIN,
            ISSUE_INSTALLED_TWICE,
            is_fixable=False,
            severity=ir.IssueSeverity.ERROR,
            translation_key=ISSUE_INSTALLED_TWICE,
        )
        raise ConfigEntryNotReady(
            f'A panel is already registered at /{PANEL_URL_PATH}, by a panel_custom: block in configuration.yaml'
        )

    folder = FRONTEND_FOLDER
    if not await hass.async_add_executor_job((folder / ENTRY_FILE).is_file):
        # logged and refused, not raised: Home Assistant prints a traceback for an exception, and there is no bug here
        _LOGGER.error(
            'The panel is not built: %s is missing. Install a release of Home panel, or run npm run build and then '
            'npm run integration:link in the checkout',
            folder / ENTRY_FILE,
        )
        return False

    if not hass.data.get(_STATIC_PATH_SERVED):
        await hass.http.async_register_static_paths([StaticPathConfig(STATIC_URL_PATH, str(folder), True)])
        hass.data[_STATIC_PATH_SERVED] = True

    integration = await async_get_integration(hass, DOMAIN)
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_URL_PATH,
        webcomponent_name=WEBCOMPONENT_NAME,
        sidebar_title=entry.options.get(CONF_SIDEBAR_TITLE, DEFAULT_SIDEBAR_TITLE),
        sidebar_icon=entry.options.get(CONF_SIDEBAR_ICON, DEFAULT_SIDEBAR_ICON),
        module_url=f'{STATIC_URL_PATH}/{ENTRY_FILE}?v={integration.version}',
        require_admin=False,
        config={},
    )
    ir.async_delete_issue(hass, DOMAIN, ISSUE_INSTALLED_TWICE)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Takes the panel out of the sidebar; the static path stays served until Home Assistant restarts."""
    frontend.async_remove_panel(hass, PANEL_URL_PATH)
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Deleting the integration while it waits on the YAML block takes the repair issue with it."""
    ir.async_delete_issue(hass, DOMAIN, ISSUE_INSTALLED_TWICE)
