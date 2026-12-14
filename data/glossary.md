# Glossary

The source of truth for what each word in this tool means. Strings, tests, the plan and the README use a term in the sense given here. The page shows a definition when a reader hovers the term.

Write each entry as a `### Term` heading, then one or two plain sentences, then an optional `Not:` line listing words that must not be used for it. A number a rule decides is a `{placeholder}` the core fills, so the glossary cannot disagree with the rules. Keep entries in alphabetical order. `crates/core/tests/copy.rs` checks the format, the placeholders and the `Not:` words; `TONE.md` governs the prose.

<!--
An example entry. It sits inside this comment, so it does not count.

### Spout

Where slush comes out. Each line has up to {line.spouts} spouts.

Not: tap, dispenser, nozzle
-->

### False alarm

A safe message the filter called phishing.

### Filter

The small word counter a student trains in the Cyber Academy. It sorts a message as phishing or safe by adding up what each word showed in the messages it was taught, and it doesn't understand meaning.

### Missed

A phishing message the filter called safe.

### Phishing

A message or call that pretends to come from someone you trust, to get a password, money, a code or a click from you.

### SI

The Presidential SI Challenge's word for what most people call AI: software that learns patterns from examples instead of following rules a person wrote out.
