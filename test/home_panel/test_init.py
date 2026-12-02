"""Setting the integration up and unloading it: the panel in the sidebar, the twice-installed repair, a missing bundle.

Pattern: Home Assistant's custom-component test plugin with a real core, http and panel_custom; each test reads the
panel registry and the issue registry as Home Assistant's frontend and Repairs would. Must not: name a real house,
person or address.
"""

import json
import logging
from pathlib import Path

import pytest
from aiohttp import web
from homeassistant.components import frontend
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry

import custom_components.home_panel as home_panel
from custom_components.home_panel.const import DOMAIN, ISSUE_INSTALLED_TWICE, PANEL_URL_PATH

INTEGRATION = Path(home_panel.__file__).parent
VERSION = json.loads((INTEGRATION / 'manifest.json').read_text(encoding='utf-8'))['version']
YAML_MODULE_URL = '/local/home-panel/home-panel.js?v=1.0.0'


def panel(hass: HomeAssistant) -> frontend.Panel | None:
    """The panel registered at /home-panel, if any."""
    return hass.data.get(frontend.DATA_PANELS, {}).get(PANEL_URL_PATH)


def served_folders(hass: HomeAssistant) -> dict[str, Path]:
    """The folders Home Assistant's web server serves, by URL path."""
    return {
        resource.canonical: resource.get_info()['directory']
        for resource in hass.http.app.router.resources()
        if isinstance(resource, web.StaticResource)
    }


@pytest.mark.usefixtures('dependencies', 'bundle')
async def test_setup_registers_the_panel_with_the_version_in_its_url(hass: HomeAssistant, entry: MockConfigEntry):
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    assert entry.state is ConfigEntryState.LOADED
    registered = panel(hass)
    assert registered is not None
    assert registered.component_name == 'custom'
    assert registered.frontend_url_path == 'home-panel'
    assert registered.sidebar_title == 'Home panel'
    assert registered.sidebar_icon == 'mdi:home-analytics'
    assert registered.require_admin is False
    # the panel's own config is empty: panel_custom's settings are all it holds
    assert registered.config == {
        '_panel_custom': {
            'name': 'home-panel',
            'embed_iframe': False,
            'trust_external': False,
            'module_url': f'/home_panel_files/home-panel.js?v={VERSION}',
        }
    }


@pytest.mark.usefixtures('dependencies')
async def test_setup_serves_the_frontend_folder(hass: HomeAssistant, entry: MockConfigEntry, bundle: Path):
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    assert served_folders(hass)['/home_panel_files'] == bundle


@pytest.mark.usefixtures('dependencies', 'bundle')
async def test_unload_removes_the_panel(hass: HomeAssistant, entry: MockConfigEntry):
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()

    assert entry.state is ConfigEntryState.NOT_LOADED
    assert panel(hass) is None


@pytest.mark.usefixtures('dependencies')
async def test_a_reload_registers_the_panel_again_on_the_same_static_path(
    hass: HomeAssistant, entry: MockConfigEntry, bundle: Path
):
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()

    assert entry.state is ConfigEntryState.LOADED
    assert panel(hass) is not None
    assert served_folders(hass) == {'/home_panel_files': bundle}
    # the unload took its own panel out before the setup looked: a reload is not a second install
    assert ir.async_get(hass).async_get_issue(DOMAIN, ISSUE_INSTALLED_TWICE) is None


@pytest.mark.usefixtures('bundle')
async def test_a_yaml_panel_at_the_same_path_raises_the_repair_and_is_not_overwritten(
    hass: HomeAssistant, entry: MockConfigEntry
):
    hass.config.components.add('frontend')
    assert await async_setup_component(hass, 'http', {})
    # the zip install's block, as configuration.yaml has it
    assert await async_setup_component(
        hass,
        'panel_custom',
        {
            'panel_custom': [
                {
                    'name': 'home-panel',
                    'sidebar_title': 'Home panel',
                    'sidebar_icon': 'mdi:home-analytics',
                    'url_path': 'home-panel',
                    'module_url': YAML_MODULE_URL,
                }
            ]
        },
    )

    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    assert entry.state is ConfigEntryState.SETUP_RETRY
    assert panel(hass).config['_panel_custom']['module_url'] == YAML_MODULE_URL
    issue = ir.async_get(hass).async_get_issue(DOMAIN, ISSUE_INSTALLED_TWICE)
    assert issue is not None
    assert issue.severity is ir.IssueSeverity.ERROR
    assert issue.is_fixable is False
    assert issue.translation_key == 'installed_twice'

    # the block deleted and Home Assistant restarted: the next try registers this panel and closes the issue
    frontend.async_remove_panel(hass, PANEL_URL_PATH)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()

    assert entry.state is ConfigEntryState.LOADED
    assert panel(hass).config['_panel_custom']['module_url'] == f'/home_panel_files/home-panel.js?v={VERSION}'
    assert ir.async_get(hass).async_get_issue(DOMAIN, ISSUE_INSTALLED_TWICE) is None


@pytest.mark.usefixtures('bundle')
async def test_removing_the_entry_while_it_waits_deletes_the_repair(hass: HomeAssistant, entry: MockConfigEntry):
    hass.config.components.add('frontend')
    assert await async_setup_component(hass, 'http', {})
    assert await async_setup_component(
        hass, 'panel_custom', {'panel_custom': [{'name': 'home-panel', 'module_url': YAML_MODULE_URL}]}
    )
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert ir.async_get(hass).async_get_issue(DOMAIN, ISSUE_INSTALLED_TWICE) is not None

    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()

    assert ir.async_get(hass).async_get_issue(DOMAIN, ISSUE_INSTALLED_TWICE) is None
    assert panel(hass).config['_panel_custom']['module_url'] == YAML_MODULE_URL


@pytest.mark.usefixtures('dependencies')
async def test_a_missing_bundle_fails_with_one_clear_line_and_no_traceback(
    hass: HomeAssistant,
    entry: MockConfigEntry,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
):
    # a checkout that was never built: frontend/ is empty
    monkeypatch.setattr(home_panel, 'FRONTEND_FOLDER', tmp_path)

    assert not await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    assert entry.state is ConfigEntryState.SETUP_ERROR
    assert panel(hass) is None
    errors = [r for r in caplog.records if r.levelno >= logging.ERROR]
    assert len(errors) == 1
    assert errors[0].exc_info is None
    assert 'The panel is not built' in errors[0].getMessage()
    assert str(tmp_path / 'home-panel.js') in errors[0].getMessage()
    assert 'npm run integration:link' in errors[0].getMessage()


def test_the_manifest_names_what_the_setup_calls():
    manifest = json.loads((INTEGRATION / 'manifest.json').read_text(encoding='utf-8'))
    assert manifest['domain'] == DOMAIN
    assert manifest['name'] == 'Home panel'
    assert manifest['config_flow'] is True
    assert manifest['single_config_entry'] is True
    assert sorted(manifest['dependencies']) == ['frontend', 'http', 'panel_custom']
    assert manifest['documentation'].startswith('https://github.com/')
    assert manifest['issue_tracker'] == manifest['documentation'] + '/issues'
