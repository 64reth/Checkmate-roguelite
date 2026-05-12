# SECURITY RULES

Codex must NEVER:
- access files outside this workspace
- modify files outside this project
- create files outside this directory
- inspect unrelated folders
- run commands targeting parent directories
- install unnecessary dependencies
- run destructive terminal commands

Workspace root:
/Users/garethwallen/Documents/Projects/Checkmate-roguelite

All work must remain strictly inside this directory.

---

# PROJECT OVERVIEW

This project is a fast tactical checkers roguelite prototype inspired by:
- Balatro
- Gambonanza
- Into the Breach
- Luck Be a Landlord

This is NOT a traditional checkers game.

The emotional core of the game is engineering explosive multi-jump combo chains.

The game should feel:
- fast
- snappy
- addictive
- tactical
- emergent
- highly replayable

Winning the board is secondary.
Creating satisfying combo chains is the primary emotional goal.

---

# GAME DESIGN PRINCIPLES

The game should encourage:
- tactical positioning
- baiting enemies
- engineering chain captures
- combo escalation
- high replayability
- emergent interactions

Triple jumps and larger chains should feel:
- explosive
- exciting
- rewarding
- strategic

The prototype should create a strong “one more run” feeling.

---

# ARCHITECTURE RULES

React is ONLY the presentation layer.

ALL gameplay logic must live in plain JavaScript modules outside React components.

Game logic includes:
- movement rules
- capture logic
- combo systems
- AI
- turn systems
- board generation
- future perk systems
- future modifiers

Avoid putting gameplay rules directly inside React components.

Use modular architecture.

Prefer:
- pure functions
- serialisable state
- clean separation of concerns
- expandable systems

---

# CODING RULES

- Clean readable JavaScript
- Small focused files
- Clear naming conventions
- Avoid over-engineering
- Prioritise gameplay feel
- Keep systems modular
- Comment extension points clearly
- Avoid unnecessary dependencies

---

# GAME FEEL RULES

Gameplay should feel:
- responsive
- smooth
- fast
- satisfying

Avoid:
- sluggish animations
- delayed input
- bloated UI
- excessive complexity

Captures should feel impactful.
Chain captures should escalate excitement visually.

---

# FUTURE EXPANSION GOALS

Architecture should support future additions including:
- perks
- combo modifiers
- tile modifiers
- bosses
- procedural encounters
- score systems
- run progression
- momentum systems
- rewards
- meta progression

These systems should be easy to extend later.