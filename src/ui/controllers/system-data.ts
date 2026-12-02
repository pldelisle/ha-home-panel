// SystemDataController: one key of Home Assistant's frontend system data (one value for every screen of the house, written only by an admin),
// read when its host is shown or the config changes and written through: Lights' order and links, the layouts, the dock and the heater pictures.
// Pattern: a thin export of the shared `RemoteDataController` (remote-data.ts) over the system data's port; the body, its write-through and its
// one-save-at-a-time chain are there.
// Must not: toast, word or draw anything (the caller says "Couldn't save"), or grow behaviour of its own (it belongs in the shared body).
import type {PanelApi} from '../../core/api.ts';
import type {PanelSystemData} from '../../core/ha.ts';
import type {PanelStore} from '../../core/store.ts';
import {parseSystemData} from '../../core/system-data.ts';
import {RemoteDataController, type RemoteDataHost, type RemoteDataPatch, type RemoteDataPort} from './remote-data.ts';

/** What a save changes: the keys to set, or a function of the freshly read raw value that gives them. */
export type SystemDataPatch = RemoteDataPatch<PanelSystemData>;

/** What the controller needs of its host: Lit's, and whether the pane is shown (another screen may have rearranged while it was not). */
export type SystemDataHost = RemoteDataHost;

/** What it asks of the panel, read at each use: there once the host connects. */
export interface SystemDataDeps {
  api: Pick<PanelApi, 'getSystemData' | 'setSystemData'>;
  store: Pick<PanelStore, 'generation'>;
}

const SYSTEM_DATA: RemoteDataPort<PanelSystemData, SystemDataDeps> = {
  get: ({api}, key) => api.getSystemData(key, {stale: false}),
  put: ({api}, key, value) => api.setSystemData(key, value),
  parse: parseSystemData,
};

export class SystemDataController extends RemoteDataController<PanelSystemData, SystemDataDeps> {
  constructor(host: SystemDataHost, deps: () => SystemDataDeps | null, key: string) {
    super(host, deps, key, SYSTEM_DATA);
  }
}
