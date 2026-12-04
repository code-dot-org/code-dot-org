import {ReactNode} from 'react';
import {JsonLd} from 'react-schemaorg';
import type {FAQPage} from 'schema-dts';

import Accordion, {AccordionProps} from './../Accordion';

export type FAQAccordionItem = {
  /** React key for the item. It never reaches the DOM. */
  id: string;
  /** Summary text, rendered as `Accordion` renders a label. */
  label: string | ReactNode;
  /** Plain-text question for the JSON-LD `Question.name`; not rendered. */
  questionString: string;
  /** Panel content, rendered as `Accordion` renders content. */
  content: string | ReactNode;
  /** Answer text for the JSON-LD `Answer.text`; not rendered. HTML markup is escaped into entities. */
  answerString: string;
};

export interface FAQAccordionProps extends AccordionProps {
  /** FAQ items in order: each renders as an `Accordion` item and one JSON-LD `Question`. */
  items: FAQAccordionItem[];
  /** Class for the accordion's root `<div>`; the JSON-LD script is that root's next sibling. */
  className?: string;
}

/**
 * ###  Status: ```Ready for dev```
 *
 * Design System: FAQ Accordion on `Accordion`, plus the FAQPage JSON-LD
 * script Google reads for FAQ rich results
 * (see https://developers.google.com/search/docs/appearance/structured-data/faqpage#json-ld).
 */
const FAQAccordion: React.FC<FAQAccordionProps> = ({
  items,
  className,
  ...HTMLAttributes
}) => (
  <>
    <Accordion items={items} className={className} {...HTMLAttributes} />
    <JsonLd<FAQPage>
      item={{
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: items.map(item => ({
          '@type': 'Question',
          name: item.questionString,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answerString,
          },
        })),
      }}
    />
  </>
);

export default FAQAccordion;
