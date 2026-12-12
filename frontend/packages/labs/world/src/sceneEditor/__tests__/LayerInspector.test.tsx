// A layer's two slots, and the way to a backdrop the project has not got
// (specs/LOOK_PLAN.md).

import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

/** The lab's backdrop library, answered by whatever a test says. */
let imported: string | undefined;
const requestAppearanceImport = vi.fn((kind: string) =>
  Promise.resolve(kind ? imported : undefined),
);
vi.mock('../../appearance/appearanceImport', () => ({
  requestAppearanceImport: (kind: string) => requestAppearanceImport(kind),
}));

const {LayerInspector} = await import('../LayerInspector');
const {IMPORT_SLOT} = await import('../BackgroundField');
const {setFileActHandler} = await import('../../files/fileActs');

const inspector = (
  backgrounds: string[],
  onBackground: (change: object) => void,
) => (
  <LayerInspector
    layer={{id: 'main'}}
    layers={[{id: 'main'}]}
    background={undefined}
    backgrounds={backgrounds}
    onChange={vi.fn()}
    onBackground={onBackground}
    isReadOnly={false}
  />
);

const mount = (backgrounds: string[] = ['sky.png']) => {
  const onBackground = vi.fn();
  const {rerender} = render(inspector(backgrounds, onBackground));
  const pick = (value: string) =>
    fireEvent.change(screen.getByRole('combobox', {name: 'Background'}), {
      target: {value},
    });
  return {onBackground, pick, rerender};
};

describe('a layer’s background', () => {
  it('offers what the project holds, and a way to more', () => {
    mount();
    const options = [
      ...screen.getByRole('combobox', {name: 'Background'}).children,
    ].map(option => (option as HTMLOptionElement).value);
    expect(options).toEqual(['', 'sky.png', IMPORT_SLOT]);
  });

  it('takes a file the project holds straight away', () => {
    const {onBackground, pick} = mount();
    pick('sky.png');
    expect(onBackground).toHaveBeenCalledWith({sprite: 'sky.png'});
    expect(requestAppearanceImport).not.toHaveBeenCalled();
  });

  it('asks the lab for one it has not, and takes it once the project has it', async () => {
    // The import answers before any editor has rendered with the new file,
    // and a save made then is built on the project without it — which undid
    // the import (`useAfterImport`). So the choice waits for the render whose
    // options hold the file, and goes through THAT render's callback.
    imported = 'cave.png';
    const {onBackground, pick, rerender} = mount();
    pick(IMPORT_SLOT);
    expect(requestAppearanceImport).toHaveBeenCalledWith('background');
    await Promise.resolve();
    await Promise.resolve();
    expect(onBackground).not.toHaveBeenCalled();

    const current = vi.fn();
    rerender(inspector(['cave.png', 'sky.png'], current));
    await vi.waitFor(() =>
      expect(current).toHaveBeenCalledWith({sprite: 'cave.png'}),
    );
    expect(onBackground).not.toHaveBeenCalled();
  });

  it('changes nothing when the learner backs out of the library', async () => {
    imported = undefined;
    const {onBackground, pick} = mount();
    pick(IMPORT_SLOT);
    await Promise.resolve();
    expect(onBackground).not.toHaveBeenCalled();
  });

  // The way to the backgrounds themselves, where one is chosen
  // (specs/SHELL_FINISH_PLAN.md, step 4).
  it('opens the chosen one, and shows a new one once it is made', async () => {
    const acts = vi.fn(async (act: {act: string}) =>
      act.act === 'make' ? 'cave.png' : undefined,
    );
    setFileActHandler(acts);
    const onBackground = vi.fn();
    const layer = (backgrounds: string[], on: typeof onBackground) => (
      <LayerInspector
        layer={{id: 'main'}}
        layers={[{id: 'main'}]}
        background={{sprite: 'sky.png'}}
        backgrounds={backgrounds}
        onChange={vi.fn()}
        onBackground={on}
        isReadOnly={false}
      />
    );
    const {rerender} = render(layer(['sky.png'], onBackground));
    fireEvent.click(screen.getByRole('button', {name: 'Edit background'}));
    expect(acts).toHaveBeenCalledWith({
      act: 'open',
      path: 'backgrounds/sky.png',
    });

    fireEvent.click(screen.getByRole('button', {name: 'Backgrounds'}));
    expect(
      screen.getByRole('menuitem', {name: 'Rename Sky…'}),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitem', {name: 'New background…'}));
    expect(acts).toHaveBeenCalledWith({
      act: 'make',
      folder: 'backgrounds',
      open: false,
      answer: 'name',
    });
    const current = vi.fn();
    rerender(layer(['cave.png', 'sky.png'], current));
    await vi.waitFor(() =>
      expect(current).toHaveBeenCalledWith({sprite: 'cave.png'}),
    );
    expect(acts).toHaveBeenCalledWith({
      act: 'open',
      path: 'backgrounds/cave.png',
    });
    setFileActHandler(null);
  });
});

describe('what a layer’s page says is whose', () => {
  it('puts the background under this scene, and the name and movement under every scene', () => {
    const onChange = vi.fn();
    render(
      <LayerInspector
        layer={{id: 'layer1', name: 'Hills'}}
        layers={[{id: 'layer1', name: 'Hills'}, {id: 'main'}]}
        background={undefined}
        backgrounds={[]}
        onChange={onChange}
        onBackground={vi.fn()}
        isReadOnly={false}
      />,
    );
    const headings = screen
      .getAllByRole('heading')
      .map(heading => heading.textContent);
    expect(headings).toEqual(['On this scene', 'On every scene']);
    const name = screen.getByRole('textbox', {name: 'Name'});
    fireEvent.change(name, {target: {value: 'Far hills'}});
    fireEvent.blur(name);
    expect(onChange).toHaveBeenCalledWith({name: 'Far hills'});
  });
});

describe('a layer’s name', () => {
  it('is refused when another layer has it, whatever its case and spacing', () => {
    const onChange = vi.fn();
    render(
      <LayerInspector
        layer={{id: 'layer1', name: 'Hills'}}
        layers={[{id: 'layer1', name: 'Hills'}, {id: 'main'}]}
        background={undefined}
        backgrounds={[]}
        onChange={onChange}
        onBackground={vi.fn()}
        isReadOnly={false}
      />,
    );
    const name = screen.getByRole('textbox', {name: 'Name'});
    fireEvent.change(name, {target: {value: ' ma in '}});
    fireEvent.blur(name);
    expect(onChange).not.toHaveBeenCalled();
    expect(
      screen.getByText('Another layer has this name.'),
    ).toBeInTheDocument();
    fireEvent.change(name, {target: {value: 'Far hills'}});
    fireEvent.blur(name);
    expect(onChange).toHaveBeenCalledWith({name: 'Far hills'});
  });
});
