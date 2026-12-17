// The Rule Editor: a rule as data (specs/RULE_EDITOR_PLAN.md, step 2).
//
// The side panel holds what has a value: the rule's own properties, then
// each trait's, under the trait's name, which opens the trait. The main area
// says what the rule declares — what it is for, the rules it uses, its
// events, blocks and steps — or, with a trait open, what the trait declares.
// Each event, block and step opens on a page of its own, where what it does
// is written: a rule is never a workspace of blocks to edit as a whole. A
// file the data cannot say whole says so, as an actor's does.

import {Button, Typography} from '@mui/material';
import {
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';

import {BlocklyMarkdown} from '@code-dot-org/blockly';
import {usePrompts, type CustomEditorProps} from '@code-dot-org/codebridge';
import Accordion from '@code-dot-org/component-library/accordion';
import Checkbox from '@code-dot-org/component-library/checkbox';
import SimpleDropdown from '@code-dot-org/component-library/dropdown/simpleDropdown';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import TextField from '@code-dot-org/component-library/textField';
import type {MultiFileSource} from '@code-dot-org/core/api';

import type {ActorMember, Block} from '../../actors/actorData';
import actorStyles from '../../actors/editor/actorEditor.module.css';
import {
  addMember,
  newMember,
  removeMember,
} from '../../actors/editor/memberEdits';
import {MemberPage} from '../../actors/editor/MemberPage';
import type {MemberPalette} from '../../actors/editor/memberPalette';
import {MemberGroup, NamedList} from '../../actors/editor/MembersTab';
import {PropertyForm} from '../../actors/editor/SelfProperty';
import {BUILTIN_RULE_META} from '../../blockly/builtinMeta';
import {buildDomainPalette} from '../../blockly/domainBlocks';
import {eventChoicesIn, type EventChoice} from '../../blockly/eventChoices';
import {projectRuleMetas} from '../../blockly/projectModules';
import {parseRuleMeta, type RuleMeta} from '../../blockly/ruleMeta';
import {JavaScriptButton} from '../../debug/JavaScriptButton';
import {PHASES} from '../../engine/core/phases';
import {requestFileAct} from '../../files/fileActs';
import {fileLabel} from '../../files/fileLabel';
import {useWorldSources} from '../../files/useWorldSources';
import {useScriptStep} from '../../layout/TrailContext';
import {isPicture} from '../../pictures/pictureFiles';
import {fileIdAt, filePath, projectFiles} from '../../runtime/projectFiles';
import sceneStyles from '../../sceneEditor/sceneEditor.module.css';
import {type RuleData, type RuleStep, type RuleTrait} from '../ruleData';
import {
  addProperty,
  addTrait,
  propertyProblem,
  setPropertyReadOnly,
  addUse,
  deleteTrait,
  PROPERTY_TYPES,
  removeUse,
  renameTrait,
  ruleDataOf,
  setAbility,
  setDescription,
  setTraitDescription,
  setTraitSubject,
  traitProblem,
  traitUses,
  type Owner,
} from '../ruleEdits';
import {
  asMemberHost,
  fromMemberHost,
  memberOf,
  renameRuleMember,
  RULE_REPORTS,
  ruleMemberUses,
  rulePalette,
} from '../ruleMembers';
import {
  addReaction,
  reactionAtOf,
  reactionId,
  reactionsOf,
  removeReaction,
  type ReactionAt,
} from '../ruleReactions';
import {resolveRuleContents} from '../ruleReference';
import {
  addStep,
  removeStep,
  renameStep,
  stepAtOf,
  stepId,
  stepOf,
  stepsOf,
  type StepAt,
} from '../ruleSteps';
import {
  RuleHeading,
  RuleHeadingShown,
  RuleTraitOpener,
} from '../switch/RuleHeading';

import {PropertyNotes} from './PropertyNotes';
import {ReactionPage, reactionLabel} from './ReactionPage';
import styles from './ruleEditor.module.css';
import {RulePropertyRow} from './RulePropertyRow';
import {StepPage} from './StepPage';

/** A member as it reads: its words, its values in angle brackets. */
const reading = (member: ActorMember): string =>
  member.parts
    .map(part =>
      part.kind === 'label'
        ? part.text.trim()
        : part.kind === 'param'
          ? `⟨${part.name ?? part.type}⟩`
          : '',
    )
    .filter(Boolean)
    .join(' ');

/** The project's rules as the compiler reads them, built-in ones first. */
function projectRules(source: MultiFileSource): RuleMeta[] {
  const project = Object.entries(projectFiles(source))
    .filter(([path]) => path.endsWith('.rule'))
    .flatMap(([path, contents]) => {
      const meta = parseRuleMeta(path.replace(/\.rule$/, ''), contents);
      return meta ? [meta] : [];
    });
  return [...BUILTIN_RULE_META, ...project];
}

/** Where focus goes in a members list: an Edit by member id, or a New. */
type MemberFocus = Map<string, HTMLButtonElement>;

/** A member as a question about it says it: an event after `when`. */
const memberSays = (member: ActorMember): string =>
  member.kind === 'event' ? `when ${reading(member)}` : reading(member);

/** A step as a question about it says it: its name and when it runs. */
const stepSays = (step: RuleStep): string =>
  `${step.name}, ${stepMoment(step)}`;

/** An id for a list's heading: a trait's name may hold spaces. */
const headingIdOf = (modulePath: string, owner: Owner, list: string) =>
  `${modulePath}-${owner ?? ''}-${list}-heading`.replace(/[^\w-]/g, '_');

/** Who a definition's members are about, as their notes say it. */
const whose = (owner: Owner): string =>
  owner ? `an actor with ${owner}` : 'this rule';

/**
 * One kind of member, drawn as the Actor Editor draws its own
 * (`MemberGroup`): each as the block it makes, with Edit and Delete, and a
 * way to make one.
 */
const MemberList = ({
  kind,
  owner,
  members,
  modulePath,
  palette,
  isReadOnly,
  buttons,
  onEdit,
  onDelete,
  onNew,
}: {
  kind: 'event' | 'block';
  owner: Owner;
  members: readonly ActorMember[];
  modulePath: string;
  palette: MemberPalette;
  isReadOnly: boolean;
  buttons: MemberFocus;
  onEdit: (member: ActorMember) => void;
  onDelete: (member: ActorMember) => void;
  onNew: () => void;
}) =>
  // Read-only, an empty section says only what could be added.
  isReadOnly && !members.length ? null : (
    <MemberGroup
      heading={kind === 'event' ? 'Events' : 'Blocks'}
      headingId={headingIdOf(modulePath, owner, kind)}
      empty={
        kind === 'event'
          ? `No events yet. An event is something that happens to ${whose(owner)}, which any file can hear and handle.`
          : `No blocks yet. A block is something ${whose(owner)} does, written once and used anywhere.`
      }
      add={kind === 'event' ? 'New event' : 'New block'}
      members={members}
      subject=""
      palette={palette}
      isReadOnly={isReadOnly}
      onEdit={onEdit}
      onDelete={onDelete}
      onNew={onNew}
      refs={buttons}
      newKey={`new-${kind}:${owner ?? ''}`}
    />
  );

/** When a step runs, as the Actor Editor says its own (`actorMoment`). */
const stepMoment = (step: RuleStep): string => {
  const phase = PHASES.find(one => one.id === step.phase);
  return step.phase
    ? `each frame, during ${phase?.name ?? step.phase}`
    : 'each frame';
};

/** A definition's steps, as the Actor Editor lists its own (`NamedList`). */
const StepList = ({
  owner,
  steps,
  modulePath,
  isReadOnly,
  buttons,
  onEdit,
  onDelete,
  onNew,
}: {
  owner: Owner;
  steps: readonly RuleStep[];
  modulePath: string;
  isReadOnly: boolean;
  buttons: MemberFocus;
  onEdit: (at: number) => void;
  onDelete: (at: number) => void;
  onNew: () => void;
}) =>
  isReadOnly && !steps.length ? null : (
    <NamedList
      heading="Every frame"
      headingId={headingIdOf(modulePath, owner, 'steps')}
      empty={`Nothing yet. A step is work ${whose(owner)} does once a frame, in the moment it names.`}
      rows={steps.map((step, at) => ({
        key: `${step.name}-${at}`,
        name: step.name,
        detail: stepMoment(step),
        focus: stepId({owner, at}),
        edit: () => onEdit(at),
        remove: isReadOnly ? undefined : () => onDelete(at),
      }))}
      add={{label: 'New step', focus: `new-step:${owner ?? ''}`, act: onNew}}
      isReadOnly={isReadOnly}
      refs={buttons}
    />
  );

const ReactionList = ({
  trait,
  reactions,
  choices,
  modulePath,
  isReadOnly,
  buttons,
  onEdit,
  onDelete,
  onNew,
}: {
  trait: string;
  reactions: readonly Block[];
  choices: readonly EventChoice[];
  modulePath: string;
  isReadOnly: boolean;
  buttons: MemberFocus;
  onEdit: (at: number) => void;
  onDelete: (at: number) => void;
  onNew: () => void;
}) =>
  isReadOnly && !reactions.length ? null : (
    <NamedList
      heading="Reactions"
      headingId={headingIdOf(modulePath, trait, 'reactions')}
      empty={`Nothing yet. A reaction is what each actor with ${trait} does when an event reaches it, with no code in the actor.`}
      rows={reactions.map((hat, at) => ({
        key: `${hat.type}-${at}`,
        name: reactionLabel(choices, hat.type),
        detail: hat.next ? `for each actor with ${trait}` : 'does nothing yet',
        focus: reactionId({trait, at}),
        edit: () => onEdit(at),
        remove: isReadOnly ? undefined : () => onDelete(at),
      }))}
      add={
        choices.length
          ? {label: 'New reaction', focus: `new-reaction:${trait}`, act: onNew}
          : undefined
      }
      isReadOnly={isReadOnly}
      refs={buttons}
    />
  );

/**
 * What a definition uses: the rules a rule needs, or the traits a trait
 * does, each with a way to stop, and a way to add one.
 */
const Uses = ({
  title,
  uses,
  options,
  nameOf,
  isReadOnly,
  onAdd,
  onRemove,
  onOpen,
}: {
  title: string;
  uses: readonly string[];
  options: ReadonlyArray<{value: string; text: string}>;
  nameOf: (used: string) => string;
  isReadOnly: boolean;
  onAdd: (used: string) => void;
  onRemove: (used: string) => void;
  /** Open what is used, where it can be. */
  onOpen?: (used: string) => void;
}) => {
  const offered = options.filter(option => !uses.includes(option.value));
  const [chosen, setChosen] = useState('');
  if (isReadOnly && !uses.length) {
    return null;
  }
  return (
    <section aria-label={title}>
      <Typography variant="h5" component="h3">
        {title}
      </Typography>
      {uses.length ? (
        <ul className={styles.list}>
          {uses.map(used => (
            <li key={used} className={styles.item}>
              {onOpen ? (
                <Button
                  variant="text"
                  size="small"
                  className={styles.useLink}
                  onClick={() => onOpen(used)}
                >
                  {nameOf(used)}
                </Button>
              ) : (
                <Typography variant="body3" component="span">
                  {nameOf(used)}
                </Typography>
              )}
              {!isReadOnly && (
                <Button
                  variant="text"
                  size="extraSmall"
                  aria-label={`Stop using ${nameOf(used)}`}
                  onClick={() => onRemove(used)}
                >
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Typography variant="body3" component="p" className={styles.note}>
          None.
        </Typography>
      )}
      {!isReadOnly && offered.length > 0 && (
        <div className={styles.pick}>
          <SimpleDropdown
            name={`${title}-add`}
            labelText={`Add to ${title.toLowerCase()}`}
            size="s"
            selectedValue={chosen}
            items={[{value: '', text: '(choose)'}, ...offered]}
            onChange={(event: ChangeEvent<HTMLSelectElement>) =>
              setChosen(event.target.value)
            }
          />
          <Button
            variant="outlined"
            color="secondary"
            size="small"
            disabled={!chosen}
            onClick={() => {
              onAdd(chosen);
              setChosen('');
            }}
          >
            Add
          </Button>
        </div>
      )}
    </section>
  );
};

/**
 * What a rule is for: markdown, drawn, and edited as plain text on Edit.
 * Done, or Escape, draws it again and puts focus back on Edit.
 */
const Prose = ({
  id,
  label,
  value,
  isReadOnly,
  onValue,
}: {
  id: string;
  label: string;
  value: string;
  isReadOnly: boolean;
  onValue: (text: string) => void;
}) => {
  const [editing, setEditing] = useState(false);
  const editRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const backToEdit = useRef(false);
  useEffect(() => {
    if (editing) {
      boxRef.current?.focus();
    } else if (backToEdit.current) {
      backToEdit.current = false;
      editRef.current?.focus();
    }
  }, [editing]);
  const done = () => {
    backToEdit.current = true;
    setEditing(false);
  };
  if (editing && !isReadOnly) {
    return (
      <div className={styles.field}>
        <label htmlFor={id}>
          <Typography variant="body4" component="span">
            {label}
          </Typography>
        </label>
        <textarea
          id={id}
          className={styles.prose}
          ref={boxRef}
          value={value}
          aria-describedby={`${id}-hint`}
          onChange={event => onValue(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              done();
            }
          }}
        />
        <Typography variant="body4" id={`${id}-hint`}>
          Markdown: **bold**, *italic*, `code`, a blank line between paragraphs.
        </Typography>
        <Button
          variant="text"
          size="extraSmall"
          className={styles.proseToggle}
          onClick={done}
        >
          Done
        </Button>
      </div>
    );
  }
  return (
    <div className={styles.field} role="group" aria-labelledby={`${id}-label`}>
      <Typography variant="body4" component="span" id={`${id}-label`}>
        {label}
      </Typography>
      {value.trim() ? (
        <div className={styles.proseDrawn}>
          <BlocklyMarkdown content={value} />
        </div>
      ) : (
        <Typography variant="body3" className={styles.proseEmpty}>
          Nothing written yet.
        </Typography>
      )}
      {!isReadOnly && (
        <Button
          ref={editRef}
          variant="text"
          size="extraSmall"
          className={styles.proseToggle}
          aria-label={`Edit ${label.toLowerCase()}`}
          onClick={() => setEditing(true)}
        >
          Edit
        </Button>
      )}
    </div>
  );
};

/** A trait's rename, said in place, and its delete. */
const TraitActions = ({
  name,
  problemOf,
  onRename,
  onDelete,
}: {
  name: string;
  problemOf: (name: string) => string | undefined;
  onRename: (name: string) => void;
  onDelete: () => void;
}) => {
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(name);
  const problem = draft.trim() === name ? undefined : problemOf(draft);
  if (!renaming) {
    return (
      <div className={styles.acts}>
        <Button
          variant="text"
          size="small"
          aria-label={`Rename ${name}`}
          onClick={() => {
            setDraft(name);
            setRenaming(true);
          }}
        >
          Rename
        </Button>
        <Button
          variant="text"
          size="small"
          aria-label={`Delete ${name}`}
          onClick={onDelete}
        >
          Delete
        </Button>
      </div>
    );
  }
  const save = () => {
    if (!problem) {
      setRenaming(false);
      if (draft.trim() !== name) {
        onRename(draft);
      }
    }
  };
  return (
    <div className={styles.add} role="group" aria-label={`Rename ${name}`}>
      <TextField
        name={`trait-${name}-rename`}
        label="Name"
        size="s"
        value={draft}
        errorMessage={problem}
        onChange={(event: ChangeEvent<HTMLInputElement>) =>
          setDraft(event.target.value)
        }
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
          if (event.key === 'Enter') {
            save();
          } else if (event.key === 'Escape') {
            setRenaming(false);
          }
        }}
      />
      <div className={styles.acts}>
        <Button
          variant="outlined"
          color="secondary"
          size="small"
          disabled={Boolean(problem)}
          onClick={save}
        >
          Save name
        </Button>
        <Button variant="text" size="small" onClick={() => setRenaming(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
};

/**
 * A way to add a property to a definition: Add property, then the name and
 * kind an actor's own is made with (`PropertyForm`), and whether only the
 * rule sets it.
 */
const AddProperty = ({
  owner,
  data,
  onEdit,
}: {
  owner: Owner;
  data: RuleData;
  onEdit: (data: RuleData) => void;
}) => {
  const [open, setOpen] = useState(false);
  const [onlyRule, setOnlyRule] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState<string>();
  useEffect(() => {
    if (focus) {
      root.current?.querySelector<HTMLElement>(focus)?.focus();
      setFocus(undefined);
    }
  }, [focus, open]);
  const id = `rule-${owner ?? 'own'}-new`;
  return (
    <div ref={root}>
      {open ? (
        <PropertyForm
          name={id}
          label={`New property for ${owner ?? data.name}`}
          initialName=""
          initialType="number"
          kinds={PROPERTY_TYPES}
          submit="Add"
          problem={name => propertyProblem(data, name)}
          extra={
            <Checkbox
              name={`${id}-readonly`}
              label="Only this rule sets it"
              size="s"
              checked={onlyRule}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                setOnlyRule(event.target.checked)
              }
            />
          }
          onSubmit={(name, type) => {
            let next = addProperty(data, owner, name, type);
            if (next !== data && onlyRule) {
              next = setPropertyReadOnly(next, owner, name, true);
            }
            if (next !== data) {
              onEdit(next);
            }
            setOpen(false);
            setOnlyRule(false);
            setFocus('[data-add-property]');
          }}
          onCancel={() => {
            setOpen(false);
            setFocus('[data-add-property]');
          }}
        />
      ) : (
        <div className={styles.acts}>
          <Button
            variant="outlined"
            color="secondary"
            size="small"
            data-add-property
            aria-label={`Add a property to ${owner ?? data.name}`}
            onClick={() => {
              setOpen(true);
              setFocus('input');
            }}
          >
            Add property
          </Button>
        </div>
      )}
    </div>
  );
};

/** A way to add a trait: Add trait, then its name, with Add and Cancel. */
const AddTrait = ({
  data,
  fileId,
  onAdd,
}: {
  data: RuleData;
  fileId: string;
  onAdd: (name: string) => void;
}) => {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState<string>();
  useEffect(() => {
    if (focus) {
      root.current?.querySelector<HTMLElement>(focus)?.focus();
      setFocus(undefined);
    }
  }, [focus, open]);
  const problem = name.trim() ? traitProblem(data, name) : undefined;
  const close = () => {
    setOpen(false);
    setName('');
    setFocus('[data-add-trait]');
  };
  const add = () => {
    if (name.trim() && !problem) {
      onAdd(name.trim());
      setOpen(false);
      setName('');
    }
  };
  return (
    <div ref={root} className={styles.addTrait}>
      {open ? (
        <div className={styles.add} role="group" aria-label="New trait">
          <TextField
            name={`${fileId}-new-trait`}
            label="Name"
            size="s"
            value={name}
            errorMessage={problem}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              setName(event.target.value)
            }
            onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
              if (event.key === 'Enter') {
                add();
              } else if (event.key === 'Escape') {
                close();
              }
            }}
          />
          <div className={styles.acts}>
            <Button
              variant="outlined"
              color="secondary"
              size="small"
              disabled={!name.trim() || Boolean(problem)}
              onClick={add}
            >
              Add
            </Button>
            <Button variant="text" size="small" onClick={close}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className={styles.acts}>
          <Button
            variant="outlined"
            color="secondary"
            size="small"
            data-add-trait
            onClick={() => {
              setOpen(true);
              setFocus('input');
            }}
          >
            Add trait
          </Button>
        </div>
      )}
    </div>
  );
};

export const RuleEditor = (props: CustomEditorProps) => {
  const {fileId, initialContents, isReadOnly, onChange} = props;
  const {currentSources, replaceSources} = useWorldSources();
  const [script, setScript, onTrail] = useScriptStep(fileId);

  // The file as last written here, and as the project holds it: a change
  // from outside (a rename elsewhere) is taken up, and an echo of a write
  // made here is not a change.
  const [contents, setContents] = useState(initialContents);
  const written = useRef(initialContents);
  useEffect(() => {
    if (initialContents !== written.current) {
      written.current = initialContents;
      setContents(initialContents);
    }
  }, [initialContents]);
  const write = (next: string) => {
    if (next === written.current) {
      return;
    }
    written.current = next;
    setContents(next);
    onChange(next);
  };
  const data = ruleDataOf(contents);
  const edit = (next: RuleData) => {
    if (data && next !== data) {
      write(JSON.stringify(next, null, 2));
    }
  };

  const rules = useMemo(
    () => projectRules(currentSources.source),
    [currentSources],
  );
  const headingShown = useContext(RuleHeadingShown);
  const opener = useContext(RuleTraitOpener);
  const openElsewhere = (rulePath: string, trait?: string) => {
    if (opener) {
      opener(rulePath, trait);
      return;
    }
    const other = fileIdAt(currentSources.source, `${rulePath}.rule`);
    if (other) {
      void requestFileAct({act: 'open', fileId: other});
    }
  };

  // Focus follows the trait: its view's heading on opening, and its name in
  // the panel on the way back.
  const heading = useRef<HTMLHeadingElement>(null);
  // A definition's summary in the panel, by trait name, '' for the rule's.
  const traitButtons = useRef(new Map<string, HTMLElement>());
  const panel = useRef<HTMLDivElement>(null);
  const returnTo = useRef<string | null>(null);
  const openTrait = script?.kind === 'trait' ? script.id : null;
  useEffect(() => {
    if (openTrait) {
      returnTo.current = openTrait;
      heading.current?.focus();
    } else if (returnTo.current !== null) {
      // '' is the rule's own name, where a deleted trait's focus goes.
      traitButtons.current.get(returnTo.current)?.focus();
      returnTo.current = null;
    }
  }, [openTrait]);

  // The definition shown has its accordion open, however it came to be
  // shown: a new trait, the trail, or its own summary.
  // After the press that chose it, whose own toggle comes last.
  useEffect(() => {
    const timer = setTimeout(() => {
      const summary = traitButtons.current.get(openTrait ?? '');
      const details = summary?.parentElement;
      if (details instanceof HTMLDetailsElement && !details.open) {
        details.open = true;
      }
    });
    return () => clearTimeout(timer);
  }, [openTrait, contents]);

  /** A change made to the data as the file now holds it, not as last drawn. */
  const update = (change: (now: RuleData) => RuleData) => {
    const now = ruleDataOf(written.current);
    const next = now && change(now);
    if (now && next !== now) {
      write(JSON.stringify(next, null, 2));
    }
  };
  // The project as it is when a page is left, which is after its last render.
  const sources = useRef(currentSources);
  sources.current = currentSources;
  const {confirm} = usePrompts();
  /** The member just made, whose page opens on its design. */
  const [fresh, setFresh] = useState<string | null>(null);
  // Focus comes back to the member's Edit, or to a New where it has gone.
  const memberButtons = useRef<MemberFocus>(new Map());
  const [returnToMember, setReturnToMember] = useState<string | null>(null);
  const openId =
    script?.kind === 'member' ||
    script?.kind === 'step' ||
    script?.kind === 'reaction'
      ? script.id
      : null;
  const modulePath = (filePath(currentSources.source, fileId) ?? '').replace(
    /\.rule$/,
    '',
  );
  // The blocks the rule's members make, for the lists and a member's page,
  // minted again only when the file's text changes.
  const listPalette = useMemo(
    () => rulePalette(modulePath, resolveRuleContents(contents)),
    [modulePath, contents],
  );
  const palette = openId ? listPalette : undefined;
  // The events a reaction may answer: what an actor's file may handle, since
  // a reaction is a handler every wearer has. A rule's own toolbox offers no
  // rule's events at all.
  const reactionChoices = useMemo(() => {
    const files = projectFiles(currentSources.source);
    const offered = buildDomainPalette(projectRuleMetas(files), {
      ownRuleModule: modulePath,
      fileKind: 'actor',
    });
    return eventChoicesIn(offered.toolbox, offered.blocks);
  }, [currentSources.source, modulePath]);
  useEffect(() => {
    if (!openId && returnToMember) {
      memberButtons.current.get(returnToMember)?.focus();
      setReturnToMember(null);
    }
  }, [openId, returnToMember]);

  if (!data) {
    return (
      <div className={styles.editor}>
        <Typography variant="body3" className={styles.note}>
          This rule’s file cannot be read.
        </Typography>
      </div>
    );
  }

  const openMember = (member: ActorMember, owner: Owner) => {
    setReturnToMember(member.id);
    setScript({
      kind: 'member',
      id: member.id,
      ...(owner ? {trait: owner} : {}),
    });
  };
  const makeMember = (kind: 'event' | 'block', owner: Owner) => {
    const host = asMemberHost(data, owner);
    const member = newMember(host, kind);
    edit(fromMemberHost(data, addMember(host, member), owner));
    setFresh(member.id);
    openMember(member, owner);
  };
  const deleteMember = async (member: ActorMember, owner: Owner) => {
    const said = memberSays(member);
    const uses = ruleMemberUses(currentSources.source, data.name, member)
      .filter(id => id !== fileId)
      .map(id => fileLabel(currentSources.source.files[id]));
    if (
      !(await confirm({
        title: `Delete ${member.kind === 'event' ? 'event' : 'block'}`,
        message: uses.length
          ? `Delete “${said}”? The code in ${uses.join(', ')} uses it, ` +
            'and will stop working where it does.'
          : `Delete “${said}”? No other file uses it.`,
      }))
    ) {
      return;
    }
    const definition =
      owner === null
        ? data
        : (data.traits ?? []).find(one => one.name === owner);
    const mine = (definition?.members ?? []).filter(
      one => one.kind === member.kind,
    );
    const at = mine.findIndex(one => one.id === member.id);
    const next = mine[at + 1] ?? mine[at - 1];
    const host = asMemberHost(data, owner);
    edit(fromMemberHost(data, removeMember(host, member.id), owner));
    setReturnToMember(next?.id ?? `new-${member.kind}:${owner ?? ''}`);
  };

  const openStep = (place: StepAt) => {
    setReturnToMember(stepId(place));
    setScript({
      kind: 'step',
      id: stepId(place),
      ...(place.owner ? {trait: place.owner} : {}),
    });
  };
  const makeStep = (owner: Owner) => {
    const made = addStep(data, owner);
    edit(made.data);
    openStep(made.place);
  };
  /** Deleted from its own page, the page closes onto what holds it. */
  const deleteStep = async (place: StepAt, fromPage = false) => {
    const step = stepOf(data, place);
    if (
      !step ||
      !(await confirm({
        title: 'Delete step',
        message: `Delete “${stepSays(step)}”? What it does goes with it.`,
      }))
    ) {
      return;
    }
    if (fromPage) {
      setScript(place.owner ? {kind: 'trait', id: place.owner} : null);
    }
    const left = stepsOf(data, place.owner).length - 1;
    edit(removeStep(data, place));
    setReturnToMember(
      left > 0
        ? stepId({owner: place.owner, at: Math.min(place.at, left - 1)})
        : `new-step:${place.owner ?? ''}`,
    );
  };

  const openReaction = (place: ReactionAt) => {
    setReturnToMember(reactionId(place));
    setScript({kind: 'reaction', id: reactionId(place), trait: place.trait});
  };
  const makeReaction = (trait: string) => {
    const made = addReaction(data, trait, reactionChoices[0].type);
    edit(made.data);
    openReaction(made.place);
  };
  const deleteReaction = async (place: ReactionAt, fromPage = false) => {
    const hat = reactionsOf(data, place.trait)[place.at];
    if (
      !hat ||
      !(await confirm({
        title: 'Delete reaction',
        message: `Delete the reaction to “${reactionLabel(reactionChoices, hat.type)}”? What it does goes with it.`,
      }))
    ) {
      return;
    }
    if (fromPage) {
      setScript({kind: 'trait', id: place.trait});
    }
    const left = reactionsOf(data, place.trait).length - 1;
    edit(removeReaction(data, place));
    setReturnToMember(
      left > 0
        ? reactionId({trait: place.trait, at: Math.min(place.at, left - 1)})
        : `new-reaction:${place.trait}`,
    );
  };
  const openedReaction =
    script?.kind === 'reaction' ? reactionAtOf(data, script.id) : undefined;
  if (openedReaction) {
    return (
      <div className={styles.code}>
        {!onTrail && (
          <div className={styles.codeHeader}>
            <Button
              variant="text"
              size="extraSmall"
              startIcon={
                <FontAwesomeV6Icon iconName="arrow-left" iconStyle="solid" />
              }
              onClick={() =>
                setScript({kind: 'trait', id: openedReaction.trait})
              }
            >
              {openedReaction.trait}
            </Button>
          </div>
        )}
        <ReactionPage
          key={reactionId(openedReaction)}
          data={data}
          place={openedReaction}
          choices={reactionChoices}
          fileId={fileId}
          isReadOnly={isReadOnly}
          onUpdate={update}
          onDelete={() => void deleteReaction(openedReaction, true)}
        />
      </div>
    );
  }

  const openedStep =
    script?.kind === 'step' ? stepAtOf(data, script.id) : undefined;
  if (openedStep) {
    return (
      <div className={styles.code}>
        {!onTrail && (
          <div className={styles.codeHeader}>
            <Button
              variant="text"
              size="extraSmall"
              startIcon={
                <FontAwesomeV6Icon iconName="arrow-left" iconStyle="solid" />
              }
              onClick={() =>
                setScript(
                  openedStep.owner
                    ? {kind: 'trait', id: openedStep.owner}
                    : null,
                )
              }
            >
              {openedStep.owner ?? data.name}
            </Button>
          </div>
        )}
        <StepPage
          key={stepId(openedStep)}
          data={data}
          place={openedStep}
          fileId={fileId}
          isReadOnly={isReadOnly}
          onUpdate={update}
          onDelete={() => void deleteStep(openedStep, true)}
          onLeave={(from, to) => {
            const now = sources.current;
            const source = renameStep(now.source, data.name, from, to);
            if (source !== now.source) {
              replaceSources({...now, source});
            }
          }}
        />
      </div>
    );
  }

  const deleteTraitHere = async (name: string) => {
    const uses = traitUses(currentSources.source, fileId, data.name, name).map(
      id => fileLabel(currentSources.source.files[id]),
    );
    if (
      !(await confirm({
        title: 'Delete trait',
        message:
          `Delete ${name}, with its properties, events, blocks and steps? ` +
          (uses.length
            ? `${uses.join(', ')} name it, and will stop working where they do.`
            : 'Nothing else names it.'),
      }))
    ) {
      return;
    }
    edit(deleteTrait(data, name));
    // Back to the rule, with focus on its name.
    returnTo.current = '';
    setScript(null);
  };

  const opened =
    script?.kind === 'member' && openId ? memberOf(data, openId) : undefined;
  if (opened) {
    const {member, owner} = opened;
    return (
      <div className={styles.code}>
        {!onTrail && (
          <div className={styles.codeHeader}>
            <Button
              variant="text"
              size="extraSmall"
              startIcon={
                <FontAwesomeV6Icon iconName="arrow-left" iconStyle="solid" />
              }
              onClick={() =>
                setScript(owner ? {kind: 'trait', id: owner} : null)
              }
            >
              {owner ?? data.name}
            </Button>
          </div>
        )}
        <MemberPage
          key={member.id}
          data={asMemberHost(data, owner)}
          member={member}
          contents=""
          modulePath={modulePath}
          fileId={fileId}
          isNew={member.id === fresh}
          isReadOnly={isReadOnly}
          language="rule"
          palette={palette}
          reports={member.kind === 'block' ? RULE_REPORTS : undefined}
          wearsFrom={[data.name, ...(data.uses ?? [])]}
          namesSubject={
            member.kind === 'event' &&
            Boolean(owner) &&
            data.traits?.find(trait => trait.name === owner)?.subject !==
              'camera'
          }
          onUpdate={change =>
            update(now =>
              fromMemberHost(now, change(asMemberHost(now, owner)), owner),
            )
          }
          onLeave={(before, after) => {
            const now = sources.current;
            const source = renameRuleMember(
              now.source,
              data.name,
              before,
              after,
            );
            if (source !== now.source) {
              replaceSources({...now, source});
            }
          }}
        />
      </div>
    );
  }

  const trait = openTrait
    ? (data.traits ?? []).find(one => one.name === openTrait)
    : undefined;
  const pictures = Object.values(currentSources.source.files)
    .filter(file => file.url && !isPicture(file))
    .map(file => file.name);

  // A trait it needs, by `<Rule>#<Export>`: this rule's opens here; another
  // rule's opens in that rule (`RuleTraitOpener`).
  const openUsedTrait = (used: string) => {
    const [ruleName, exportName] = used.split('#');
    const owner = rules.find(rule => rule.name === ruleName);
    const named = owner?.traits.find(one => one.ref.exportName === exportName);
    if (!owner || !named) {
      return;
    }
    if (owner.name === data.name) {
      setScript({kind: 'trait', id: named.name});
    } else if (owner.modulePath) {
      openElsewhere(owner.modulePath, named.name);
    }
  };
  const ruleOptions = rules
    .filter(rule => rule.name !== data.name)
    .map(rule => ({value: rule.name, text: rule.name}));
  const traitNames = new Map<string, string>(
    rules.flatMap(rule =>
      rule.traits.map(
        one => [`${rule.name}#${one.ref.exportName}`, one.name] as const,
      ),
    ),
  );
  const traitOptions = [...traitNames]
    .filter(([, name]) => !(trait && name === trait.name))
    .map(([value, text]) => ({value, text}));

  const propertyRows = (owner: Owner, definition: RuleData | RuleTrait) =>
    (definition.properties ?? []).map(property => (
      <RulePropertyRow
        key={property.name}
        property={property}
        owner={owner}
        data={data}
        fileId={fileId}
        source={currentSources.source}
        onEdit={edit}
        // A rename reaches other files, so the project is replaced, and the
        // editors open on them read it again.
        onProject={source => replaceSources({...currentSources, source})}
        isReadOnly={isReadOnly}
        pictures={pictures}
      />
    ));

  /** One definition's accordion: its name, then its properties and Add. */
  const definitionItem = (owner: Owner, definition: RuleData | RuleTrait) => {
    const shown = owner === (trait?.name ?? null);
    const name = owner ?? data.name;
    return {
      id: owner ?? '',
      label: (
        <Typography
          variant="body2"
          component="span"
          data-definition={owner ?? ''}
          aria-current={shown ? 'true' : undefined}
          className={shown ? styles.shown : undefined}
          ref={(element: HTMLElement | null) => {
            const summary = element?.closest('summary');
            if (summary) {
              traitButtons.current.set(owner ?? '', summary);
            } else {
              traitButtons.current.delete(owner ?? '');
            }
          }}
        >
          <strong>{name}</strong>
        </Typography>
      ),
      content: (
        <div className={sceneStyles.inspectorGroup}>
          {(definition.properties ?? []).length === 0 && (
            <Typography variant="body3" component="p" className={styles.note}>
              No properties.
            </Typography>
          )}
          {propertyRows(owner, definition)}
          {!isReadOnly && (
            <AddProperty owner={owner} data={data} onEdit={edit} />
          )}
        </div>
      ),
    };
  };
  /** A definition's summary pressed: show that definition. */
  const chooseDefinition = (event: MouseEvent<HTMLDivElement>) => {
    const summary = (event.target as Element).closest('summary');
    const owner = summary
      ?.querySelector('[data-definition]')
      ?.getAttribute('data-definition');
    if (owner === undefined || owner === null) {
      return;
    }
    setScript(owner ? {kind: 'trait', id: owner} : null);
  };

  return (
    <div className={styles.editor} data-testid="rule-editor">
      {headingShown && (
        <div className={styles.head}>
          <RuleHeading
            fileId={fileId}
            name={data.name}
            isReadOnly={isReadOnly}
          />
          <div className={styles.headEnd}>
            <JavaScriptButton />
          </div>
        </div>
      )}
      <div className={styles.body}>
        {/* Read-only, each view says its properties where it says the
            rest (`PropertyNotes`). */}
        {!isReadOnly && (
          <div
            ref={panel}
            className={styles.panel}
            aria-label="Properties and traits"
            role="region"
          >
            {/* The rule's own properties, then its traits', each closed until
              asked for as the Actor Editor's are. Opening one shows it. */}
            <section className={actorStyles.traits} aria-label={data.name}>
              <Accordion
                className={sceneStyles.inspectorAccordion}
                onClick={chooseDefinition}
                items={[definitionItem(null, data)]}
              />
            </section>
            <div className={actorStyles.traits}>
              <Typography
                variant="body2"
                component="h3"
                className={actorStyles.traitsHead}
              >
                Traits
              </Typography>
              {(data.traits ?? []).length > 0 && (
                <Accordion
                  className={sceneStyles.inspectorAccordion}
                  onClick={chooseDefinition}
                  items={(data.traits ?? []).map(one =>
                    definitionItem(one.name, one),
                  )}
                />
              )}
              {!isReadOnly && (
                <AddTrait
                  data={data}
                  fileId={fileId}
                  onAdd={name => {
                    const next = addTrait(data, name);
                    if (next !== data) {
                      edit(next);
                      setScript({kind: 'trait', id: name});
                    }
                  }}
                />
              )}
            </div>
          </div>
        )}
        <div className={styles.main}>
          {trait ? (
            <div className={styles.view}>
              <Typography
                ref={heading}
                tabIndex={-1}
                variant="h4"
                component="h2"
                className={styles.heading}
              >
                Trait: {trait.name}
              </Typography>
              {isReadOnly && (
                <Typography variant="body2" component="p">
                  Part of the{' '}
                  <Button
                    variant="text"
                    size="small"
                    className={styles.useLink}
                    onClick={() => setScript(null)}
                  >
                    {data.name}
                  </Button>{' '}
                  rule.
                </Typography>
              )}
              {!isReadOnly && (
                <TraitActions
                  key={trait.name}
                  name={trait.name}
                  problemOf={name => traitProblem(data, name, trait.name)}
                  onRename={name => {
                    const source = renameTrait(
                      currentSources.source,
                      fileId,
                      trait.name,
                      name,
                    );
                    if (source !== currentSources.source) {
                      replaceSources({...currentSources, source});
                      setScript({kind: 'trait', id: name.trim()});
                    }
                  }}
                  onDelete={() => void deleteTraitHere(trait.name)}
                />
              )}
              <Prose
                id={`${fileId}-trait-description`}
                label="What it is for"
                value={trait.description ?? ''}
                isReadOnly={isReadOnly}
                onValue={text =>
                  edit(setTraitDescription(data, trait.name, text))
                }
              />
              {isReadOnly && (
                <PropertyNotes
                  title={`Properties added to ${
                    trait.subject === 'camera' ? 'the camera' : 'the actor'
                  }`}
                  properties={trait.properties ?? []}
                />
              )}
              {!isReadOnly && (
                <SimpleDropdown
                  name={`${fileId}-trait-subject`}
                  labelText="Taken by"
                  size="s"
                  disabled={isReadOnly}
                  selectedValue={trait.subject ?? 'actor'}
                  items={[
                    {value: 'actor', text: 'an actor'},
                    {value: 'camera', text: 'a camera'},
                  ]}
                  onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                    edit(
                      setTraitSubject(
                        data,
                        trait.name,
                        event.target.value as 'actor' | 'camera',
                      ),
                    )
                  }
                />
              )}
              <Uses
                title="Traits it needs"
                uses={trait.uses ?? []}
                options={traitOptions}
                nameOf={used => traitNames.get(used) ?? used}
                isReadOnly={isReadOnly}
                onAdd={used => edit(addUse(data, trait.name, used))}
                onRemove={used => edit(removeUse(data, trait.name, used))}
                onOpen={openUsedTrait}
              />
              <MemberList
                modulePath={modulePath}
                palette={listPalette}
                kind="event"
                owner={trait.name}
                members={(trait.members ?? []).filter(
                  one => one.kind === 'event',
                )}
                isReadOnly={isReadOnly}
                buttons={memberButtons.current}
                onEdit={member => openMember(member, trait.name)}
                onDelete={member => void deleteMember(member, trait.name)}
                onNew={() => makeMember('event', trait.name)}
              />
              <MemberList
                modulePath={modulePath}
                palette={listPalette}
                kind="block"
                owner={trait.name}
                members={(trait.members ?? []).filter(
                  one => one.kind === 'block',
                )}
                isReadOnly={isReadOnly}
                buttons={memberButtons.current}
                onEdit={member => openMember(member, trait.name)}
                onDelete={member => void deleteMember(member, trait.name)}
                onNew={() => makeMember('block', trait.name)}
              />
              <StepList
                modulePath={modulePath}
                owner={trait.name}
                steps={trait.steps ?? []}
                isReadOnly={isReadOnly}
                buttons={memberButtons.current}
                onEdit={at => openStep({owner: trait.name, at})}
                onDelete={at => void deleteStep({owner: trait.name, at})}
                onNew={() => makeStep(trait.name)}
              />
              <ReactionList
                modulePath={modulePath}
                trait={trait.name}
                reactions={trait.reactions ?? []}
                choices={reactionChoices}
                isReadOnly={isReadOnly}
                buttons={memberButtons.current}
                onEdit={at => openReaction({trait: trait.name, at})}
                onDelete={at => void deleteReaction({trait: trait.name, at})}
                onNew={() => makeReaction(trait.name)}
              />
            </div>
          ) : (
            <div className={styles.view}>
              <Typography
                ref={heading}
                tabIndex={-1}
                variant="h4"
                component="h2"
                className={styles.heading}
              >
                Rule: {data.name}
              </Typography>
              {!isReadOnly && (
                <TextField
                  name={`${fileId}-ability`}
                  label="What using it gives"
                  size="s"
                  readOnly={isReadOnly}
                  value={data.ability}
                  onChange={(event: ChangeEvent<HTMLInputElement>) =>
                    edit(setAbility(data, event.target.value))
                  }
                />
              )}
              <Prose
                id={`${fileId}-description`}
                label="What it is for"
                value={data.description ?? ''}
                isReadOnly={isReadOnly}
                onValue={text => edit(setDescription(data, text))}
              />
              {isReadOnly && (data.traits ?? []).length > 0 && (
                <section aria-label="Traits">
                  <Typography variant="h5" component="h3">
                    Traits
                  </Typography>
                  <ul className={styles.list}>
                    {(data.traits ?? []).map(one => (
                      <li key={one.name} className={styles.item}>
                        <Button
                          variant="text"
                          size="small"
                          className={styles.useLink}
                          onClick={() =>
                            setScript({kind: 'trait', id: one.name})
                          }
                        >
                          {one.name}
                        </Button>
                        {one.description && (
                          <Typography variant="body3" component="span">
                            {one.description}
                          </Typography>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {isReadOnly && (
                <PropertyNotes
                  title="Properties of the world"
                  properties={data.properties ?? []}
                />
              )}
              <Uses
                title="Rules it uses"
                uses={data.uses ?? []}
                options={ruleOptions}
                nameOf={used => used}
                isReadOnly={isReadOnly}
                onAdd={used => edit(addUse(data, null, used))}
                onRemove={used => edit(removeUse(data, null, used))}
                onOpen={used => {
                  const other = rules.find(rule => rule.name === used);
                  if (other?.modulePath) {
                    openElsewhere(other.modulePath);
                  }
                }}
              />
              <MemberList
                modulePath={modulePath}
                palette={listPalette}
                kind="event"
                owner={null}
                members={(data.members ?? []).filter(
                  one => one.kind === 'event',
                )}
                isReadOnly={isReadOnly}
                buttons={memberButtons.current}
                onEdit={member => openMember(member, null)}
                onDelete={member => void deleteMember(member, null)}
                onNew={() => makeMember('event', null)}
              />
              <MemberList
                modulePath={modulePath}
                palette={listPalette}
                kind="block"
                owner={null}
                members={(data.members ?? []).filter(
                  one => one.kind === 'block',
                )}
                isReadOnly={isReadOnly}
                buttons={memberButtons.current}
                onEdit={member => openMember(member, null)}
                onDelete={member => void deleteMember(member, null)}
                onNew={() => makeMember('block', null)}
              />
              <StepList
                modulePath={modulePath}
                owner={null}
                steps={data.steps ?? []}
                isReadOnly={isReadOnly}
                buttons={memberButtons.current}
                onEdit={at => openStep({owner: null, at})}
                onDelete={at => void deleteStep({owner: null, at})}
                onNew={() => makeStep(null)}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const RuleFileEditor = RuleEditor;
