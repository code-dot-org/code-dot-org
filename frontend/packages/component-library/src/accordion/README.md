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

Each panel is MUI's `role="region"`, labelled by its summary through ids
the wrapper generates, so an open item is a landmark named by its label.
A closed panel is hidden and is no landmark. Keep labels unique on a
page: two open items with one label are two landmarks of one name, which
axe reports as `landmark-unique`. The generated ids are not a selector
contract; find an item by its role and name.

Each panel opens and closes with MUI's `Collapse` height animation, timed
from the panel's height: about 240ms for a 100px panel. `aria-expanded`
flips at once, but a closing panel stays visible and focusable until the
animation ends. A test or screenshot taken right after a click must wait
for the closed panel to be hidden, or for an open one's
`.MuiCollapse-entered`. Under `prefers-reduced-motion: reduce` the
wrapper opens and closes at once.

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

Like the wrapper, the bare one puts the summary in MUI's `<h3>` and the
panel in a `role="region"`, and animates open and closed; unlike the
wrapper, it animates under `prefers-reduced-motion: reduce` too. MUI
names the region only from the summary's `id` and `aria-controls`. The
wrapper generates both; a bare one without them has an unnamed region.
See
[ACCORDION_MIGRATION_TO_MUI.md](ACCORDION_MIGRATION_TO_MUI.md) for the
migration plan.

For guidelines on how to use this component and the features it
offers, [visit Storybook](https://code-dot-org.github.io/code-dot-org/component-library-storybook)
(link to be updated once code-dot-org storybook will be public.).
Or run storybook locally and go
to [Accordion / Accordion](http://localhost:6006/?path=/docs/designsystem-accordion-accordion--docs).
