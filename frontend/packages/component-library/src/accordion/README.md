# `component-library/accordion`

## Consuming This Component

Use [Accordion](Accordion.tsx) and
[FAQAccordion](faqAccordion/FAQAccordion.tsx). They render MUI `Accordion`
items from an `items` array, styled by the `MuiAccordion`,
`MuiAccordionSummary` and `MuiAccordionDetails` entries in
[`styleOverrides/accordion.ts`](../themes/code.org/styleOverrides/accordion.ts).

```javascript
import {Accordion} from '@code-dot-org/component-library/accordion';

import {FAQAccordion} from '@code-dot-org/component-library/accordion';

import {FAQAccordion} from '@code-dot-org/component-library/accordion/faqAccordion';
```

The default export of `accordion` is `Accordion`, and that of
`accordion/faqAccordion` is `FAQAccordion`.

Each summary `<button>` sits in MUI's `<h3>`, so every item is a heading
in the page outline, named by its label. Place the accordion under an
`<h2>`. MUI's `all: unset` keeps a bare `h3` rule off it where MUI's
styles are unlayered, as in apps/; a scoped rule such as `.x h3` still
reaches the item. Under `enableCssLayer`, as in studio's layered mode,
any unlayered `h3` rule wins over the reset.

`MuiAccordion` is not one of these wrappers: it names MUI's own part,
imported as `import {Accordion as MuiAccordion} from '@mui/material'`.

That bare MUI `Accordion` gets the same look from the theme. Pass the
chevron as its `expandIcon`; the theme colors and flips it:

```tsx
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import {
  Accordion as MuiAccordion,
  AccordionDetails,
  AccordionSummary,
  Typography,
} from '@mui/material';
```

```tsx
<MuiAccordion>
  <AccordionSummary
    id="faq-1-summary"
    aria-controls="faq-1-panel"
    expandIcon={
      <FontAwesomeV6Icon iconName="chevron-down" aria-hidden="true" />
    }
  >
    <Typography variant="body2" component="span">
      <Typography variant="strong">Question</Typography>
    </Typography>
  </AccordionSummary>
  <AccordionDetails>
    <Typography variant="body2">Answer</Typography>
  </AccordionDetails>
</MuiAccordion>
```

The bare one keeps MUI's own `role="region"` and height animation, which
the wrapper turns off. Like the wrapper, it puts the summary in MUI's
`<h3>`. MUI names the region only from the summary's `id` and
`aria-controls`; without them the region is unnamed. See
[ACCORDION_MIGRATION_TO_MUI.md](ACCORDION_MIGRATION_TO_MUI.md) for the
migration plan and its deferred changes.

For guidelines on how to use this component and the features it
offers, [visit Storybook](https://code-dot-org.github.io/code-dot-org/component-library-storybook)
(link to be updated once code-dot-org storybook will be public.).
Or run storybook locally and go
to [Accordion / Accordion](http://localhost:6006/?path=/docs/designsystem-accordion-accordion--docs).
