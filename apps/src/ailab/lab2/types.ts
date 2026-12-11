import {type Dataset} from '@cdo/apps/ailab/engine';
import {LevelProperties} from '@cdo/apps/lab2/types';

export interface AilabLevelProperties extends LevelProperties {
  /** Stringified JSON describing AI Lab configuration. */
  mode?: string;
  /** Stringified mapping of dynamic instructions key to text. */
  dynamicInstructions?: string;
  /** The datasets that levelbuilders saved and the level can load. */
  storedDatasets?: Dataset[];
}
