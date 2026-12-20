# Changelog

All notable changes to kiks are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/).

## Unreleased

### Added

- Grading rules in [docs/grading.md](docs/grading.md) and the `grade()` function that applies them, with a list of
  well-known trackers. Unknown cookies and requests are listed but never lower the grade.
- `kiks --help` and `kiks --version`. `kiks scan` is listed but not built yet.
- Tests, lint and type checks run on every pull request (Node 20 and 22).
- Contributing guide, issue templates and a pull request template.
