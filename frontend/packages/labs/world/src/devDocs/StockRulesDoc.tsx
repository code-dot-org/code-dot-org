// The stock rule library at a glance, for whoever is working on it: every
// rule, what it is for, its traits and their blocks, and what needs what.
// A page of the dev harness only (`?rules`); nothing in the lab links here.

import {useEffect, useMemo, useState, type ReactNode} from 'react';

import {
  parseRuleMeta,
  type MemberPart,
  type RuleMeta,
} from '../blockly/ruleMeta';
import {REGIONS, regionHue} from '../progression/regions';
import {loadAllStock, stockContents} from '../rules/stock/contents';
import {STOCK_RULES, type StockRule} from '../rules/stock/index';
import {STOCK_LISTING} from '../rules/stock/listing';
import {BASE_RULES, regionOfRule} from '../rules/stockRuleGroups';

import {allRequired, layoutRuleGraph} from './ruleGraphLayout';
import styles from './stockRulesDoc.module.css';

interface RuleDoc {
  rule: StockRule;
  meta?: RuleMeta;
  purpose?: string;
  regionId?: string;
  hue?: number;
}

const NODE_WIDTH = 150;
const NODE_HEIGHT = 24;
const COLUMN_GAP = 70;
const ROW_GAP = 10;
const PAD = 16;

/** `Collisions#CanCollideTrait` as a reader says it: Can Collide. */
const traitName = (ref: string): string =>
  (ref.split('#').pop() ?? ref)
    .replace(/Trait$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2');

const ruleOf = (ref: string): string | undefined =>
  ref.includes('#') ? ref.split('#')[0] : undefined;

/** A member as its block reads: `is bumped by ⟨what bumped it⟩`. */
const phrase = (member: {name: string; parts?: readonly MemberPart[]}) =>
  member.parts?.length
    ? member.parts
        .map(part =>
          part.kind === 'label'
            ? part.text
            : part.kind === 'param'
              ? `⟨${part.name}⟩`
              : '',
        )
        .filter(Boolean)
        .join(' ')
    : member.name;

/** Bold, code and lists: what a rule's purpose uses of Markdown. */
function Prose({text}: {text: string}) {
  const inline = (line: string): ReactNode[] =>
    line
      .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
      .map((piece, at) =>
        piece.startsWith('**') ? (
          <strong key={at}>{piece.slice(2, -2)}</strong>
        ) : piece.startsWith('`') ? (
          <code key={at}>{piece.slice(1, -1)}</code>
        ) : (
          piece
        ),
      );
  return (
    <>
      {text.split(/\n\s*\n/).map((block, at) => {
        const lines = block.split('\n');
        return lines.every(line => /^\s*[-*] /.test(line)) ? (
          <ul key={at}>
            {lines.map((line, n) => (
              <li key={n}>{inline(line.replace(/^\s*[-*] /, ''))}</li>
            ))}
          </ul>
        ) : (
          <p key={at}>{inline(lines.join(' '))}</p>
        );
      })}
    </>
  );
}

function Members({
  meta,
  traitId,
}: {
  meta: RuleMeta;
  traitId: string | undefined;
}) {
  const mine = <T extends {ownerTraitId?: string; scope: string}>(
    list: readonly T[],
  ) =>
    list.filter(member =>
      traitId ? member.ownerTraitId === traitId : member.scope === 'world',
    );
  const rows: [string, {key: string; text: string; simple?: boolean}[]][] = [
    [
      'Events',
      mine(meta.events).map(event => ({
        key: event.id,
        text: `when ${event.subjectName ? `⟨${event.subjectName}⟩ ` : ''}${phrase(event)}`,
        simple: event.simple,
      })),
    ],
    [
      'Blocks',
      mine(meta.actions).map(action => ({
        key: action.id,
        text: phrase(action),
        simple: action.simple,
      })),
    ],
    [
      'Questions',
      mine(meta.queries)
        .filter(query => query.ref.exportName !== '')
        .map(query => ({
          key: query.id,
          text: phrase(query),
          simple: query.simple,
        })),
    ],
    [
      'Settings',
      mine(meta.properties).map(property => ({
        key: property.id,
        text: `${property.name}${property.readonly ? ' (read only)' : ''}`,
        simple: property.simple,
      })),
    ],
    [
      'Each frame',
      meta.steps
        .filter(step =>
          traitId ? step.ownerTraitId === traitId : !step.ownerTraitId,
        )
        .map(step => ({key: step.id, text: step.name})),
    ],
  ];
  const shown = rows.filter(([, items]) => items.length);
  if (!shown.length) {
    return null;
  }
  return (
    <dl className={styles.members}>
      {shown.map(([label, items]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            {items.map(item => (
              <span key={item.key} className={styles.member}>
                {item.text}
                {item.simple && <span className={styles.simple}>simple</span>}
              </span>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Whether the rule declares anything outside its traits. */
const hasOwn = (meta: RuleMeta): boolean =>
  [meta.events, meta.actions, meta.properties, meta.steps].some(list =>
    list.some(member => member.scope === 'world' && !member.ownerTraitId),
  ) ||
  meta.queries.some(
    query => query.scope === 'world' && query.ref.exportName !== '',
  );

function RuleLink({id}: {id: string}) {
  const rule = STOCK_RULES.find(one => one.id === id);
  return (
    <a className={styles.chip} href={`#rule-${id}`}>
      {rule?.name ?? id}
    </a>
  );
}

function RuleCard({doc, neededBy}: {doc: RuleDoc; neededBy: string[]}) {
  const {rule, meta, purpose} = doc;
  const needs = STOCK_LISTING[rule.id]?.requires ?? [];
  return (
    <section
      id={`rule-${rule.id}`}
      className={styles.card}
      style={doc.hue === undefined ? undefined : {['--hue' as string]: doc.hue}}
    >
      <header className={styles.cardHead}>
        <h3>{rule.name}</h3>
        <span className={styles.ability}>{rule.ability}</span>
        <code className={styles.id}>{rule.id}</code>
        <span className={styles.tag}>for {rule.for}</span>
        {rule.subject === 'camera' && (
          <span className={styles.tag}>on a camera</span>
        )}
        {BASE_RULES.includes(rule.id) && (
          <span className={styles.tag}>not on the shelf</span>
        )}
      </header>
      <p className={styles.summary}>{rule.description}</p>
      {purpose && (
        <details className={styles.purpose}>
          <summary>What it says of itself</summary>
          <Prose text={purpose} />
        </details>
      )}
      <div className={styles.links}>
        <span>Needs</span>
        {needs.length ? needs.map(id => <RuleLink key={id} id={id} />) : '—'}
      </div>
      <div className={styles.links}>
        <span>Needed by</span>
        {neededBy.length
          ? neededBy.map(id => <RuleLink key={id} id={id} />)
          : '—'}
      </div>
      {meta?.traits.map(trait => (
        <div key={trait.id} className={styles.trait}>
          <h4>
            {trait.name}
            {trait.subject === 'camera' && (
              <span className={styles.tag}>camera</span>
            )}
          </h4>
          {trait.description && <p>{trait.description}</p>}
          {trait.requires.length > 0 && (
            <p className={styles.relation}>
              Brings{' '}
              {trait.requires.map(ref => (
                <span key={ref} className={styles.chip}>
                  {traitName(ref)}
                  {ruleOf(ref) && ruleOf(ref) !== rule.name
                    ? ` (${ruleOf(ref)})`
                    : ''}
                </span>
              ))}
            </p>
          )}
          {trait.expects?.length ? (
            <p className={styles.relation}>
              Expects another actor to be{' '}
              {trait.expects.map(ref => (
                <span key={ref} className={styles.chip}>
                  {traitName(ref)}
                </span>
              ))}
            </p>
          ) : null}
          <Members meta={meta} traitId={trait.id} />
        </div>
      ))}
      {meta && hasOwn(meta) && (
        <div className={styles.trait}>
          <h4>The rule’s own</h4>
          <Members meta={meta} traitId={undefined} />
        </div>
      )}
    </section>
  );
}

function Graph({
  docs,
  requires,
  neededBy,
  shown,
}: {
  docs: ReadonlyMap<string, RuleDoc>;
  requires: Readonly<Record<string, readonly string[]>>;
  neededBy: ReadonlyMap<string, string[]>;
  shown: ReadonlySet<string>;
}) {
  const layout = useMemo(() => layoutRuleGraph(requires), [requires]);
  const [focus, setFocus] = useState<string | undefined>();
  const near = useMemo(() => {
    if (!focus) {
      return undefined;
    }
    const up = allRequired(focus, requires);
    const down = new Set<string>();
    const visit = (id: string) =>
      (neededBy.get(id) ?? []).forEach(other => {
        if (!down.has(other)) {
          down.add(other);
          visit(other);
        }
      });
    visit(focus);
    return {up, down};
  }, [focus, requires, neededBy]);
  const place = (id: string) => {
    const node = layout.nodes.get(id)!;
    return {
      x: PAD + node.column * (NODE_WIDTH + COLUMN_GAP),
      y: PAD + node.row * (NODE_HEIGHT + ROW_GAP),
    };
  };
  const width =
    PAD * 2 + layout.columns * (NODE_WIDTH + COLUMN_GAP) - COLUMN_GAP;
  const height = PAD * 2 + layout.rows * (NODE_HEIGHT + ROW_GAP) - ROW_GAP;
  const lit = (id: string) =>
    !near || id === focus || near.up.has(id) || near.down.has(id);
  return (
    <div className={styles.graphWrap}>
      <svg
        className={styles.graph}
        width={width}
        height={height}
        role="img"
        aria-label="Which stock rules need which: each rule is to the right of the rules it needs."
      >
        {Object.entries(requires).flatMap(([id, needs]) =>
          needs
            .filter(other => layout.nodes.has(other))
            .map(other => {
              const from = place(other);
              const to = place(id);
              const x1 = from.x + NODE_WIDTH;
              const y1 = from.y + NODE_HEIGHT / 2;
              const x2 = to.x;
              const y2 = to.y + NODE_HEIGHT / 2;
              const bend = (x2 - x1) / 2;
              // Lit when it is on a path through the rule pointed at.
              const on =
                near &&
                (((id === focus || near.up.has(id)) && near.up.has(other)) ||
                  ((other === focus || near.down.has(other)) &&
                    near.down.has(id)));
              return (
                <path
                  key={`${other}-${id}`}
                  d={`M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`}
                  className={
                    on ? styles.edgeLit : near ? styles.edgeDim : styles.edge
                  }
                />
              );
            }),
        )}
        {[...layout.nodes.keys()].map(id => {
          const {x, y} = place(id);
          const doc = docs.get(id);
          const hue = doc?.hue;
          return (
            <a
              key={id}
              href={`#rule-${id}`}
              onMouseEnter={() => setFocus(id)}
              onMouseLeave={() => setFocus(undefined)}
              onFocus={() => setFocus(id)}
              onBlur={() => setFocus(undefined)}
              className={styles.node}
              style={{opacity: lit(id) && shown.has(id) ? 1 : 0.25}}
            >
              <rect
                x={x}
                y={y}
                width={NODE_WIDTH}
                height={NODE_HEIGHT}
                rx={5}
                style={
                  hue === undefined
                    ? undefined
                    : {
                        fill: `hsl(${hue} 60% 92%)`,
                        stroke: `hsl(${hue} 45% 40%)`,
                      }
                }
                strokeWidth={id === focus ? 2.5 : 1}
              />
              <text x={x + NODE_WIDTH / 2} y={y + NODE_HEIGHT / 2 + 4}>
                {doc?.rule.name ?? id}
              </text>
            </a>
          );
        })}
      </svg>
      <p className={styles.hint}>
        Point at a rule to light what it needs (to its left) and what needs it
        (to its right). Click to read it.
      </p>
    </div>
  );
}

export function StockRulesDoc() {
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState('');
  useEffect(() => {
    void loadAllStock().then(() => setLoaded(true));
  }, []);

  const docs = useMemo(() => {
    const all = new Map<string, RuleDoc>();
    for (const rule of STOCK_RULES) {
      const contents = loaded ? stockContents(rule.id) : undefined;
      let purpose: string | undefined;
      try {
        purpose = contents ? JSON.parse(contents).description : undefined;
      } catch {
        purpose = undefined;
      }
      const region = regionOfRule(rule);
      all.set(rule.id, {
        rule,
        meta: contents
          ? parseRuleMeta(`rules/${rule.id}`, contents)
          : undefined,
        purpose,
        regionId: region?.id,
        hue: region ? regionHue(region.id) : undefined,
      });
    }
    return all;
  }, [loaded]);

  const requires = useMemo(
    () =>
      Object.fromEntries(
        STOCK_RULES.map(rule => [
          rule.id,
          STOCK_LISTING[rule.id]?.requires ?? [],
        ]),
      ),
    [],
  );
  const neededBy = useMemo(() => {
    const by = new Map<string, string[]>();
    for (const [id, needs] of Object.entries(requires)) {
      for (const other of needs) {
        by.set(other, [...(by.get(other) ?? []), id]);
      }
    }
    return by;
  }, [requires]);

  const words = query.trim().toLowerCase();
  const matches = (doc: RuleDoc) =>
    !words ||
    [
      doc.rule.name,
      doc.rule.id,
      doc.rule.ability,
      doc.rule.description,
      ...(doc.meta?.traits.map(trait => trait.name) ?? []),
      ...(doc.meta?.events.map(event => phrase(event)) ?? []),
      ...(doc.meta?.actions.map(action => phrase(action)) ?? []),
    ]
      .join(' ')
      .toLowerCase()
      .includes(words);
  const shown = new Set(
    [...docs.values()].filter(matches).map(doc => doc.rule.id),
  );

  const sections: {title: string; summary?: string; ids: string[]}[] = [
    ...REGIONS.map(region => ({
      title: region.name,
      summary: region.summary,
      ids: STOCK_RULES.filter(
        rule =>
          docs.get(rule.id)?.regionId === region.id &&
          !BASE_RULES.includes(rule.id),
      ).map(rule => rule.id),
    })),
    {
      title: 'Granted by no lesson',
      ids: STOCK_RULES.filter(
        rule => !docs.get(rule.id)?.regionId && !BASE_RULES.includes(rule.id),
      ).map(rule => rule.id),
    },
    {
      title: 'Bases',
      summary:
        'Rules others are written against, brought in by what needs them and never offered on their own.',
      ids: [...BASE_RULES],
    },
  ].filter(section => section.ids.length);

  const traitCount = [...docs.values()].reduce(
    (sum, doc) => sum + (doc.meta?.traits.length ?? 0),
    0,
  );

  return (
    <main className={styles.page}>
      <header className={styles.pageHead}>
        <h1>Stock rules</h1>
        <p>
          {STOCK_RULES.length} rules
          {loaded ? `, ${traitCount} traits` : ', loading their contents…'}.
          Colored by the region of the map that grants each.
        </p>
        <label className={styles.search}>
          Filter
          <input
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="A rule, trait, event or block"
          />
        </label>
      </header>
      <Graph
        docs={docs}
        requires={requires}
        neededBy={neededBy}
        shown={shown}
      />
      {sections.map(section => {
        const ids = section.ids.filter(id => shown.has(id));
        return ids.length ? (
          <section key={section.title} className={styles.group}>
            <h2>{section.title}</h2>
            {section.summary && <p>{section.summary}</p>}
            {ids.map(id => (
              <RuleCard
                key={id}
                doc={docs.get(id)!}
                neededBy={neededBy.get(id) ?? []}
              />
            ))}
          </section>
        ) : null;
      })}
    </main>
  );
}
