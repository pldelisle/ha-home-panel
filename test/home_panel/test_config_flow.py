"""The config flow (no fields, one entry), the options flow (the sidebar's title and icon) and their strings.

Pattern: Home Assistant's developer documentation for testing a config flow: start a flow through the flow manager,
feed it input, read the result. Must not: name a real house, person or address.
"""

import json
from pathlib import Path

import pytest
from homeassistant import config_entries
from homeassistant.components import frontend
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from pytest_homeassistant_custom_component.common import MockConfigEntry

import custom_components.home_panel as home_panel
from custom_components.home_panel.const import DOMAIN, PANEL_URL_PATH

INTEGRATION = Path(home_panel.__file__).parent


def strings(name: str) -> dict:
    return json.loads((INTEGRATION / name).read_text(encoding='utf-8'))


def keys(tree: dict, prefix: str = '') -> set[str]:
    """Every leaf's dotted path in a translations tree."""
    out = set()
    for key, value in tree.items():
        path = f'{prefix}{key}'
        out |= keys(value, path + '.') if isinstance(value, dict) else {path}
    return out


@pytest.mark.usefixtures('dependencies', 'bundle')
async def test_the_config_flow_has_no_fields_and_creates_the_entry(hass: HomeAssistant):
    result = await hass.config_entries.flow.async_init(DOMAIN, context={'source': config_entries.SOURCE_USER})
    assert result['type'] is FlowResultType.FORM
    assert result['step_id'] == 'user'
    assert result['data_schema'] is None

    result = await hass.config_entries.flow.async_configure(result['flow_id'], {})
    await hass.async_block_till_done()

    assert result['type'] is FlowResultType.CREATE_ENTRY
    assert result['title'] == 'Home panel'
    assert result['data'] == {}
    assert result['result'].state is ConfigEntryState.LOADED


async def test_a_second_entry_aborts(hass: HomeAssistant, entry: MockConfigEntry):
    result = await hass.config_entries.flow.async_init(DOMAIN, context={'source': config_entries.SOURCE_USER})

    assert result['type'] is FlowResultType.ABORT
    assert result['reason'] == 'single_instance_allowed'


@pytest.mark.usefixtures('dependencies', 'bundle')
async def test_the_options_flow_changes_the_title_and_icon_and_reloads(hass: HomeAssistant, entry: MockConfigEntry):
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result['type'] is FlowResultType.FORM
    assert result['step_id'] == 'init'
    schema = {str(key): key for key in result['data_schema'].schema}
    assert set(schema) == {'sidebar_title', 'sidebar_icon'}
    assert schema['sidebar_title'].default() == 'Home panel'
    assert schema['sidebar_icon'].default() == 'mdi:home-analytics'

    result = await hass.config_entries.options.async_configure(
        result['flow_id'], {'sidebar_title': 'House', 'sidebar_icon': 'mdi:home'}
    )
    await hass.async_block_till_done()

    assert result['type'] is FlowResultType.CREATE_ENTRY
    assert entry.options == {'sidebar_title': 'House', 'sidebar_icon': 'mdi:home'}
    assert entry.state is ConfigEntryState.LOADED
    panel = hass.data[frontend.DATA_PANELS][PANEL_URL_PATH]
    assert panel.sidebar_title == 'House'
    assert panel.sidebar_icon == 'mdi:home'


@pytest.mark.usefixtures('dependencies', 'bundle')
async def test_the_options_form_shows_the_current_title_and_icon(hass: HomeAssistant):
    entry = MockConfigEntry(
        domain=DOMAIN, title='Home panel', data={}, options={'sidebar_title': 'House', 'sidebar_icon': 'mdi:home'}
    )
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    result = await hass.config_entries.options.async_init(entry.entry_id)

    suggested = {str(key): key.description['suggested_value'] for key in result['data_schema'].schema}
    assert suggested == {'sidebar_title': 'House', 'sidebar_icon': 'mdi:home'}


def test_the_repair_says_which_block_to_delete():
    assert strings('translations/en.json')['issues']['installed_twice']['description'] == (
        'Home panel is installed twice. Delete the `panel_custom:` block for home-panel from configuration.yaml '
        'and restart Home Assistant.'
    )


def test_every_string_is_in_english_and_french():
    english = strings('translations/en.json')
    assert strings('strings.json') == english
    assert keys(strings('translations/fr.json')) == keys(english)
