# `componentLibrary/slider`

## Consuming This Component

This package exports one styled React component: [Slider](Slider.tsx). You can import it like this:

```javascript
import Slider from '@code-dot-org/component-library/slider';
```

For guidelines on how to use these components and the features they
offer, [visit Storybook](https://code-dot-org.github.io/dsco_)
(link to be updated once code-dot-org storybook will be public.).
Or run storybook locally and go
to [Design System / Slider](http://localhost:9001/?path=/story/designsystem-slider--default-slider).

## Look

`black`, `brand` and `aqua` draw the Figma Slider (16344:15611) and look the
same; `white`, for dark surfaces, keeps its own track and knob colours. `size`
sets the label, value and helper type, `m` by default. `errorMessage` replaces
`helperMessage` and colours the track and knob as an error, except on `white`.
A disabled slider keeps its label and default helper colours, as in Figma,
and drops the error colours.

The colours come from `--slider-*` custom properties set per colour and state in
`slider.module.scss`; the inline gradients only place them.

Figma's numbered stepper ticks (`showStepper`) are not built.
