"""Fixtures for the home_panel integration's tests: a Home Assistant with the integration's dependencies, and a bundle.

Pattern: Home Assistant's custom-component test plugin (pytest-homeassistant-custom-component), whose `hass` fixture is
a real Home Assistant core; http and panel_custom are set up for real. frontend is only marked loaded, because setting
it up needs the frontend's own package; the panel registry it keeps is a dict in hass.data that panel_custom writes
whether or not the frontend is set up. Must not: name a real house, person or address.
"""

from pathlib import Path

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry

import custom_components.home_panel as home_panel
from custom_components.home_panel.const import DOMAIN


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    """Lets Home Assistant load custom_components/ in every test."""
    return


@pytest.fixture
async def dependencies(hass: HomeAssistant) -> None:
    """http and panel_custom set up, frontend counted as loaded."""
    hass.config.components.add('frontend')
    assert await async_setup_component(hass, 'http', {})
    assert await async_setup_component(hass, 'panel_custom', {})


@pytest.fixture
def bundle(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """A built frontend/ folder with the entry file, in place of the integration's own."""
    (tmp_path / 'home-panel.js').write_text('import "./main-abc.js";\n', encoding='utf-8')
    monkeypatch.setattr(home_panel, 'FRONTEND_FOLDER', tmp_path)
    return tmp_path


@pytest.fixture
def entry(hass: HomeAssistant) -> MockConfigEntry:
    """The integration's config entry, added but not set up."""
    config_entry = MockConfigEntry(domain=DOMAIN, title='Home panel', data={})
    config_entry.add_to_hass(hass)
    return config_entry
