import type { Command } from '../../commands/types.js';
import { translateNow } from '../../i18n/i18n.js';
import type { PickedModel, TreeState } from './treeState.js';

export const TREE_COMMAND_LIMIT = 500;

export function treeCommands(
  state: Pick<TreeState, 'search' | 'open' | 'parentName'>,
  perform: (model: PickedModel) => void,
): Command[] {
  return state
    .search('')
    .filter((node) => node.kind === 'version' && node.viewable && node.urn)
    .slice(0, TREE_COMMAND_LIMIT)
    .map((node) => ({
      id: `tree.open.${node.id}`,
      title: translateNow('docTree.openNamed', { name: node.name }),
      group: translateNow('docTree.commandGroup'),
      icon: 'version' as const,
      keywords: state.parentName(node) ?? '',
      searchOnly: true,
      run: () => state.open(node, perform),
    }));
}
