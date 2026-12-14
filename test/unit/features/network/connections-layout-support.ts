// The lines of a connection tree as the drawing lays them, for the tests that look at the lines alone.
import {connectionLayout} from '../../../../src/features/network/connections/layout.ts';
import {connectionView, type ConnectionModel} from '../../../../src/features/network/connections/model.ts';

/** The edges of the whole tree (nothing folded), in a drawing 1000 units wide. */
export const layoutEdgesOf = (tree: ConnectionModel) =>
  connectionLayout(connectionView(tree, {open: new Set(tree.nodes.map(({id}) => id))}), 1000).edges;
