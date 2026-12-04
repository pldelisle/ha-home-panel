// UserDataController: one key of the signed-in person's frontend user data (theirs alone, the same on every device they sign in to; spec 41, ADR 0050),
// read when its host is shown or the config changes and written through, as the system data is; the shell's LookController holds the one that carries the look.
// Pattern: a thin export of the shared `RemoteDataController` (remote-data.ts) over the user data's port, the twin of `SystemDataController`.
// Must not: toast, word or draw anything, grow behaviour of its own (it belongs in the shared body), or keep a device's setting (ADR 0051).
import type {PanelApi} from '../../core/api.ts';
import type {PanelUserData} from '../../core/ha.ts';
import type {PanelStore} from '../../core/store.ts';
import {parseUserData} from '../../core/system-data.ts';
import {RemoteDataController, type RemoteDataHost, type RemoteDataPatch, type RemoteDataPort} from './remote-data.ts';

export type UserDataPatch = RemoteDataPatch<PanelUserData>;

/** What it asks of the panel, read at each use: there once the host connects. */
export interface UserDataDeps {
  api: Pick<PanelApi, 'getUserData' | 'setUserData'>;
  store: Pick<PanelStore, 'generation'>;
}

const USER_DATA: RemoteDataPort<PanelUserData, UserDataDeps> = {
  get: ({api}, key) => api.getUserData(key, {stale: false}),
  put: ({api}, key, value) => api.setUserData(key, value),
  parse: parseUserData,
};

export class UserDataController extends RemoteDataController<PanelUserData, UserDataDeps> {
  constructor(host: RemoteDataHost, deps: () => UserDataDeps | null, key: string) {
    super(host, deps, key, USER_DATA);
  }
}
