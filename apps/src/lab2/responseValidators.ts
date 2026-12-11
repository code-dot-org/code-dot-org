import {ResponseValidator} from '@cdo/apps/util/HttpClient';

import {BLOCKLY_LABS, LABS_WITH_JSON_SOURCES} from './constants';
import {
  AppName,
  BlocklySource,
  LevelPropertiesMap,
  MultiFileSource,
  ProjectSources,
} from './types';
import {coerceStringBooleans} from './utils/coerceStringBooleans';

// Validator for Blockly sources.
const BlocklySourceResponseValidator: ResponseValidator<
  ProjectSources
> = response => {
  const blocklyValidator = (responseToValidate: Record<string, unknown>) => {
    // Blockly sources can be stringified or plain JSON.
    let blocklySource = responseToValidate.source as BlocklySource;
    if (typeof responseToValidate.source === 'string') {
      try {
        blocklySource = JSON.parse(responseToValidate.source as string);
      } catch (e) {
        throw new ValidationError('Error parsing JSON: ' + e);
      }
    }
    if (blocklySource.blocks === undefined) {
      throw missingFieldError('blocks');
    }
  };

  return sourceValidatorHelper(response, blocklyValidator);
};

// A Blockly workspace as the lab saves it: JSON, or a JSON string, with a
// `blocks` field. Anything else, such as classic Sprite Lab's XML string,
// is refused.
function assertWorkspace(workspace: unknown, where: string) {
  let parsed = workspace;
  if (typeof workspace === 'string') {
    try {
      parsed = JSON.parse(workspace);
    } catch (e) {
      throw new ValidationError(`${where} is not JSON: ${e}`);
    }
  }
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    (parsed as BlocklySource).blocks === undefined
  ) {
    throw new ValidationError(`${where} is not a Blockly workspace`);
  }
}

// Validator for Sprite Lab 2 sources: a workspace under `source`, or one per
// scene under `scenes`, each scene with an id. Only Lab2 Sprite Lab levels
// load through the Lab2 sources store, so classic levels never reach this.
const SpriteLab2SourceResponseValidator: ResponseValidator<
  ProjectSources
> = response => {
  if (Array.isArray(response)) {
    throw new Error('Source response should be an object (received array).');
  }
  const {source, scenes} = response;
  if (scenes !== undefined) {
    if (!Array.isArray(scenes)) {
      throw new ValidationError('scenes must be an array');
    }
    scenes.forEach((scene, index) => {
      if (typeof scene !== 'object' || scene === null) {
        throw new ValidationError(`scenes[${index}] is not an object`);
      }
      if (typeof scene.id !== 'string' || !scene.id) {
        throw missingFieldError(`scenes[${index}].id`);
      }
      if (scene.source !== undefined) {
        assertWorkspace(scene.source, `scenes[${index}].source`);
      }
    });
  }
  if (source !== undefined) {
    assertWorkspace(source, 'source');
  } else if (!Array.isArray(scenes) || scenes.length === 0) {
    throw missingFieldError('source');
  }
  return response as unknown as ProjectSources;
};

// Validator for Codebridge sources.
const CodebridgeSourceResponseValidator: ResponseValidator<
  ProjectSources
> = response => {
  const codebridgeValidator = (responseToValidate: Record<string, unknown>) => {
    if (typeof responseToValidate.source === 'string') {
      throw new ValidationError('Codebridge sources must be a JSON object');
    }
    const source = responseToValidate.source as MultiFileSource;
    if (!source?.files || !source.folders) {
      throw new ValidationError('Invalid source code');
    }
  };
  return sourceValidatorHelper(response, codebridgeValidator);
};

// Validator for non-Blockly labs that use JSON sources
const JsonSourceResponseValidator: ResponseValidator<
  ProjectSources
> = response => {
  const jsonValidator = (responseToValidate: Record<string, unknown>) => {
    try {
      JSON.parse(responseToValidate.source as string);
    } catch (e) {
      throw new ValidationError('Error parsing JSON: ' + e);
    }
  };

  return sourceValidatorHelper(response, jsonValidator);
};

// Default source validator. This just checks if there is a source field.
const DefaultSourceResponseValidator: ResponseValidator<
  ProjectSources
> = response => {
  return sourceValidatorHelper(response, () => {});
};

/**
 * The sources validator for a lab. The lab is a parameter rather than the
 * page's current lab because a page can load another level's project, and
 * the sources must match that level's lab.
 */
export function sourceResponseValidatorFor(
  appName: AppName | null | undefined
): ResponseValidator<ProjectSources> {
  if (appName === 'pythonlab' || appName === 'weblab2') {
    return CodebridgeSourceResponseValidator;
  } else if (appName === 'spritelab') {
    return SpriteLab2SourceResponseValidator;
  } else if (appName && BLOCKLY_LABS.includes(appName)) {
    return BlocklySourceResponseValidator;
  } else if (appName && LABS_WITH_JSON_SOURCES.includes(appName)) {
    return JsonSourceResponseValidator;
  }
  return DefaultSourceResponseValidator;
}

export const LevelPropertiesMapValidator: ResponseValidator<
  LevelPropertiesMap
> = response => {
  if (Array.isArray(response)) {
    throw new Error(
      'Level properties map should be an object (received array).'
    );
  }

  for (const levelId of Object.keys(response)) {
    const properties = response[levelId] as Record<string, unknown>;
    if (typeof properties !== 'object' || properties === null) {
      throw new Error(
        `Level properties should be an object (received ${typeof properties}).`
      );
    }
    if (Array.isArray(properties)) {
      throw new Error('Level properties should be an object (received array).');
    }
    if (!properties.appName) {
      throw missingFieldError('appName');
    }

    response[levelId] = coerceStringBooleans(properties);
  }

  return response as unknown as LevelPropertiesMap;
};

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';

    // Needed for TypeScript to register this class correctly in ES5
    // https://github.com/Microsoft/TypeScript/wiki/Breaking-Changes#extending-built-ins-like-error-array-and-map-may-no-longer-work
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

function sourceValidatorHelper(
  response: Record<string, unknown> | unknown[],
  appSpecificValidator: (response: Record<string, unknown>) => void
): ProjectSources {
  if (Array.isArray(response)) {
    throw new Error('Source response should be an object (received array).');
  }
  if (!response.source) {
    throw missingFieldError('source');
  }
  appSpecificValidator(response);
  return response as unknown as ProjectSources;
}

function missingFieldError(fieldName: string) {
  return new ValidationError('Missing required field: ' + fieldName);
}
