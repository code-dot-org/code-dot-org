// Theme guide text (English). Keys are the Oceans message keys they replace;
// anything not listed falls back to the Oceans wording.
//
// Fact sources (review before using these themes with students):
// - Bird loss: Rosenberg et al., "Decline of the North American avifauna",
//   Science (2019): ~2.9 billion fewer birds since 1970, >1 billion of them in
//   forests. https://news.cornell.edu/node/313701
// - Litter and birds: USFWS, "Balloons and Wildlife" (2015); Wildlife
//   Victoria, "Wildlife and waste"; VPM, songbirds nesting with balloon string.
//   https://www.fws.gov/story/2015-08/balloons-and-wildlife-please-dont-release-your-balloons
// - River plastic: Meijer et al., "More than 1000 rivers account for 80% of
//   global riverine plastic emissions into the ocean", Science Advances (2021).
//   https://pmc.ncbi.nlm.nih.gov/articles/PMC8087412/
// - Freshwater decline: WWF Living Planet Report 2024 (85% average decline in
//   monitored freshwater populations, 1970-2020).
//   https://www.worldwildlife.org/news/press-releases/catastrophic-73-decline-in-the-average-size-of-global-wildlife-populations-in-just-50-years-reveals-a-system-in-peril/

export const forestText: Record<string, string> = {
  fish: 'Bird',
  isThisAFish: 'Is this a bird?',
  waterCreature: 'Forest life',
  doesThisBelongInWater: 'Does this belong in the forest?',
  'fishvtrash-training-init1':
    "Litter left in forests can harm birds and other wildlife.  In this activity, you will program or train A.I. (artificial intelligence) to identify birds or trash.  Let's clean up the forest!  Click anywhere on the screen to continue.",
  'fishvtrash-training-init3':
    'A.I. does not know if an object is a bird or trash, but it can process images and identify patterns.',
  'fishvtrash-training-init4':
    'To program A.I., use the buttons to label an image as “Bird” or “Not Bird”.  The training you provide will teach A.I. to recognize patterns on its own.  Let’s get started!',
  'fishvtrash-training-pause1':
    'Since 1970, North America has lost nearly 3 billion birds, including more than 1 billion forest birds.',
  'fishvtrash-training-pause3':
    'Birds can get tangled in litter like balloon strings, fishing line, and plastic six-pack rings.',
  'fishvtrash-predicting-init1':
    'Now let’s see if A.I. knows what a “bird” looks like.',
  'fishvtrash-pond-init1':
    'Based on your training, here are some objects that A.I. identified as “bird”.  How did A.I. do?',
  'fishvtrash-pond-recall':
    'Click here to switch between objects identified as “bird” and “not bird”.',
  'creaturesvtrashdemo-predicting-init1':
    'So far, we trained A.I. to identify objects as either “bird” or “not bird”.',
  'creaturesvtrashdemo-predicting-init2':
    'What if this training data was used to decide what belonged in the forest?',
  'creaturesvtrashdemo-predicting-init3':
    'What would happen to other forest animals and plants?  Does our training approach cause unintended consequences?',
  'creaturesvtrashdemo-predicting-pause1':
    'Did you notice that A.I. identified some forest life as “not bird”?',
  'creaturesvtrashdemo-predicting-pause2':
    'While these animals and plants are not birds, they do belong in the forest.',
  'creaturesvtrash-training-init1':
    'Let’s teach A.I. to learn which objects should be in the forest.',
  'creaturesvtrash-training-init2':
    'In the forest, litter can harm birds, deer, and other wildlife.  Keeping trails and campsites clean helps protect everything that lives there.',
  'creaturesvtrash-training-init4':
    'Some songbirds build their nests with litter like balloon string, which can trap their chicks.',
  'creaturesvtrash-training-init5':
    'Keep training to teach A.I. what belongs in the forest.',
  'creaturesvtrash-predicting-init1':
    'Do you think A.I. will now do a better job identifying what should be in the forest?  Let’s watch.',
  'creaturesvtrash-pond-init1':
    'Based on your training, here are some objects that A.I. identified as “belongs in the forest”.  How did A.I. do?',
};

export const riverText: Record<string, string> = {
  doesThisBelongInWater: 'Does this belong in the river?',
  'fishvtrash-training-init1':
    "Garbage dumped in rivers affects the fish and animals that live there.  In this activity, you will program or train A.I. (artificial intelligence) to identify fish or trash.  Let's clean up the river!  Click anywhere on the screen to continue.",
  'fishvtrash-training-pause1':
    'More than 1,000 rivers carry about 80% of the plastic that rivers wash into the ocean.',
  'fishvtrash-training-pause3':
    'Small rivers that flow through cities are among the biggest carriers of plastic to the ocean.',
  'creaturesvtrashdemo-predicting-init3':
    'What would happen to other river animals?  Does our training approach cause unintended consequences?',
  'creaturesvtrashdemo-predicting-pause1':
    'Did you notice that A.I. identified some river animals as “not fish”?',
  'creaturesvtrashdemo-predicting-pause2':
    'While these river animals are not fish, they do belong in the water.',
  'creaturesvtrash-training-init1':
    'Let’s teach A.I. to learn which objects should be in the river.',
  'creaturesvtrash-training-init2':
    'In rivers, litter can harm fish, frogs, ducks, and turtles.  A duck can get tangled in old fishing line left on the bank.',
  'creaturesvtrash-training-init4':
    'Since 1970, monitored populations of freshwater animals have dropped by 85% on average, more than in any other habitat.',
  'creaturesvtrash-training-init5':
    'Keep training to teach A.I. what belongs in the river.',
  'creaturesvtrash-predicting-init1':
    'Do you think A.I. will now do a better job identifying what should be in the river?  Let’s watch.',
  'creaturesvtrash-pond-init1':
    'Based on your training, here are some objects that A.I. identified as “belongs in the river”.  How did A.I. do?',
};
