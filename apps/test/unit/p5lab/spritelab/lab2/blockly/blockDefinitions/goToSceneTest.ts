import {withSceneNames} from '@cdo/apps/p5lab/spritelab/lab2/blockly/blockDefinitions/goToScene';

const SCENES = [
  {id: 'main', name: 'Scene 1'},
  {id: '3f2a9c10-aaaa-bbbb-cccc-0123456789ab', name: 'The "big" castle'},
];

describe('withSceneNames', () => {
  it("puts each scene's name where a go to scene call has its id", () => {
    const code =
      'goToScene("main");\ngoToScene("3f2a9c10-aaaa-bbbb-cccc-0123456789ab");\n';
    expect(withSceneNames(code, SCENES)).toBe(
      'goToScene("Scene 1");\ngoToScene("The \\"big\\" castle");\n'
    );
  });

  it('leaves a scene id alone outside a go to scene call', () => {
    const code = 'spriteSay(({costume: "main"}), "main");\n';
    expect(withSceneNames(code, SCENES)).toBe(code);
  });

  it('leaves a call alone when its scene is not in the list', () => {
    const code = 'goToScene("deleted");\n';
    expect(withSceneNames(code, SCENES)).toBe(code);
  });

  it("does not rename twice when a name is another scene's id", () => {
    const scenes = [
      {id: 'a', name: 'b'},
      {id: 'b', name: 'c'},
    ];
    expect(withSceneNames('goToScene("a");\n', scenes)).toBe(
      'goToScene("b");\n'
    );
  });
});
