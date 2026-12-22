import {
  Accordion as MuiAccordion,
  AccordionDetails,
  AccordionProps as MuiAccordionProps,
  AccordionSummary,
  Typography,
  useMediaQuery,
} from '@mui/material';
import classNames from 'classnames';
import {HTMLAttributes, ReactNode, useId} from 'react';

import FontAwesomeV6Icon from '@/fontAwesomeV6Icon';

import moduleStyles from './accordion.module.scss';

export type AccordionItem = {
  /** React key for the item. It never reaches the DOM, so it may repeat across accordions on one page. */
  id: string;
  /** Summary text. A string renders as body2 strong text; a node renders as is inside the summary
   *  `<button>`, so it must be phrasing content (no `<p>`, `<div>` or headings) and must not be
   *  interactive (no links, buttons or inputs). */
  label: string | ReactNode;
  /** Panel content, mounted and hidden while the item is closed. A string renders as a body2 `<p>`
   *  with 1.25rem padding; a node renders as is, and only its direct `<p>` children get that padding. */
  content: string | ReactNode;
};

export interface AccordionProps extends HTMLAttributes<HTMLDivElement> {
  /** Items in order. All start closed; each opens and closes on its own, on click, Enter or Space,
   *  and MUI animates its panel's height over a time that grows with the content. Under
   *  `prefers-reduced-motion: reduce` it opens and closes at once. */
  items: AccordionItem[];
  /** Class for the root `<div>`, applied after the module class. The root carries no MUI styles,
   *  so a consumer class meets only the 1rem column layout. */
  className?: string;
}

// MUI's Collapse ignores prefers-reduced-motion.
const REDUCED_MOTION_SLOT_PROPS: MuiAccordionProps['slotProps'] = {
  transition: {timeout: 0},
};

/**
 * ###  Status: ```Ready for dev```
 *
 * Design System: Accordion on MUI `Accordion`, one disclosure per item, with
 * the DSCO `items` API. Each summary sits in MUI's `<h3>`, so the accordion
 * belongs under an `<h2>`. Each open panel is a `region` landmark named by
 * its label. The look comes from the `MuiAccordion`, `MuiAccordionSummary`
 * and `MuiAccordionDetails` theme entries. `MuiAccordion`
 * names MUI's own part (`import {Accordion as MuiAccordion} from '@mui/material'`),
 * never this wrapper.
 */
const Accordion: React.FC<AccordionProps> = ({
  items,
  className,
  ...HTMLAttributes
}) => {
  const idPrefix = useId();
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  return (
    <div
      className={classNames(moduleStyles.accordion, className)}
      {...HTMLAttributes}
    >
      {items.map(({id, label, content}, index) => (
        <MuiAccordion
          key={id}
          slotProps={reduceMotion ? REDUCED_MOTION_SLOT_PROPS : undefined}
        >
          <AccordionSummary
            // MUI names the panel's region only from these two props.
            id={`${idPrefix}-${index}-summary`}
            aria-controls={`${idPrefix}-${index}-panel`}
            expandIcon={
              <FontAwesomeV6Icon iconName="chevron-down" aria-hidden="true" />
            }
          >
            {typeof label === 'string' ? (
              <Typography variant="body2" component="span">
                <Typography variant="strong">{label}</Typography>
              </Typography>
            ) : (
              label
            )}
          </AccordionSummary>
          <AccordionDetails>
            {typeof content === 'string' ? (
              <Typography variant="body2">{content}</Typography>
            ) : (
              content
            )}
          </AccordionDetails>
        </MuiAccordion>
      ))}
    </div>
  );
};

export default Accordion;
