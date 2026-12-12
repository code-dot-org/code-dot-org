# Plan: enemy behaviors

IN PROGRESS, 2026-12-12, from a conversation with the user: "let's do it
all". Each step is built and committed on its own.

What an enemy does is a trait, as everything an actor does is. The library
had most of the basics and the starter card offered two of them; the gaps
were specific to each kind of game.

## What existed

- Patrols: walks a beat, turning back on a timer.
- Turning: goes the way it faces, and turns when something stops it.
- Steering: Chases and Flees, straight at or away from somebody; Chases
  has a `keep distance`, so a shooter can hold a range.
- Path: Finds a Way round walls.
- Prowling: a platformer's hunter, choosing at each landing and ladder.
- Flapping: flutters toward somebody, then glides at where they were.
- Zaps and Spawner: something sent on a cooldown, or on a quickening beat.
- Health: Has Health, Deals Damage. Expires.
- Turns and Grid: Takes a Turn; Steps on the Grid, Fills a Tile, Can Be
  Pushed.

## Steps

### 1. What exists, on the starter card

BUILT. The card offers Turns round at walls (`turns-at-walls`, new as a
row), Runs from ⟨whom⟩ (`flees`, new as a row, asked and written as a
chase is), Hunts ⟨whom⟩ when near (`prowls`), Flies after ⟨whom⟩ (`flaps`)
and Shoots ⟨what⟩ (`shoots-at`). The prowler's row names Prowls alone: the
trait requires being pulled down and climbing, and naming them as well
left an actor falling after the row was taken away. Finds a Way is not on
the card: its row is on no shelf yet.

### 2. Platformer: turning at ledges, and being stomped

PROPOSED.

### 3. Top-down: wandering, and noticing somebody

PROPOSED.

### 4. Turn-based: stepping toward, and hurting what is stepped into

PROPOSED.

### 5. Everywhere: knocked back when hurt, and leaving something behind

PROPOSED.
