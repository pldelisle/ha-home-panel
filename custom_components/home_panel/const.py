"""The integration's names: its domain, where the panel lives, the bundle's entry file, the options and their defaults.

Pattern: one table of constants (Hunt and Thomas, The Pragmatic Programmer, DRY): each name written once, imported by
the setup and the flows. Must not: hold any option of the panel's own config (ADR 0053), or do any work at import.
"""

DOMAIN = 'home_panel'

# the panel in the sidebar: the custom element the bundle defines and the frontend route it opens at
WEBCOMPONENT_NAME = 'home-panel'
PANEL_URL_PATH = 'home-panel'

# the integration's frontend/ folder (the built dist/) is served here; not under /home-panel/, which is the panel's own
# route and its sub-routes, and not under /local/, which is the zip install's
STATIC_URL_PATH = '/home_panel_files'
FRONTEND_DIR = 'frontend'
ENTRY_FILE = 'home-panel.js'

# the options flow's two fields, the only options the integration knows
CONF_SIDEBAR_TITLE = 'sidebar_title'
CONF_SIDEBAR_ICON = 'sidebar_icon'
DEFAULT_SIDEBAR_TITLE = 'Home panel'
DEFAULT_SIDEBAR_ICON = 'mdi:home-analytics'

# the repair issue raised when a panel_custom: block already registered the panel
ISSUE_INSTALLED_TWICE = 'installed_twice'
