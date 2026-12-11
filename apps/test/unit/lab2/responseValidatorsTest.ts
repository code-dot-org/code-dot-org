import {
  LevelPropertiesMapValidator,
  sourceResponseValidatorFor,
} from '@cdo/apps/lab2/responseValidators';
import {coerceStringBooleans} from '@cdo/apps/lab2/utils';

describe('sourceResponseValidatorFor', () => {
  const multiFile = {source: {folders: {}, files: {}}};
  const stringified = {source: JSON.stringify({blocks: {}})};

  it('rejects a stringified source for a Codebridge lab', () => {
    expect(() => sourceResponseValidatorFor('weblab2')(stringified)).toThrow(
      'Codebridge sources must be a JSON object'
    );
    expect(sourceResponseValidatorFor('pythonlab')(multiFile)).toBe(multiFile);
  });

  it('accepts a stringified source with blocks for a Blockly lab', () => {
    expect(sourceResponseValidatorFor('music')(stringified)).toBe(stringified);
    expect(() =>
      sourceResponseValidatorFor('music')({source: JSON.stringify({})})
    ).toThrow('Missing required field: blocks');
  });

  describe('for Sprite Lab 2', () => {
    const validate = sourceResponseValidatorFor('spritelab');
    const workspace = {blocks: {blocks: [{type: 'spritelab2_whenRun'}]}};

    it('accepts a workspace under source, plain or stringified', () => {
      const plain = {source: workspace, animations: {}};
      expect(validate(plain)).toBe(plain);
      const stringified = {source: JSON.stringify(workspace)};
      expect(validate(stringified)).toBe(stringified);
    });

    it('accepts scenes, each with an id and a workspace of its own', () => {
      const scenes = {
        source: workspace,
        scenes: [
          {id: 'scene-1', name: 'Scene 1', source: workspace},
          {id: 'scene-2', name: 'Scene 2'},
        ],
      };
      expect(validate(scenes)).toBe(scenes);
      const scenesOnly = {scenes: [{id: 'scene-1', source: workspace}]};
      expect(validate(scenesOnly)).toBe(scenesOnly);
    });

    it("rejects classic Sprite Lab's XML string, as a colliding channel holds", () => {
      expect(() =>
        validate({source: '<xml><block type="when_run"></block></xml>'})
      ).toThrow('source is not JSON');
    });

    it('rejects a source or scene that is not a Blockly workspace', () => {
      expect(() => validate({source: {}})).toThrow(
        'source is not a Blockly workspace'
      );
      expect(() =>
        validate({source: workspace, scenes: [{id: 's', source: 'nope'}]})
      ).toThrow('scenes[0].source is not JSON');
    });

    it('rejects a scene without an id, and sources with neither source nor scenes', () => {
      expect(() =>
        validate({source: workspace, scenes: [{name: 'Scene 1'}]})
      ).toThrow('Missing required field: scenes[0].id');
      expect(() => validate({animations: {}})).toThrow(
        'Missing required field: source'
      );
      expect(() => validate({scenes: []})).toThrow(
        'Missing required field: source'
      );
    });
  });

  it('checks only that a source exists for other labs and for no lab', () => {
    expect(sourceResponseValidatorFor('adaptive')(stringified)).toBe(
      stringified
    );
    expect(sourceResponseValidatorFor(null)(multiFile)).toBe(multiFile);
    expect(() => sourceResponseValidatorFor(undefined)({})).toThrow(
      'Missing required field: source'
    );
  });
});

describe('LevelPropertiesMapValidator', () => {
  it('throws an error if the response is an array', () => {
    expect(() => {
      LevelPropertiesMapValidator([]);
    }).toThrow('Level properties map should be an object (received array).');
  });

  it('throws an error if a level properties is not an object', () => {
    expect(() => {
      LevelPropertiesMapValidator({
        '10001': 'invalid',
      });
    }).toThrow('Level properties should be an object (received string).');
  });

  it('throws an error if any level properties is an array', () => {
    expect(() => {
      LevelPropertiesMapValidator({
        '10001': [],
      });
    }).toThrow('Level properties should be an object (received array).');
  });

  it('throws an error if appName is missing from any level properties', () => {
    expect(() => {
      LevelPropertiesMapValidator({
        '10001': {
          otherField: 'value',
        },
      });
    }).toThrow('Missing required field: appName');
  });

  it('converts stringified booleans to actual booleans', () => {
    const levelId = '10001';
    const result = LevelPropertiesMapValidator({
      [levelId]: {
        appName: 'pythonlab',
        isProjectLevel: 'true',
        hideShareAndRemix: 'false',
      },
    });
    expect(result[levelId].isProjectLevel).toBe(true);
    expect(result[levelId].hideShareAndRemix).toBe(false);
  });

  it('returns the validated LevelPropertiesMap', () => {
    const levelId1 = '10001';
    const levelId2 = '10002';
    const result = LevelPropertiesMapValidator({
      [levelId1]: {
        appName: 'pythonlab',
        isProjectLevel: 'true',
        hideShareAndRemix: 'false',
      },
      [levelId2]: {
        appName: 'music',
        showRubric: 'true',
        levelData: {library: 'launch2024'},
      },
    });
    expect(result).toEqual({
      [levelId1]: {
        appName: 'pythonlab',
        isProjectLevel: true,
        hideShareAndRemix: false,
      },
      [levelId2]: {
        appName: 'music',
        showRubric: true,
        levelData: {library: 'launch2024'},
      },
    });
  });
});

describe('coerceStringBooleans', () => {
  it('turns "true" and "false" into booleans and copies the rest', () => {
    const input = {a: 'true', b: 'false', c: 'other', d: {e: 'true'}};
    const output = coerceStringBooleans(input);
    expect(output).toEqual({a: true, b: false, c: 'other', d: {e: 'true'}});
    expect(input.a).toBe('true');
  });
});

describe('LevelPropertiesMapValidator', () => {
  it('coerces string booleans on each level', () => {
    const map = LevelPropertiesMapValidator({
      1: {appName: 'weblab2', hideShareAndRemix: 'false'},
    });
    expect(map[1].hideShareAndRemix).toBe(false);
  });
});
