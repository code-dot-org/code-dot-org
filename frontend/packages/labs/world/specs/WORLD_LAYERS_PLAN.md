# Plan: layers are the World's

STATUS: BUILT, November 2026, and seen working in the browser. Supersedes the parts of
specs/LAYERS_PLAN.md and specs/ONE_WORLD_PLAN.md that make a layer a scene's,
and answers "Layers named for the whole project" in
specs/WORLD_AS_DATA_PLAN.md.

A layer is a named depth in the World. The World says which layers there
are, in what order, and how far away each is (its parallax). A scene says
which of its placements are on which layer, and what each layer looks like
while the scene is loaded: its background and its effects. Adding a layer
in any scene adds it to the World, so every scene has it.

A layer also says how its actors are ordered, `list` or `view`
(specs/KART_PLAN.md, "A layer's draw order").

## Why

Today each scene declares its own layers, and loading a scene into the World
rebuilds the World's layer list from that scene's (`World.loadWorldScene`).
Three things follow, all of them awkward:

- A LAYER dropdown in code can offer only the layers of the scene the code is
  in (`sceneLayerOptions`). Screen code and rule code can name none.
- A scene loaded while the game runs cannot bring a layer the World lacks.
- Two levels that both want far hills each make a Hills layer, with two
  ids, and set its parallax twice.

The engine already treats the layer list as fixed once the game is built.
Making it the World's makes that true of the data as well.

## What changes

- **The World's layers** are kept in the Main Screen's data, beside the
  rest of what is the World's (`ScreenData.layers`): back to front, each an
  id, a name and a parallax. `main` is always among them, at the back when
  the list does not place it. A project with no Main Screen has `main`
  alone.
- **A scene's layers** (`SceneDoc.layers`) keep only what is the scene's: per
  layer id, a background and effects. Order, name and parallax are gone
  from the scene. A layer the scene says nothing about is drawn with no
  background and no effects.
- **A placement** still names its layer's id. Ids are minted `layer1`,
  `layer2`, … and never change, so a rename is one edit to the World and
  touches no scene and no block.
- **No two layers share a name**, compared without case or spacing, since
  a learner finds a layer by its name. The layer page refuses a name
  another layer has and says so; Add layer takes the lowest `Layer N` whose
  id and name are both free (`layerNameTaken`).
- **The World ensures a layer exists.** The layers the World has are the
  ones the Main Screen lists, then any id a scene uses that it does not list,
  in front, named by its id: `worldLayersOf` in the editor, `layersFor` in
  the engine as each scene is loaded. A scene brought in from another project
  therefore brings its layers without anything being written; the editor
  writes them into the list the first time the list is edited.
- **Removing a layer** removes it from the World and from every scene: what
  was on it goes to `main`, and each scene's background and effects for it
  are dropped. The editor asks first, saying how many scenes are affected.

## The engine

- The world's module declares the World's layers before anything is
  placed (`WorldBuilder.defineLayer`), from the Main Screen's
  `worldLayers`.
- `loadWorldScene` remakes that list for each scene (`layersFor`), with the
  scene's backgrounds and with no effects, adding any layer the scene uses
  that was not declared. The ids are the same from scene to scene, so the
  driver keeps its containers.
- A layer's effects filter its container in the World's space, as the
  screen's layers' did; the space's layers carry them in `spaceSnapshot`.
- A scene's effects on a layer are rows in the scene's compiled code, as its
  world effects are: `add effect … to ⟨place⟩` (`world_add_place_effect`)
  with the place `layer:<id>`, or `background:<id>` for one set to
  Background only. A learner can name a layer the same way; "this layer"
  and "this layer's background" act on the layer the code runs in.

## The editor

- **The layers are pages**, opened from the strip's Layer properties
  button when the World has more than one; the Toolbox does not list
  them. A layer's page is a side panel like the Scene's and the World's:
  - **Properties**: this scene's background for the layer; then, under a
    heading that says they are the same in every scene, its name and its
    Moves X and Moves Y.
  - **Effects**: this scene's effects on the layer, each with Background
    only.
- **Main has a page beside another layer.** With more than one layer,
  Main is listed with the rest, and its page holds effects on Main alone,
  apart from the others. Alone, it has none: the strip's Layer properties
  opens the Scene page, since an effect on the only layer is an effect on
  the world. Main's background is the Scene's Background either way, shown
  on both pages. The Scene's effects are the world's, which filter every
  layer after they are drawn.
- **The strip** above the stage picks the layer new placements land on.
  Its add, move and remove buttons change the World. It opens a layer's
  page from its Layer properties button rather than from a click on the
  row.
- **Removing a layer** goes through the file acts' host, as deleting an
  actor does (`sceneEditor/layerRemove`, `FileMenus`): it asks in the lab's
  dialog, then replaces the project, so the open scene reads its file again.
- **Code**: a LAYER dropdown offers the World's layers anywhere, and the two
  blocks that name a layer are no longer kept to a scene's code.

## Learned while building

- **The compiler cannot complete the World's list.** A module is cached
  on its own file's contents (`generatedFiles`), so the Main Screen's
  module cannot depend on what the scenes hold. The engine completes the
  list as each scene loads instead.
- **A layer's effects were never drawn in a space.** The engine held them
  and the driver drew them only on the screen's layers, which LAYERS_PLAN
  listed as not built. With one World seen through Viewports, every
  World layer is in a space, so a layer effect drew nothing until the
  space's containers wore them.
- **A row names its layer in extra state.** The layer and background
  effect blocks have no LAYER field; the compiler's rows carry the id in
  `EffectParamsState.layer`, and a learner's row has none and acts where
  its code runs.
- **Main's page and the Scene page overlap** on Main's background. Main's
  page was dropped for that, and put back for the one thing only it says:
  effects on Main alone, which matter once there is another layer.

## Not in this plan

- A layer's settings per scene for parallax: parallax is the World's.
- Dragging layers to reorder them.
- Undo of a change to the World's layers from the scene editor. The World is
  the Main Screen's file, and the scene editor's history is its own file's,
  as it already was for the World's other properties.
